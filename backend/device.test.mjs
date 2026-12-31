import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {device} from './device.mjs'
import {createHash,randomBytes} from 'node:crypto'
test('owner linking, revision race, device isolation, expiry and revoke',async()=>{
 const db=new DatabaseSync(':memory:')
 const storage={sql:{exec(q,...args){const result=db.prepare(q).all(...args);return {toArray:()=>result}}},transactionSync:f=>f()}
 const origin='https://owner.example',env={OWNER_SUB:'one',GOOGLE_CLIENT_ID:'configured'}
 const key=randomBytes(32).toString('hex'),hash=createHash('sha256').update(key).digest('hex')
 const body=JSON.stringify({format:'bobo-family-35',progress:{},stars:[],recent:[],fav:[],family35:{words:[],badges:[]}})
 const approve={'x-bobo-device':hash,'x-bobo-confirm':hash.slice(-8)}
 const call=(op='progress',method='GET',h={},role='owner',time=1)=>device(new Request(origin+'/api/v1/bobo-device/'+op,{method,headers:{origin,authorization:'Bobo '+key,'content-type':'application/json','content-length':String(body.length),...h},body:method==='PUT'?body:undefined}),env,storage,async()=>({role}),time)
 assert.equal((await call()).status,401)
 assert.equal((await call('approve','POST',approve,'viewer')).status,403)
 assert.equal((await call('approve','POST',{...approve,origin:'https://other.example'})).status,403)
 assert.equal((await call('approve','POST',{'x-bobo-device':hash})).status,400)
 assert.equal((await call('approve','POST',approve)).status,200)
 const grant=()=>db.prepare('SELECT expires FROM phones58 WHERE digest=?').get(hash).expires
 const expiry=grant()
 const extra=i=>{const digest=createHash('sha256').update('extra-'+i).digest('hex');return {'x-bobo-device':digest,'x-bobo-confirm':digest.slice(-8)}}
 for(let i=1;i<=7;i++)assert.equal((await call('approve','POST',extra(i))).status,200)
 assert.equal((await call('approve','POST',extra(8))).status,409)
 assert.equal((await call('approve','POST',approve,'owner',500)).status,200)
 assert.equal(grant(),expiry)
 assert.equal((await call()).status,404)
 const saved=await call('progress','PUT',{'if-none-match':'*'})
 assert.equal(saved.status,200)
 assert.equal((await call('progress','GET',{'if-none-match':saved.headers.get('etag')})).status,304)
 assert.equal(await (await call()).text(),body)
 assert.equal((await call('progress','PUT',{'if-match':'"other"'})).status,412)
 env.OWNER_SUB='two';assert.equal((await call()).status,401);env.OWNER_SUB='one'
 assert.equal((await call('progress','GET',{},'owner',31*86400000)).status,401)
 assert.equal((await call('progress','DELETE')).status,200)
 assert.equal((await call()).status,401)
 await call('approve','POST',approve)
 await call('revoke','POST');assert.equal((await call()).status,401)
 db.close()
})
