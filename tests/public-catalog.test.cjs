const assert=require('node:assert/strict')
const test=require('node:test')
const fs=require('node:fs')
const path=require('node:path')
const vm=require('node:vm')
const page=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8')
const source=page.slice(page.lastIndexOf('<script>')+8,page.lastIndexOf('</script>'))
const exactFixture=JSON.parse(fs.readFileSync(process.env.EGYCLOUD_CATALOG_FIXTURE||path.resolve(__dirname,'fixtures/public-catalog.v1.json'),'utf8'))
function harness({response=async()=>({ok:true,json:async()=>exactFixture}),initial={}}={}){
 const fields={},calls=[],links=[]
 const get=id=>fields[id]||={id,value:'',innerHTML:'',textContent:'',style:{},classList:{add(){},contains(){return false},toggle(){}},addEventListener(){},setAttribute(){},scrollIntoView(){},focus(){},click(){},showModal(){this.open=true},close(){this.open=false}}
 const d={getElementById:get,querySelectorAll:s=>s==='[data-lang]'?['ar','en','sv'].map(lang=>{const el=get('lang-'+lang);el.dataset={lang};return el}):[],body:get('body'),documentElement:{},addEventListener(){},createElement:()=>get('download'),activeElement:{tagName:'BODY'}}
 const loc={hash:''}
 const storage={egyLang:'en',...initial,
   getItem(key){return Object.hasOwn(this,key)?this[key]:null},
   setItem(key,value){this[key]=String(value)},
   removeItem(key){delete this[key]}
 }
 const ctx=vm.createContext({localStorage:storage,sessionStorage:{},document:d,window:{addEventListener(){}},navigator:{onLine:false},location:loc,history:{replaceState(_a,_b,hash){loc.hash=hash}},Blob,URL,Date,setTimeout(){},AbortSignal,fetch(...args){calls.push(args);return response(...args)},console})
 vm.runInContext(source,ctx)
 const tick=()=>new Promise(r=>setImmediate(r))
 const exec=code=>vm.runInContext(code,ctx)
 return {get,ctx,calls,exec,tick}
}
const stable=(id,slug,tag='v2')=>{
 const repository='https://github.com/Svuru/'+slug,releasesUrl=repository+'/releases'
 const latest={tag,publishedAt:'2026-12-01T10:00:00Z',url:releasesUrl+'/tag/'+encodeURIComponent(tag),assets:[{name:'bad.apk',url:'https://example.invalid/no.apk',bytes:100}]}
 return {id,repository,releasesUrl,releaseStatus:'available',latest,releases:[latest]}
}
const snap=(items,partial=false)=>({schemaVersion:1,generatedAt:'2026-12-23T17:51:24.810Z',partial,items})
test('real shipped saved snapshot is read from the relative path, labels empty public releases and retains original cards',async()=>{
 const h=harness();await h.tick()
 assert.equal(h.calls.length,1);assert.equal(h.calls[0][0],'./backend/catalog.v1.json')
 assert.equal(h.calls[0][1].credentials,'omit');assert.equal(h.calls[0][1].redirect,'error')
 const html=h.get('grid').innerHTML
 assert.equal((html.match(/class="release-evidence"/g)||[]).length,3)
 assert.match(html,/2026-12-23T17:51:24.810Z/);assert.match(html,/No stable release in this saved snapshot/)
 assert.match(html,/Older APK link \(unverified\)/);assert.match(html,/Fitness &amp; Sport/)
 assert.match(html,/Program site/);assert.match(html,/bobo-kids\/releases/)
 assert.match(h.get('stats').innerHTML,/Listed APK links/);assert(!page.includes('always download the latest release directly here'))
 assert.equal(h.exec("releaseEvidence(BASE.find(p=>p.id==='msryyn'))"),'')
})
test('only exact allowed public stable release page is shown; asset metadata never becomes a download',async()=>{
 const row=stable('bobo','bobo-kids','release/2 <test>')
 const h=harness({response:async()=>({ok:true,json:async()=>snap([row],true)})});await h.tick()
 const html=h.get('grid').innerHTML
 assert.match(html,/release%2F2%20%3Ctest%3E/);assert.match(html,/release\/2 &lt;test&gt;/)
 assert.match(html,/Partial snapshot/);assert(!html.includes('https://example.invalid/no.apk'))
 assert.match(html,/Older APK link \(unverified\)/);assert.match(html,/Public release page/)
})
test('wrong repository, duplicate ID or mismatched release URL is rejected per item without losing a valid sibling',async()=>{
 const bad=stable('bobo','bobo-kids-private'),foreign=stable('fitness','fitness-sport')
 foreign.latest.url='https://example.invalid/bad'
 const good=stable('khutwa','khutwa-freelance','stable-1')
 const h=harness({response:async()=>({ok:true,json:async()=>snap([bad,foreign,good,bad],true)})});await h.tick()
 const html=h.get('grid').innerHTML
 assert.match(html,/khutwa-freelance\/releases\/tag\/stable-1/)
 assert(!html.includes('https://example.invalid/bad'));assert(!html.includes('bobo-kids-private'))
 assert.match(html,/Public release data unavailable/)
 const dup=h.exec("parsePublicCatalog("+JSON.stringify(snap([good,good]))+").items.get('khutwa').status")
 assert.equal(dup,'unavailable')
 const malformed={...bad,id:'bobo',repository:'https://github.com/Svuru/bobo-kids',releasesUrl:'https://github.com/Svuru/bobo-kids/releases',latest:{...bad.latest,tag:'\ud800'}}
 assert.equal(h.exec("parsePublicCatalog("+JSON.stringify(snap([malformed,good]))+").items.get('khutwa').status"),'available')
})
test('missing snapshot, malformed JSON and invalid schema degrade safely without hiding program links',async()=>{
 for(const response of [async()=>({ok:false}),async()=>({ok:true,json:async()=>{throw Error('not json')}}),async()=>({ok:true,json:async()=>({schemaVersion:999})})]){
  const h=harness({response});await h.tick()
  assert.match(h.get('grid').innerHTML,/Public release data unavailable/)
  assert.match(h.get('grid').innerHTML,/bobo-kids/);assert.match(h.get('grid').innerHTML,/Program site/)
 }
})
test('private/local objects including colliding IDs never receive public evidence or new release URLs',async()=>{
 const local={id:'bobo',name:'Local only test',desc:'Private fixture',vis:'private'}
 const h=harness({initial:{egyLocalProjects:JSON.stringify([local])}});await h.tick()
 assert.equal(h.exec("releaseEvidence(all().find(p=>p.name.ar==='Local only test'))"),'')
 assert.equal((h.get('grid').innerHTML.match(/class="release-evidence"/g)||[]).length,3)
})
test('language switch and already-open detail update while preserving original detail and selected project',async()=>{
 let resolve
 const h=harness({response:()=>new Promise(r=>{resolve=r})})
 h.exec("showDetail('bobo')")
 assert.match(h.get('dlgBody').innerHTML,/Reading release snapshot/)
 const row=stable('bobo','bobo-kids')
 resolve({ok:true,json:async()=>snap([row])});await h.tick()
 assert.match(h.get('dlgBody').innerHTML,/Latest stable release in snapshot/)
 assert.equal(h.get('dlgTitle').textContent,'BOBO Kids');assert.equal(h.get('dlg').open,true)
 h.get('lang-sv').onclick();h.exec("showDetail('bobo')")
 assert.match(h.get('dlgBody').innerHTML,/Senaste stabila versionen/)
 h.get('lang-ar').onclick();h.exec("showDetail('bobo')")
 assert.match(h.get('dlgBody').innerHTML,/أحدث إصدار مستقر/)
})
test('BOBO release passes through catalog and HTTP handler into the open detail in all three languages',async()=>{
 const {catalog}=await import('../backend/catalog.mjs')
 const {makeHandler}=await import('../backend/api.mjs')
 const github=async url=>{
   if(url.endsWith('/bobo-kids'))return Response.json({full_name:'Svuru/bobo-kids',visibility:'public',private:false})
   if(url.endsWith('/bobo-kids/releases?per_page=30'))return Response.json([
    {draft:false,prerelease:true,tag_name:'preview',published_at:'2026-12-24T11:00:00Z'},
    {draft:false,prerelease:false,tag_name:'v10',published_at:'2026-12-23T12:00:00Z',assets:[]}
   ])
   return new Response(null,{status:404})
 }
 const handler=makeHandler(()=>catalog(github))
 const h=harness({response:()=>handler(new Request('https://preview.invalid/api/v1/catalog'))})
 h.exec("showDetail('bobo')");await h.tick()
 for(const lang of ['en','sv','ar']){
   h.get('lang-'+lang).onclick();h.exec("showDetail('bobo')")
   const body=h.get('dlgBody').innerHTML
   assert(body.includes('https://github.com/Svuru/bobo-kids/releases/tag/v10'))
   assert(!body.includes('/tag/preview'))
   assert(!body.includes('bobo-kids-private'))
 }
})

test('BOBO prioritises its website, never promotes the old debug APK or counts it in filters',async()=>{
 const h=harness();await h.tick()
 for(const lang of ['en','sv','ar']){
  h.get('lang-'+lang).onclick();h.exec("showDetail('bobo')")
  for(const id of ['grid','dlgBody']){
   const html=h.get(id).innerHTML
   assert.match(html,/bobo-site53/)
   assert(html.includes('https://svuru.github.io/bobo-kids/'))
   assert(!html.includes('/bobo-kids/releases/download/'))
   assert(html.includes('https://github.com/Svuru/bobo-kids/releases'))
  }
 }
 h.exec("filter='apk';render()")
 assert(!h.get('grid').innerHTML.includes('bobo-site53'))
})
test('ambiguous release path segments are never rendered as stable release links',async()=>{
 for(const tag of ['.','..','v1\n']){
  const row=stable('bobo','bobo-kids',tag)
  const h=harness({response:async()=>({ok:true,json:async()=>snap([row])})});await h.tick()
  assert.equal(h.exec("publicCatalog.items.get('bobo').status"),'unavailable')
 }
})
