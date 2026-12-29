import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import {setup} from './setup.mjs'
const tick=()=>new Promise(r=>setImmediate(r))
const snap=revision=>Response.json({revision,projects:[{id:'one',name:'BOBO',visible:false,tasks:[{id:'two',title:'Review',done:revision>1}]}]},{headers:{etag:'"'+revision+'"'}})
async function harness(role='owner'){
 const elements={},calls=[],hooks={},responses=[]
 const element=()=>({isConnected:true,children:[],append(...v){this.children.push(...v)},replaceChildren(...v){this.children=v}})
 const get=id=>elements[id]??=element()
 const window={AbortSignal:{timeout:ms=>({ms})},addEventListener:(k,fn)=>hooks[k]=fn,google:{accounts:{id:{initialize:o=>hooks.login=o.callback,renderButton(){},disableAutoSelect(){}}}}}
 const html=await setup('123.apps.googleusercontent.com').text()
 const src=html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1]
 vm.runInNewContext(src,{window,document:{addEventListener:(k,fn)=>hooks[k]=fn,getElementById:get,createElement:element,createTextNode:s=>s},fetch:async(url,opts)=>{
   calls.push({url,opts})
   if(url.endsWith('/me'))return Response.json({role,expiresAt:Date.now()/1000+120})
   return responses.shift()??snap(1)
 },setInterval:f=>hooks.poll=f,clearInterval(){},setTimeout:f=>hooks.expire=f,clearTimeout(){}})
 hooks.load();await hooks.login({credential:'mock'})
 const box=()=>get('projects').children[0].children[1].children[0]
 return {get,box,calls,hooks,responses}
}
test('no Google SDK inclusion without configuration',async()=>assert(!(await setup('').text()).includes('src="https://accounts.google.com')))
test('verified session, conditional poll, revision-checked task update, logout',async()=>{
 const h=await harness()
 assert.equal(h.calls[0].opts.headers.Authorization,'Bearer mock')
 h.responses.push(new Response(null,{status:304}));h.hooks.poll();await tick()
 assert.equal(h.calls.at(-1).opts.headers['If-None-Match'],'"1"')
 h.responses.push(snap(2));h.box().onchange();await tick()
 assert.equal(h.calls.at(-1).opts.headers['If-Match'],'"1"')
 assert.equal(h.calls.at(-1).url,'/api/v1/projects/one/tasks/two')
 assert.equal(h.box().checked,true)
 h.get('logout').onclick();assert.equal(h.get('projects').children.length,0)
})
test('viewer cannot write and expiry clears private data',async()=>{
 const h=await harness('viewer');h.box().onchange();assert.equal(h.calls.length,2)
 h.hooks.expire();assert(h.get('workspace').hidden);assert.equal(h.get('projects').children.length,0)
})
test('conflicts prevent overwrite and force fresh read',async()=>{
 const h=await harness('editor');h.responses.push(new Response(null,{status:412}))
 h.box().onchange();await tick();assert.equal(h.get('projects').children.length,0)
 await h.get('refresh').onclick();assert.equal(h.calls.at(-1).opts.headers['If-None-Match'],undefined)
})
test('bounded requests and unconditional refresh after uncertain write',async()=>{
 const h=await harness()
 assert(h.calls.every(c=>c.opts.signal.ms===15000))
 h.responses.push(new Response(null,{status:504}))
 h.box().onchange();await tick()
 assert.equal(h.get('projects').children.length,0)
 await h.get('refresh').onclick()
 assert.equal(h.calls.at(-1).opts.headers['If-None-Match'],undefined)
 assert.equal(h.box().checked,false)
})
test('late response after logout cannot restore content',async()=>{
 const h=await harness();let resolve
 h.responses.push(new Promise(r=>resolve=r));h.hooks.poll();h.get('logout').onclick();resolve(snap(2));await tick()
 assert.equal(h.get('projects').children.length,0)
})
test('family controls are hidden for non-owners and cleared at logout',async()=>{
 for(const role of ['viewer','editor']){
  const h=await harness(role);assert(h.get('family').hidden)
  await h.get('getFamily').onclick();assert.equal(h.calls.length,2)
 }
 const h=await harness('owner');assert(!h.get('family').hidden)
 h.get('logout').onclick();assert(h.get('family').hidden)
})

test('online and returning to the page refresh once, without resending changes',async()=>{
 const h=await harness()
 let done
 h.responses.push(new Promise(r=>done=r))
 h.hooks.online();h.hooks.visibilitychange()
 assert.equal(h.calls.length,3)
 assert.equal(h.calls.at(-1).opts.headers['If-None-Match'],'"1"')
 assert.equal(h.calls.at(-1).opts.body,undefined)
 done(snap(2));await tick()
 assert.equal(h.box().checked,true)
 h.get('logout').onclick();h.hooks.online()
 assert.equal(h.calls.length,3)
})
test('queued timers from a prior account cannot end or poll the replacement session',async()=>{
 const h=await harness(),oldExpire=h.hooks.expire,oldPoll=h.hooks.poll
 await h.hooks.login({credential:'replacement'})
 const n=h.calls.length
 oldExpire();oldPoll()
 assert(!h.get('workspace').hidden);assert.equal(h.calls.length,n)
 await h.get('refresh').onclick()
 assert.equal(h.calls.at(-1).opts.headers.Authorization,'Bearer replacement')
})
