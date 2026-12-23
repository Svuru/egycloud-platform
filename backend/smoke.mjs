import {Miniflare,Response as MFResponse} from 'miniflare'
import {generateKeyPair,SignJWT,exportJWK} from 'jose'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
const {publicKey,privateKey}=await generateKeyPair('RS256')
const jwk={...await exportJWK(publicKey),kid:'local',alg:'RS256'}
const token=await new SignJWT({email_verified:true}).setSubject('local-user').setAudience('local-test')
.setIssuer('https://accounts.google.com').setIssuedAt().setExpirationTime('5m').setProtectedHeader({alg:'RS256',kid:'local'}).sign(privateKey)
const mf=new Miniflare({modules:true,script:(await build({entryPoints:['worker.mjs'],bundle:true,format:'esm',write:false})).outputFiles[0].text,compatibilityDate:'2026-05-15',
 bindings:{OWNER_SUB:'local-user',GOOGLE_CLIENT_ID:'local-test'},r2Buckets:['BUCKET'],
 outboundService:async req=>{if(req.url!=='https://www.googleapis.com/oauth2/v3/certs')return new MFResponse(null,{status:404})
 return new MFResponse(JSON.stringify({keys:[jwk]}),{headers:{'content-type':'application/json'}})}})
const call=async(path,method='GET',body,extra={})=>{
 let r=await mf.dispatchFetch('https://demo.invalid/api/v1/'+path,{method,headers:{Authorization:'Bearer '+token,...extra},body})
 console.log(method,path,r.status)
 if(!r.ok)throw Error(await r.text())
 return r
}
try{
 assert.equal((await(await call('me')).json()).role,'owner')
 await call('projects/test','PUT',JSON.stringify({name:'demo'}),{'if-match':'"0"','content-type':'application/json'})
 const data=Buffer.alloc(2*1024*1024,33)
 const saved=await(await call('projects/test/files','POST',data,{'if-match':'"1"','x-filename':'demo.zip','content-length':String(data.length)})).json()
 let id=saved.projects[0].files[0].id
 assert.deepEqual(Buffer.from(await (await call('projects/test/files/'+id)).arrayBuffer()),data)
 console.log('2 MiB stream matched')
}finally{await mf.dispose()}
