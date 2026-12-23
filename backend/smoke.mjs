import {Miniflare,Response as MFResponse} from 'miniflare'
import {generateKeyPair,SignJWT,exportJWK} from 'jose'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
const {publicKey,privateKey}=await generateKeyPair('RS256')
const jwk={...await exportJWK(publicKey),kid:'local',alg:'RS256'}
const token=await new SignJWT({email_verified:true}).setSubject('local-user').setAudience('local-test')
.setIssuer('https://accounts.google.com').setIssuedAt().setExpirationTime('5m').setProtectedHeader({alg:'RS256',kid:'local'}).sign(privateKey)
const free=process.argv.includes('--free')
const mf=new Miniflare({modules:true,script:(await build({entryPoints:[free?'free.mjs':'worker.mjs'],bundle:true,format:'esm',write:false})).outputFiles[0].text,compatibilityDate:'2026-05-15',
 bindings:{OWNER_SUB:'local-user',GOOGLE_CLIENT_ID:'local-test',FRONTEND_ORIGIN:'https://svuru.github.io'},...(free?{durableObjects:{WORKSPACE:{className:'Workspace',useSQLite:true}}}:{r2Buckets:['BUCKET']}),
 outboundService:async req=>{if(req.url!=='https://www.googleapis.com/oauth2/v3/certs')return new MFResponse(null,{status:404})
 return new MFResponse(JSON.stringify({keys:[jwk]}),{headers:{'content-type':'application/json'}})}})
const call=async(path,method='GET',body,extra={})=>{
 let r=await mf.dispatchFetch('https://demo.invalid/api/v1/'+path,{method,headers:{Authorization:'Bearer '+token,...extra},body})
 console.log(method,path,r.status)
 if(!r.ok)throw Error(await r.text())
 return r
}
try{
 if(free){
  assert.equal((await(await call('identify')).json()).subject,'local-user')
  assert.equal((await mf.dispatchFetch('https://demo.invalid/api/v1/identify')).status,401)
  assert.equal((await mf.dispatchFetch('https://demo.invalid/api/v1/sync')).status,401)
  assert.equal((await mf.dispatchFetch('https://demo.invalid/api/v1/health')).status,200)
  assert.equal((await mf.dispatchFetch('https://demo.invalid/setup')).status,200)
 }
 assert.equal((await(await call('me')).json()).role,'owner')
 await call('projects/test','PUT',JSON.stringify({name:'demo'}),{'if-match':'"0"','content-type':'application/json'})
 const data=Buffer.alloc(2*1024*1024,33)
 const saved=await(await call('projects/test/files','POST',data,{'if-match':'"1"','x-filename':'demo.zip','content-length':String(data.length)})).json()
 let id=saved.projects[0].files[0].id
 assert.deepEqual(Buffer.from(await (await call('projects/test/files/'+id)).arrayBuffer()),data)
 console.log('2 MiB stream matched')
 const edit=()=>mf.dispatchFetch('https://demo.invalid/api/v1/projects/test',{method:'PUT',headers:{Authorization:'Bearer '+token,'if-match':'"2"','content-type':'application/json'},body:JSON.stringify({name:'updated'})})
 assert.deepEqual((await Promise.all([edit(),edit()])).map(r=>r.status).sort(),[200,412])
}finally{await mf.dispose()}
