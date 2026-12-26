import {catalog} from './catalog.mjs'

// A single bounded refresh for all callers in one process or Worker isolate.
export function makeHandler(load=catalog,clock=Date.now) {
  let pending, cached, until=0
  async function refresh(){
    try {
      const result = await load()
      cached = {status:200,body:result}
      until = clock() + (result.partial?60000:900000)
    } catch {
      cached = {status:503,body:{error:'source_unavailable'}}
      until = clock()+60000
    }
    return cached
  }
  return async function handle(request){
    const headers={'Access-Control-Allow-Origin':'https://svuru.github.io',
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
    if(new URL(request.url).pathname!=='/api/v1/catalog')
      return Response.json({error:'not_found'},{status:404,headers})
    if(request.method!=='GET')
      return Response.json({error:'method_not_allowed'},{status:405,headers:{...headers,Allow:'GET'}})
    if(!cached || clock()>=until){
      pending ??= refresh().finally(()=>{pending=null})
      await pending
    }
    const {status,body}=cached
    if(status===503) headers['Retry-After']='60'
    return Response.json(body,{status,headers})
  }
}
export default {fetch:makeHandler()}
