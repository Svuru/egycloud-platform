import {familyBackup,familyStore} from './family-backup.mjs'
import {device} from './device.mjs'
import {setup} from "./setup.mjs"
// SQLite-backed Durable Object. No R2, KV, paid services or external storage.
import api from './worker.mjs'
import {identity} from './identity.mjs'

const block=512*1024
const manifest='workspace/state.json'
class Store {
  constructor(storage){
    this.storage=storage
    this.sql=storage.sql
    this.sql.exec('CREATE TABLE IF NOT EXISTS chunks (name TEXT, n INTEGER, data BLOB NOT NULL, PRIMARY KEY(name,n))')
    this.sql.exec('CREATE TABLE IF NOT EXISTS objects (name TEXT PRIMARY KEY, version TEXT, parts INTEGER)')
  }
  info(name){return this.sql.exec('SELECT version,parts FROM objects WHERE name=?',name).toArray()[0]}
  get(name){
    const row=this.info(name)
    if(!row)return null
    const read=n=>this.sql.exec('SELECT data FROM chunks WHERE name=? AND n=?',name,n).one().data
    if(name===manifest){
      const decoder=new TextDecoder()
      let text=''
      for(let n=0;n<row.parts;n++)text+=decoder.decode(read(n),{stream:true})
      const state=JSON.parse(text+decoder.decode())
      return {etag:row.version,json:()=>state}
    }
    let i=0
    return {body:new ReadableStream({pull(controller){
      controller.enqueue(new Uint8Array(read(i++)))
      if(i===row.parts)controller.close()
    }})}
  }
  delete(name){
    this.sql.exec('DELETE FROM chunks WHERE name=?',name)
    this.sql.exec('DELETE FROM objects WHERE name=?',name)
  }
  async put(name,value,opts){
    if(name!==manifest){
      // Stage the file in this request, then commit it with the manifest.
      const content=value instanceof ArrayBuffer?value:await new Response(value).arrayBuffer()
      if(content.byteLength!==this.length)throw Error('incomplete upload')
      this.pending={name,data:new Uint8Array(content)}
      return true
    }
    return this.storage.transactionSync(()=>{
      const previous=this.info(name)
      const condition=opts.onlyIf
      if(condition.etagDoesNotMatch==='*'?!!previous:previous?.version!==condition.etagMatches)return null
      const save=(key,data)=>{
        for(let i=0;i<data.length;i+=block)
          this.sql.exec('INSERT INTO chunks VALUES (?,?,?)',key,i/block,data.slice(i,i+block).buffer)
        this.sql.exec('INSERT INTO objects VALUES (?,?,?)',key,crypto.randomUUID(),Math.ceil(data.length/block))
      }
      if(this.pending)save(this.pending.name,this.pending.data)
      this.delete(name)
      save(name,new TextEncoder().encode(value))
      return true
    })
  }
}
export class Workspace {
  constructor(ctx,env){this.ctx=ctx;this.env=env}
  async fetch(req){
    if(new URL(req.url).pathname.startsWith('/api/v1/bobo-device/'))return device(req,this.env,this.ctx.storage,identity)
    if(new URL(req.url).pathname==='/api/v1/bobo-progress')
      return familyBackup(req,this.env,identity,familyStore(this.ctx.storage))
    const length=Number(req.headers.get('content-length')||0)
    if(req.method==='POST'&&length>8*1024*1024)
      return Response.json({error:'free_file_limit'},{status:413,headers:{'Access-Control-Allow-Origin':this.env.FRONTEND_ORIGIN}})
    const store=new Store(this.ctx.storage)
    store.length=length
    return api.fetch(req,{...this.env,BUCKET:store})
  }
}
export default {
  async fetch(req,env){
    const {pathname}=new URL(req.url)
    if(pathname==='/setup'&&req.method==='GET')return setup(env.GOOGLE_CLIENT_ID)
    if(pathname==='/api/v1/health')return Response.json({backend:'egy-cloud',storage:'sqlite',
      configured:!!(env.GOOGLE_CLIENT_ID&&env.OWNER_SUB),maxFileBytes:8388608})
    if(pathname==='/api/v1/catalog'||req.method==='OPTIONS')return api.fetch(req,env)
    if(pathname==='/api/v1/identify'&&req.method==='GET'){
      // Report only the verified caller's own subject. Never self-assign permissions.
      const result=await identity(req,env,undefined,true)
      return Response.json(result.status?{error:'identity_unavailable'}:result,
        {status:result.status||200,headers:{'Cache-Control':'no-store','Access-Control-Allow-Origin':env.FRONTEND_ORIGIN}})
    }
    if(!pathname.startsWith('/api/v1/'))return new Response('Not found',{status:404})
    return env.WORKSPACE.get(env.WORKSPACE.idFromName('owner-v1')).fetch(req)
  }
}
