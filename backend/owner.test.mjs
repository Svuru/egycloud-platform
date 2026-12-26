import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPair,SignJWT} from 'jose'
import {identity} from './identity.mjs'
import {service} from './worker.mjs'
import {Miniflare} from 'miniflare'

const {privateKey,publicKey}=await generateKeyPair('RS256')
const config={GOOGLE_CLIENT_ID:'example-client',OWNER_SUB:'one',EDITOR_SUBS:'two',VIEWER_SUBS:'three'}
const signed=(sub,overrides={})=>new SignJWT({sub,iss:'https://accounts.google.com',aud:config.GOOGLE_CLIENT_ID,
  email_verified:true,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+600,...overrides})
  .setProtectedHeader({alg:'RS256'}).sign(privateKey)
const headers=token=>token?{Authorization:'Bearer '+token}:{}
const tokens=await Promise.all(['one','two','three','four'].map(s=>signed(s)))
const verify=async(token,env=config)=>identity(new Request('https://api.example/',{headers:headers(token)}),env,publicKey)
test('signed identities receive server roles, unknown subject denied',async()=>{
 const users=await Promise.all(tokens.map(t=>verify(t)))
 assert.deepEqual(users.map(u=>u.role||u.status),['owner','editor','viewer',403])
})
test('unconfigured, absent, malformed and expired identity denied',async()=>{
 assert.equal((await verify(tokens[0],{})).status,503)
 for(const token of [null,'malformed',await signed('one',{exp:1})])assert.equal((await verify(token)).status,401)
})
test('wrong issuer, audience, party or unverified account denied',async()=>{
 for(const delta of [{iss:'https://example.org'},{aud:'other'},{azp:'other'},{email_verified:false}])
  assert.equal((await verify(await signed('one',delta))).status,401)
})
const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("ok")}}',r2Buckets:['BUCKET']})
const BUCKET=await mf.getR2Bucket('BUCKET')
test.after(()=>mf.dispose())
const api=service((req,env)=>identity(req,env,publicKey))
const call=(path,who=0,method='GET',rev,data,extra={})=>{
 const json=data&&typeof data==='object'
 const req=new Request('https://api.example/api/v1/'+path,{method,headers:{
   ...headers(tokens[who]),...(rev==null?{}:{'If-Match':'"'+rev+'"'}),
   ...(json?{'Content-Type':'application/json'}:{}),...extra},body:json?JSON.stringify(data):data})
 return api(req,{...config,BUCKET,QUOTA_BYTES:20,DOWNLOAD_SECRET:'test-only-not-for-use-'.repeat(2)})
}
const item={name:'بوبو',description:'تجربة'}
const state=async()=> (await call('sync')).json()
test('login, origin, private list and preflight',async()=>{
 assert.equal((await call('sync',-1)).status,401)
 assert.equal((await call('sync',3)).status,403)
 assert.equal((await call('me',0,'GET',null,null,{Origin:'https://example.org'})).status,403)
 assert.equal((await call('sync',-1,'OPTIONS',null,null,{Origin:'https://svuru.github.io'})).status,204)
 assert.equal((await (await call('me')).json()).role,'owner')
 assert.equal((await state()).revision,0)
})
test('roles, initial conditional write and privacy',async()=>{
 assert.equal((await call('projects/bobo',0,'PUT',null,item)).status,428)
 assert.equal((await call('projects/bobo',2,'PUT',0,item)).status,403)
 assert.equal((await call('projects/bobo',1,'PUT',0,{...item,visible:true})).status,403)
 assert.equal((await call('projects/bobo',1,'PUT',0,item)).status,200)
 assert.deepEqual(await (await call('public/projects',-1)).json(),{items:[]})
})
test('two devices writing one revision: one wins and one must reconcile',async()=>{
 const result=await Promise.all(['a','b'].map(id=>call('projects/bobo/tasks/'+id,1,'PUT',1,{title:id,done:true})))
 assert.deepEqual(result.map(r=>r.status).sort(),[200,412])
 assert.equal((await state()).projects[0].progress,100)
 assert.equal((await call('sync',2,'GET',null,null,{'If-None-Match':'"2"'})).status,304)
})
test('file quota, type and authenticated round trip',async()=>{
 const upload=(name,s)=>call('projects/bobo/files',0,'POST',2,s,{'X-Filename':encodeURIComponent(name),'Content-Length':String(s.length)})
 assert.equal((await upload('x.apk','x'.repeat(21))).status,413)
 assert.equal((await upload('x.jks','bad')).status,400)
 assert.equal((await upload('ملف.txt','test')).status,200)
 const file=(await state()).projects[0].files[0]
 const path='projects/bobo/files/'+file.id
 assert.equal((await call(path,-1)).status,401)
 assert.equal(await (await call(path,2)).text(),'test')
 assert.equal((await call(path+'/ticket',1,'POST')).status,403)
 const signedPath=(await (await call(path+'/ticket',0,'POST')).json()).path.slice(8)
 assert.equal(await (await call(signedPath,-1)).text(),'test')
 assert.equal((await call(signedPath.replace('/bobo/','/other/'),-1)).status,401)
 assert.equal((await call(path,1,'DELETE',3)).status,403)
 assert.equal((await call(path,0,'DELETE',3)).status,200)
 assert.equal((await call(path)).status,404)
 assert.equal((await call(signedPath,-1)).status,404)
 assert.equal((await call('restore/3',1,'POST',4)).status,403)
 assert.equal((await call('restore/3',0,'POST',4)).status,200)
 assert.equal(await (await call(path)).text(),'test')
})
test('public projection hides attachments and task names and blocks editor writes',async()=>{
 assert.equal((await call('projects/bobo',0,'PUT',5,{...item,visible:true})).status,200)
 const {items}=await (await call('public/projects',-1)).json()
 assert.deepEqual(items,[{id:'bobo',...item,progress:100}])
 assert.equal((await call('projects/bobo',1,'PUT',6,item)).status,403)
 assert.equal((await call('restore/5',0,'POST',6)).status,200)
 assert.equal((await state()).projects[0].visible,false)
})
