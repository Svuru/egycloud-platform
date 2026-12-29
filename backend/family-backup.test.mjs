import test from 'node:test'
import assert from 'node:assert/strict'
import {familyBackup,validBackup} from './family-backup.mjs'
const origin='https://owner.example'
const saved={format:'bobo-family-35',progress:{tidy:2},stars:[],fav:[],recent:[],family35:{words:[],badges:[]}}
const body=JSON.stringify(saved)
function setup(){
 const data=new Map()
 const store={read:key=>data.get(key),write:(key,row,expected)=>{
  if((data.get(key)?.tag??null)!==expected)return false
  data.set(key,row);return true
 }}
 return async ({method='GET',role='owner',owner='A',headers={},text=body}={})=>{
  const req=new Request(origin+'/api/v1/bobo-progress',{method,headers:{origin,'content-type':'application/json','content-length':String(Buffer.byteLength(text)),...headers},body:method==='PUT'?text:undefined})
  return familyBackup(req,{OWNER_SUB:owner},async()=>({role}),store)
 }
}
const create={method:'PUT',headers:{'if-none-match':'*'}}
test('invalid optional progress fields never replace a good backup',async()=>{
 const call=setup()
 const good=JSON.stringify({...saved,mark:[0,1],videoPositions:{'video-cat':1.5},family35:{words:[2],badges:[0],verses:['0-1']}})
 const res=await call({...create,text:good})
 assert.equal(res.status,200)
 for(const change of [{mark:[114,0]},{mark:[0,-1]},{videoPositions:[]},{videoPositions:{a:86401}},{stars:['']},{progress:{constructor:2}},{family35:{...saved.family35,words:[{}]}},{family35:{...saved.family35,verses:['0-999']}}]){
  assert.equal((await call({method:'PUT',headers:{'if-match':res.headers.get('etag')},text:JSON.stringify({...saved,...change})})).status,400)
 }
 assert.equal(await (await call()).text(),good)
})
test('only owner, same-origin writes, no shared snapshots',async()=>{
 const call=setup()
 for(const role of ['editor','viewer','unknown'])for(const method of ['GET','PUT'])assert.equal((await call({method,role})).status,403)
 assert.equal((await call({...create,headers:{...create.headers,origin:'https://external.example'}})).status,403)
 assert.equal((await call(create)).status,200)
 assert.equal((await call({owner:'B'})).status,404)
 const r=await call()
 assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(await r.text(),body)
})
test('conditional replace and parallel device conflict',async()=>{
 const call=setup()
 assert.equal((await call({method:'PUT'})).status,428)
 const tag=(await call(create)).headers.get('etag')
 assert.equal((await call(create)).status,412)
 const put={method:'PUT',headers:{'if-match':tag},text:JSON.stringify({...saved,progress:{tidy:3}})}
 const results=await Promise.all([call(put),call(put)])
 assert.deepEqual(results.map(r=>r.status).sort(),[200,412])
 assert.equal((await (await call()).json()).progress.tidy,3)
})
test('reject invalid, unrelated, oversized or non-JSON files without changing current copy',async()=>{
 const call=setup()
 const tag=(await call(create)).headers.get('etag')
 for(const text of ['bad',JSON.stringify({...saved,token:'example'}),JSON.stringify({...saved,progress:{tidy:-1}}),'x'.repeat(500001)]){
  assert([400,413].includes((await call({method:'PUT',headers:{'if-match':tag},text})).status))
 }
 assert.equal((await call({method:'PUT',headers:{'if-match':tag,'content-type':'text/plain'}})).status,415)
 assert.equal(await (await call()).text(),body)
 assert(validBackup(saved))
})
test('SQLite storage survives reopening, replaces atomically and isolates accounts',{skip:!process.getBuiltinModule?.('node:sqlite')},async()=>{
 const {DatabaseSync}=await import('node:sqlite')
 const {familyStore}=await import('./family-backup.mjs')
 const db=new DatabaseSync(':memory:')
 const storage={
  sql:{exec(sql,...params){const rows=db.prepare(sql).all(...params);return {toArray:()=>rows}}},
  transactionSync(fn){db.exec('BEGIN');try{const result=fn();db.exec('COMMIT');return result}catch(err){db.exec('ROLLBACK');throw err}}
 }
 try{
  const a=familyStore(storage)
  assert(a.write('A',{tag:'first',payload:body},null))
  assert(!a.write('A',{tag:'older',payload:'wrong'},null))
  assert.equal(familyStore(storage).read('A').payload,body)
  assert.equal(a.read('B'),undefined)
  assert(a.write('A',{tag:'next',payload:body},'first'))
  assert.equal(a.read('A').tag,'next')
 }finally{db.close()}
})
