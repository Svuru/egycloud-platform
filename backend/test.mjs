import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {catalog,inspect,projects} from './catalog.mjs'
import {makeHandler} from './api.mjs'
const repo = {full_name:'Svuru/bobo-kids',visibility:'public',private:false}
const url='https://github.com/Svuru/bobo-kids/releases/download/v1/bobo.apk'
const asset={name:'bobo.apk',size:50,state:'uploaded',browser_download_url:url}
const v={tag_name:'v1',draft:false,prerelease:false,published_at:'2026-03-01T00:00:00Z',assets:[asset]}
const check=(rows,meta=repo)=>inspect(['bobo','bobo-kids'],async path=>
  path.includes('/releases?')?rows instanceof Response?rows:Response.json(rows):Response.json(meta))
test('only allowlisted public identities',async()=>{
 for(const delta of [{private:true},{visibility:'private'},{full_name:'Svuru/other'}])
   await assert.rejects(check([],{...repo,...delta}))
})
test('unpublished and prerelease builds excluded',async()=>{
 const x=await check([{...v,draft:true},{...v,prerelease:true}])
 assert.equal(x.releaseStatus,'empty');assert.equal(x.latest,null)
})
test('stable releases ordered by publish time, not synthetic versions',async()=>{
 const x=await check([v,{...v,tag_name:'second',published_at:'2026-04-01',assets:[]}])
 assert.deepEqual(x.releases.map(r=>r.tag),['second','v1']);assert.deepEqual(x.latest.assets,[])
})
test('exclude debug, foreign, unfinished and empty assets',async()=>{
 const x=await check([{...v,assets:[asset,{...asset,size:0},{...asset,state:'new'},
 {...asset,browser_download_url:'https://example.org/a.apk'},
 {...asset,name:'debug.apk',browser_download_url:url.replace('bobo.apk','debug.apk')}]}])
 assert.deepEqual(x.latest.assets,[{name:'bobo.apk',bytes:50,url}])
})
test('errors are distinct from no releases',async()=>{
 assert.equal((await check(new Response('',{status:429}))).releaseStatus,'unavailable')
})
test('one source can fail independently',async()=>{
 const x=await catalog(async path=>path.includes('bobo-kids')?
 Response.json(path.includes('releases')?[]:repo):new Response('',{status:404}))
 assert.equal(x.partial,true);assert.deepEqual(x.items.map(i=>i.id),['bobo'])
})
const req=(method='GET',path='catalog')=>new Request('https://example.org/api/v1/'+path,{method})
test('write and unknown routes refused',async()=>{
 const h=makeHandler()
 assert.equal((await h(req('POST'))).status,405);assert.equal((await h(req('GET','private'))).status,404)
})
test('coalesces requests and refreshes after expiry',async()=>{
 let t=0,n=0
 const h=makeHandler(async()=>({n:++n}),()=>t)
 await Promise.all([h(req()),h(req())]);await h(req());assert.equal(n,1)
 t+=901000;await h(req());assert.equal(n,2)
})
test('failure does not reveal upstream context',async()=>{
 const h=makeHandler(async()=>{throw Error('internal')})
 const r=await h(req());assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'source_unavailable'})
})
test('published snapshot matches v1 and approved list',async()=>{
 const x=JSON.parse(await readFile(new URL('./catalog.v1.json',import.meta.url)))
 assert.equal(x.schemaVersion,1);assert.equal(x.partial,false)
 assert.deepEqual(x.items.map(i=>[i.id,i.repository]),projects.map(([id,s])=>[id,'https://github.com/Svuru/'+s]))
})
