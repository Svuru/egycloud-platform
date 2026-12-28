const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const page = fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8')
const source = page.slice(page.lastIndexOf('<script>')+8,page.lastIndexOf('</script>'))
const draft={id:'local-1',name:'Saved draft',desc:'Local text',vis:'private'}
const encoded=x=>JSON.stringify(x)
function harness(initial={}){
  const values=new Map(Object.entries(initial)),fields={},confirmed=[],calls=[]
  let confirmResult=false,failWrite=null
  const get=id=>fields[id]||=( {id,value:'',innerHTML:'',textContent:'',style:{},classList:{add(){},contains(){return false},toggle(){}},addEventListener(){},setAttribute(){},scrollIntoView(){},focus(){},click(){},showModal(){this.open=true},close(){this.open=false}} )
  const langBtn=get('lang-en');langBtn.dataset={lang:'en'}
  const storage=new Proxy({
    getItem:key=>values.has(key)?values.get(key):null,
    setItem(key,v){if(failWrite===key){failWrite=null;throw Error('quota')} values.set(key,String(v))},
    removeItem:key=>values.delete(key)
  },{get(t,k){return k in t?t[k]:values.get(k)},set(t,k,v){t.setItem(k,v);return true}})
  const d={getElementById:get,querySelectorAll:s=>s==='[data-lang]'?[langBtn]:[],body:get('body'),documentElement:{},addEventListener(){},createElement:()=>get('download'),activeElement:{tagName:'BODY'}}
  const window={addEventListener(){},confirm(m){confirmed.push(m);return confirmResult}}
  const stableDate=class extends Date {static now(){return 123}}
  const ctx=vm.createContext({localStorage:storage,sessionStorage:{},document:d,window,navigator:{onLine:false},location:{hash:''},history:{replaceState(){}},Blob,URL,Date:stableDate,setTimeout(){},fetch(){throw Error('no network')},console})
  vm.runInContext(source,ctx)
  const read=k=>values.get(k)
  const state=()=>JSON.parse(vm.runInContext('JSON.stringify({local,favs})',ctx))
  const importFile=async payload=>{
    const target={files:[{text:async()=>encoded(payload)}],value:'chosen.json'}
    await get('aImport').onchange({target});await new Promise(r=>setImmediate(r))
    return target
  }
  return {get,read,state,importFile,confirmed,chooseConfirm:v=>{confirmResult=v},fail:k=>{failWrite=k}}
}
function seed(){return {egyLocalProjects:encoded([draft]),egyFavs:encoded(['local-1']),egyLang:'en',egyTheme:'light'}}
test('corrupt persisted drafts do not crash or overwrite user storage',()=>{
 const raw=encoded([null]);const h=harness({...seed(),egyLocalProjects:raw})
 assert.equal(h.read('egyLocalProjects'),raw);assert.match(h.get('aMsg').textContent,/original is kept/)
 h.get('lang-en').onclick();assert.equal(h.read('egyLocalProjects'),raw)
 h.get('aName').value='Do not overwrite';h.get('aVis').value='private';h.get('aAdd').onclick()
 assert.equal(h.read('egyLocalProjects'),raw);assert.deepEqual(h.state().local,[])
})
test('import requires confirmation before replacing valid local backup, and supports cancellation',async()=>{
 const h=harness(seed());const next={local:[{...draft,id:'local-2',name:'Replacement'}],favs:['local-2']}
 const event=await h.importFile(next)
 assert.equal(h.confirmed.length,1);assert.deepEqual(h.state().local,[draft]);assert.equal(event.value,'')
 h.chooseConfirm(true);await h.importFile(next)
 assert.deepEqual(h.state(),next);assert.equal(h.read('egyLocalProjects'),encoded(next.local));assert.match(h.get('aMsg').textContent,/imported/)
})
test('backup with ID collision, duplicates, unknown fields or invalid favourite is rejected without partial mutation',async()=>{
 const h=harness(seed());h.chooseConfirm(true)
 const invalid=[
  {local:[{...draft,id:'bobo'}],favs:[]},
  {local:[draft,{...draft}],favs:[]},
  {local:[{...draft,tasks:[1,0]}],favs:[]},
  {local:[{...draft,id:'local-new'}],favs:[17]},
  {local:[{...draft,id:'local-new'}]},
  {local:[{...draft,vis:'unknown'}],favs:[]}
 ]
 for(const backup of invalid){
  await h.importFile(backup)
  assert.deepEqual(h.state(),{local:[draft],favs:['local-1']})
  assert.equal(h.read('egyLocalProjects'),encoded([draft]));assert.match(h.get('aMsg').textContent,/Invalid backup/)
 }
 assert.equal(h.confirmed.length,0)
})
test('storage quota failure rolls back first key, leaves draft/favourites intact, and does not report success',async()=>{
 const h=harness(seed());h.chooseConfirm(true);h.fail('egyFavs')
 await h.importFile({local:[{...draft,id:'local-2'}],favs:['local-2']})
 assert.deepEqual(h.state(),{local:[draft],favs:['local-1']})
 assert.equal(h.read('egyLocalProjects'),encoded([draft]));assert.equal(h.read('egyFavs'),encoded(['local-1']))
 assert.match(h.get('aMsg').textContent,/Could not save/)
})
test('clear action requires explicit confirmation and never removes unrelated preferences',()=>{
 const h=harness(seed())
 h.get('aReset').onclick();assert.deepEqual(h.state().local,[draft]);assert.equal(h.confirmed.length,1)
 h.chooseConfirm(true);h.get('aReset').onclick();assert.deepEqual(h.state(),{local:[],favs:[]})
 assert.equal(h.read('egyTheme'),'light');assert.match(h.get('aMsg').textContent,/cleared/)
})
test('two additions at the same clock tick do not collide and persist as local records',()=>{
 const h=harness(seed())
 for(const name of ['One','Two']){h.get('aName').value=name;h.get('aDesc').value='text';h.get('aVis').value='private';h.get('aAdd').onclick()}
 const all=h.state().local;assert.equal(new Set(all.map(p=>p.id)).size,3)
 assert.deepEqual(JSON.parse(h.read('egyLocalProjects')),all)
})
test('valid local text remains escaped in actual rendered card, not interpreted as markup',async()=>{
 const h=harness(seed());h.chooseConfirm(true)
 await h.importFile({local:[{...draft,name:'<img src=x onerror=alert(1)>',desc:'<b>text</b>'}],favs:[]})
 assert.match(h.get('grid').innerHTML,/&lt;img src=x onerror=alert\(1\)&gt;/)
 assert(!h.get('grid').innerHTML.includes('<img src=x'))
})
test('failed file reading displays error and allows retry without changing current data',async()=>{
 const h=harness(seed()),target={files:[{text:async()=>{throw Error('file unreadable')}}],value:'chosen.json'}
 await h.get('aImport').onchange({target});await new Promise(r=>setImmediate(r))
 assert.deepEqual(h.state().local,[draft]);assert.equal(target.value,'');assert.match(h.get('aMsg').textContent,/Invalid backup/)
})
