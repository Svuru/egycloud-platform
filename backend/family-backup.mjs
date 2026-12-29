// Separate from the project manifest. Workspace viewers and editors never receive these bytes.
export function validBackup(v){
 const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
 const keys=['format','play37','town36','progress','stars','recent','fav','mark','videoPositions','family35']
 return object(v)&&v.format==='bobo-family-35'&&Object.keys(v).every(k=>keys.includes(k))&&
   object(v.progress)&&Object.values(v.progress).every(n=>Number.isSafeInteger(n)&&n>=0)&&
   ['stars','recent','fav'].every(k=>Array.isArray(v[k])&&v[k].every(id=>typeof id==='string'&&id.length<=180))&&
   object(v.family35)&&Array.isArray(v.family35.words)&&Array.isArray(v.family35.badges)
}
export async function familyBackup(req,env,authenticate,store){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
 const reply=(status,data)=>Response.json(data,{status,headers})
 const origin=req.headers.get('origin'),site=new URL(req.url).origin
 if((origin&&origin!==site)||(req.method==='PUT'&&origin!==site))return reply(403,{error:'origin'})
 if(!['GET','PUT'].includes(req.method))return reply(405,{error:'method'})
 const user=await authenticate(req,env)
 if(!env.OWNER_SUB||user.role!=='owner'||user.status)return reply(user.status||403,{error:'owner_required'})
 const key=env.OWNER_SUB
 if(req.method==='GET'){
  const row=store.read(key)
  if(!row)return reply(404,{error:'no_copy'})
  headers.ETag=row.tag
  headers['Content-Type']='application/json; charset=utf-8'
  headers['Content-Disposition']='attachment; filename="BOBO-progress.json"'
  return new Response(row.payload,{headers})
 }
 if(req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply(415,{error:'json_only'})
 const size=Number(req.headers.get('content-length'))
 if(!Number.isInteger(size)||size<=0||size>500000)return reply(413,{error:'size'})
 const condition=req.headers.get('if-match'),create=req.headers.get('if-none-match')==='*'
 if((!condition&&!create)||(condition&&create))return reply(428,{error:'version_required'})
 const bytes=await req.arrayBuffer()
 if(bytes.byteLength!==size)return reply(400,{error:'incomplete'})
 let payload
 try{
  payload=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
  if(!validBackup(JSON.parse(payload)))throw Error()
 }catch{return reply(400,{error:'invalid_backup'})}
 const tag='"'+crypto.randomUUID()+'"'
 if(!store.write(key,{tag,payload},create?null:condition))return reply(412,{error:'reload'})
 headers.ETag=tag
 return reply(200,{saved:true})
}
export function familyStore(storage){
 function table(){
  storage.sql.exec('CREATE TABLE IF NOT EXISTS family_backup (owner TEXT PRIMARY KEY, tag TEXT, payload TEXT)')
 }
 function read(key){
  table()
  return storage.sql.exec('SELECT tag,payload FROM family_backup WHERE owner=?',key).toArray()[0]
 }
 return {read,write:(key,row,expected)=>storage.transactionSync(()=>{
  if((read(key)?.tag??null)!==expected)return false
  storage.sql.exec('INSERT OR REPLACE INTO family_backup VALUES (?,?,?)',key,row.tag,row.payload)
  return true
 })}
}
