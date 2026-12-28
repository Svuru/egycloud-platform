import {createServer} from 'node:http'
import api from './api.mjs'
createServer(async(req,res)=>{
  try {
    const response=await api.fetch(new Request('http://127.0.0.1:8787'+req.url,{method:req.method}))
    res.writeHead(response.status,Object.fromEntries(response.headers))
    res.end(await response.text())
  }catch{res.writeHead(400);res.end()}
}).listen(8787,'127.0.0.1',()=>console.log('http://127.0.0.1:8787/api/v1/catalog'))
