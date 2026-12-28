import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {route} from './functions/gateway.mjs'
const port = Number(process.env.PORT || 8787)
const host = process.env.HOST || '127.0.0.1'
const ctype={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8','.svg':'image/svg+xml'}
ctype['.mp4']='video/mp4'
ctype['.jpg']='image/jpeg'
export async function asset(path) {
  if (!/^\/(?:fonts\/)?[\w-]+\.[a-z0-9]+$/.test(path) || !ctype[extname(path)]) return new Response(null,{status:404})
  try { return new Response(await readFile(new URL('./public'+path,import.meta.url)),{headers:{'Content-Type':ctype[extname(path)]}}) }
  catch { return new Response(null,{status:404}) }
}
export function start(env=process.env,send=fetch) {
  return createServer(async (req,res)=>{
    try {
      const hostname=req.headers.host
      if(!hostname || !/^[a-z\d.-]+(:\d{1,5})?$/i.test(hostname) || !req.url.startsWith('/') || req.url.startsWith('//')) throw Error()
      const scheme=env.APP_ORIGIN?.startsWith('https://')?'https://':'http://'
      const parts=[]
      let length=0
      for await (const data of req) {
        length+=data.length
        if(length>2048) throw Error()
        parts.push(data)
      }
      const request=new Request(scheme+hostname+req.url,{method:req.method,headers:req.headers,
        body:parts.length?Buffer.concat(parts):undefined})
      const response=await route(request,env,asset,send)
      res.writeHead(response.status,Object.fromEntries(response.headers))
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch { res.writeHead(400,{'Cache-Control':'no-store'});res.end('Unable to process request.') }
  })
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  start().listen(port,host,()=>console.log('Plate Relay | http://'+host+':'+port))
