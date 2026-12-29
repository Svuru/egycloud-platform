import {issue,valid} from './tickets.mjs'
import catalog from './api.mjs'
import {identity} from './identity.mjs'

const root='/api/v1/'
const stateKey='workspace/state.json'
const maxFile=90*1024*1024
const encoder=new TextEncoder()
const fail=(status,error)=>{throw Object.assign(new Error(error),{clientStatus:status})}
const bytes=s=>encoder.encode(s).length
const validId=s=>/^[a-z0-9][a-z0-9_-]{0,62}$/.test(s)
function field(v,max,empty=false){
  if(typeof v!=='string'||(!empty&&!v.trim())||v.length>max||/[\x00-\x1f]/.test(v))fail(400,'invalid_field')
  return v.trim()
}
async function body(req){
  if(req.headers.get('content-type')?.split(';')[0]!=='application/json')fail(415,'json_required')
  const reader=req.body?.getReader()
  if(!reader)fail(400,'invalid_json')
  let size=0,text=''
  const decoder=new TextDecoder()
  for(;;){
    const {value,done}=await reader.read()
    if(done)break
    size+=value.length
    if(size>8192)fail(413,'json_too_large')
    text+=decoder.decode(value,{stream:true})
  }
  try{
    const obj=JSON.parse(text+decoder.decode())
    if(obj && !Array.isArray(obj) && typeof obj==='object')return obj
  }catch{}
  fail(400,'invalid_json')
}
const progress=p=>p.tasks.length?Math.round(100*p.tasks.filter(t=>t.done).length/p.tasks.length):null
const summary=p=>({id:p.id,name:p.name,description:p.description,progress:progress(p)})
function snapshot(s,quota){
  return {revision:s.revision,updatedAt:s.updatedAt,quotaBytes:quota,usedBytes:s.used,
    backups:s.history.map(h=>({revision:h.revision,updatedAt:h.updatedAt})),
    projects:s.projects.map(p=>({...p,progress:progress(p)}))}
}
export function service(auth=identity){
  return async function handle(req,env){
    const path=new URL(req.url).pathname
    if(path===root+'catalog')return catalog.fetch(req)
    const origin=req.headers.get('origin')
    const headers=new Headers({'Cache-Control':'private, no-store','Vary':'Origin',
      'X-Content-Type-Options':'nosniff','Access-Control-Expose-Headers':'ETag, Content-Disposition'})
    const json=(data,status=200)=>Response.json(data,{status,headers})
    const sameHost=origin===new URL(req.url).origin && origin?.startsWith('https://')
    if(origin && !sameHost && origin!==(env.FRONTEND_ORIGIN||'https://svuru.github.io'))return json({error:'origin_denied'},403)
    if(origin)headers.set('Access-Control-Allow-Origin',origin)
    const method=req.method
    if(method==='OPTIONS'){
      headers.set('Access-Control-Allow-Methods','GET, PUT, POST, DELETE, OPTIONS')
      headers.set('Access-Control-Allow-Headers','Authorization, Content-Type, If-Match, If-None-Match, X-Filename')
      return new Response(null,{status:204,headers})
    }
    try{
      const bucket=env.BUCKET
      const isPublic=path===root+'public/projects'&&method==='GET'
      const link=method==='GET' && /^\/api\/v1\/projects\/[a-z0-9_-]+\/files\/[a-f0-9-]{36}$/.test(path) &&
        await valid(env,path,new URL(req.url).searchParams.get('ticket'))
      const user=isPublic||link?{}:await auth(req,env)
      if(user.status)fail(user.status,user.status===401?'login_required':user.status===403?'not_allowed':'auth_not_configured')
      if(path===root+'me'&&method==='GET')return json(user)
      if(!bucket)fail(503,'storage_not_configured')
      const owner=user.role==='owner'
      const signing=method==='POST' && /^\/api\/v1\/projects\/[a-z0-9_-]+\/files\/[a-f0-9-]{36}\/ticket$/.test(path)
      if(signing&&!owner)fail(403,'owner_only')
      const write=method!=='GET'&&!signing
      if(write&&!owner&&user.role!=='editor')fail(403,'read_only')
      const object=await bucket.get(stateKey)
      const current=object?await object.json():{projects:[],history:[],revision:0,updatedAt:null,used:0}
      const etag='"'+current.revision+'"'
      headers.set('ETag',etag)
      const quota=Number(env.QUOTA_BYTES||536870912)
      if(!Number.isSafeInteger(quota)||quota<1)fail(503,'invalid_quota')
      if(isPublic)return json({items:current.projects.filter(p=>p.visible).map(summary)})
      if(path===root+'sync'&&!write){
        if(req.headers.get('if-none-match')===etag)return new Response(null,{status:304,headers})
        return json(snapshot(current,quota))
      }
      if(write){
        if(!req.headers.has('if-match'))fail(428,'revision_required')
        if(req.headers.get('if-match')!==etag)fail(412,'reload_and_reconcile')
      }
      if(signing){
        const target=path.slice(0,-7)
        const [, , , ,id, ,key]=target.split('/')
        if(!current.projects.find(p=>p.id===id)?.files.some(f=>f.id===key))fail(404,'missing_file')
        const ticket=await issue(env,target)
        if(!ticket)fail(503,'tickets_not_configured')
        return json({path:target+'?ticket='+ticket,expiresIn:60})
      }
      const next=structuredClone(current)
      const projectRoute=/^\/api\/v1\/projects\/([^/]+)(?:\/(tasks|files)(?:\/([^/]+))?)?$/.exec(path)
      const restore=/^\/api\/v1\/restore\/(\d+)$/.exec(path)
      let upload
      if(restore&&method==='POST'){
        if(!owner)fail(403,'owner_only')
        const old=current.history.find(h=>h.revision===Number(restore[1]))
        if(!old)fail(404,'backup_missing')
        next.projects=structuredClone(old.projects)
        // Restoring an old snapshot must never silently republish content.
        for(const p of next.projects)p.visible=false
      }else if(projectRoute){
        const [,id,kind,key]=projectRoute
        if(!validId(id)||(key&&!validId(key)))fail(400,'invalid_id')
        let p=next.projects.find(p=>p.id===id)
        if(!kind&&method==='PUT'){
          const data=await body(req)
          if(!owner&&(p?.visible||data.visible!==undefined))fail(403,'owner_only')
          if(data.visible!==undefined&&typeof data.visible!=='boolean')fail(400,'invalid_visibility')
          if(!p){
            p={id,tasks:[],files:[],visible:false}
            next.projects.push(p)
          }
          p.name=field(data.name,100)
          p.description=field(data.description??'',700,true)
          if(data.visible!==undefined)p.visible=data.visible
        }else{
          if(!p)fail(404,'missing_project')
          if(!owner&&p.visible&&write)fail(403,'owner_only')
          if(kind==='tasks'&&key&&method==='PUT'){
            const data=await body(req)
            if(typeof data.done!=='boolean')fail(400,'invalid_task')
            const task={id:key,title:field(data.title,180),done:data.done}
            p.tasks=p.tasks.filter(t=>t.id!==key).concat(task)
          }else if(kind==='tasks'&&key&&method==='DELETE'){
            if(!owner)fail(403,'owner_only')
            if(!p.tasks.some(t=>t.id===key))fail(404,'missing_task')
            p.tasks=p.tasks.filter(t=>t.id!==key)
          }else if(kind==='files'&&!key&&method==='POST'){
            let filename
            try{filename=decodeURIComponent(req.headers.get('x-filename')||'')}catch{fail(400,'invalid_filename')}
            filename=field(filename,150)
            if(/[\\/]/.test(filename)||!/[.](apk|zip|pdf|md|txt|docx|png|jpe?g|webp|mp4|fig|json)$/i.test(filename))
              fail(400,'unsupported_file')
            const size=Number(req.headers.get('content-length'))
            if(!req.body||!Number.isSafeInteger(size)||size<=0)fail(411,'length_required')
            if(size>maxFile||next.used+size>quota)fail(413,'quota_exceeded')
            const file={id:crypto.randomUUID(),filename,size,createdAt:new Date().toISOString()}
            p.files.push(file)
            next.used+=size
            upload='files/'+id+'/'+file.id
          }else if(kind==='files'&&key){
            const f=p.files.find(f=>f.id===key)
            if(!f)fail(404,'missing_file')
            if(method==='GET'){
              const data=await bucket.get('files/'+id+'/'+key)
              if(!data)fail(404,'missing_object')
              headers.delete('ETag')
              headers.set('Referrer-Policy','no-referrer')
              headers.set('Content-Type','application/octet-stream')
              headers.set('Content-Disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(f.filename).replace(/'/g,'%27'))
              return new Response(data.body,{headers})
            }
            if(method!=='DELETE')fail(405,'method_not_allowed')
            if(!owner)fail(403,'owner_only')
            p.files=p.files.filter(f=>f.id!==key)
          }else fail(405,'method_not_allowed')
        }
      }else fail(404,'not_found')
      next.history=[{revision:current.revision,updatedAt:current.updatedAt,projects:current.projects},...current.history].slice(0,10)
      next.revision++
      next.updatedAt=new Date().toISOString()
      const encoded=JSON.stringify(next)
      if(bytes(encoded)>4*1024*1024)fail(413,'metadata_limit')
      if(upload){
        const length=Number(req.headers.get("content-length"))
        const content=length<=1048576?await req.arrayBuffer():req.body
        if(content instanceof ArrayBuffer && content.byteLength!==length)fail(400,"length_mismatch")
        await bucket.put(upload,content)
      }
      const saved=await bucket.put(stateKey,encoded,{onlyIf:object?{etagMatches:object.etag}:{etagDoesNotMatch:'*'}})
      if(!saved){
        if(upload)await bucket.delete(upload)
        headers.delete('ETag')
        fail(412,'reload_and_reconcile')
      }
      headers.set('ETag','"'+next.revision+'"')
      return json(snapshot(next,quota))
    }catch(e){
      if(e.clientStatus)return json({error:e.message},e.clientStatus)
      return json({error:'storage_unavailable'},503)
    }
  }
}
export default {fetch:service()}
