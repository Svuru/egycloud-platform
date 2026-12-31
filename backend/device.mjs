import {familyBackup,familyStore} from './family-backup.mjs'
export async function device(req,env,storage,identity,now=Date.now()){
 const {pathname,origin}=new URL(req.url),op=pathname.split('/').pop()
 const reply=(status,data={})=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
 const owner=env.OWNER_SUB
 if(!owner||!env.GOOGLE_CLIENT_ID)return reply(503)
 const sql=(q,...args)=>storage.sql.exec(q,...args)
 const init=()=>sql('CREATE TABLE IF NOT EXISTS phones58 (owner TEXT, digest TEXT, expires INTEGER, PRIMARY KEY(owner,digest))')
 if(op==='approve'||op==='revoke'){
  if(req.method!=='POST'||req.headers.get('origin')!==origin)return reply(403)
  const u=await identity(req,env)
  if(u.status||u.role!=='owner')return reply(403)
  init()
  if(op==='revoke'){sql('DELETE FROM phones58 WHERE owner=?',owner);return reply(200,{removed:true})}
  const digest=req.headers.get('x-bobo-device')||''
  if(!/^[a-f0-9]{64}$/.test(digest)||req.headers.get('x-bobo-confirm')!==digest.slice(-8))return reply(400)
  sql('DELETE FROM phones58 WHERE expires<=?',now)
  // A repeated confirmation must neither consume a slot nor extend a grant.
  if(sql('SELECT expires FROM phones58 WHERE owner=? AND digest=?',owner,digest).toArray().length)return reply(200,{approved:true})
  if(sql('SELECT count(*) AS n FROM phones58 WHERE owner=?',owner).toArray()[0].n>=8)return reply(409)
  sql('INSERT INTO phones58 VALUES(?,?,?)',owner,digest,now+30*86400000)
  return reply(200,{approved:true})
 }
 if(op!=='progress'||req.headers.get('origin')!==origin)return reply(403)
 const match=/^Bobo ([a-f0-9]{64})$/.exec(req.headers.get('Authorization')||'')
 if(!match)return reply(401)
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(match[1]))
 const digest=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
 init()
 const valid=()=>sql('SELECT expires FROM phones58 WHERE owner=? AND digest=?',owner,digest).toArray()[0]?.expires>now
 if(!valid())return reply(401)
 if(req.method==='DELETE'){sql('DELETE FROM phones58 WHERE owner=? AND digest=?',owner,digest);return reply(200,{removed:true})}
 const store=familyStore(storage)
 if(req.method==='GET'){
  const row=store.read(owner)
  if(!row)return reply(404,{error:'no_copy'})
  if(row.tag===req.headers.get('if-none-match'))return new Response(null,{status:304,headers:{ETag:row.tag,'Cache-Control':'private, no-store'}})
 }
 return familyBackup(req,env,async()=>({role:'owner'}),{read:id=>valid()?store.read(id):null,write:(...args)=>valid()&&store.write(...args)})
}
