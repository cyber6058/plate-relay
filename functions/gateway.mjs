// One-shot OAuth import shared by the Worker and the local Node server.
// No tokens, identifiers or server-side routine store survive a request.
const rules = {
  'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self' https://hevy.com; connect-src 'self'; img-src 'self' data:",
  // Keep a real Origin on the same-origin POST, never send the callback URL or query.
  'Referrer-Policy': 'strict-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Cache-Control': 'no-store, private'
}
const identity = 'https://hevy.com'
const pageSize = 10
const maxPages = 5
function conf(env,url,req) {
  const secure = url.protocol === 'https:'
  const origin = String(env.APP_ORIGIN || '').replace(/\/$/,'')
  const contact = /^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(env.SUPPORT_EMAIL) ? env.SUPPORT_EMAIL :
    /^https:\/\/github\.com\/[\w-]+\/[\w.-]+\/issues$/.test(env.SUPPORT_URL) ? env.SUPPORT_URL : ''
  const allowed = secure || ['localhost','127.0.0.1'].includes(url.hostname)
  const configured = Boolean(origin===url.origin && allowed && env.HEVY_CLIENT_ID && env.HEVY_CLIENT_SECRET && contact)
  // Only invited testers may start OAuth while Hevy reviews the integration.
  const review=Boolean(env.HEVY_REVIEW_PATH)
  const path=review && /^[a-z0-9-]{20,80}$/.test(env.HEVY_REVIEW_PATH) ? env.HEVY_REVIEW_PATH : ''
  const ticket=path && (secure?'__Host-relay_test=':'relay_test=')+path
  const invited=Boolean(ticket && (req.headers.get('cookie')||'').split(';').some(c=>c.trim()===ticket))
  const ready=configured && (!review || invited)
  return {origin,ready,contact,secure,review,ticket,invite:configured && path && url.pathname==='/review/'+path}
}
function cookie({secure},value) {
  const name=secure?'__Host-plate_relay':'plate_relay'
  return name+'='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+(value?600:0)+(secure?'; Secure':'')
}
function valid(req,config,state) {
  const name = config.secure?'__Host-plate_relay=':'plate_relay='
  const entries=(req.headers.get('cookie')||'').split(';').map(c=>c.trim()).filter(c=>c.startsWith(name))
  return entries.length === 1 && /^[0-9a-f]{64}$/.test(state) && entries[0] === name+state
}
function stateValue() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('')
}
const human = (s,fallback) => typeof s==='string' && s.trim() ? s.trim().slice(0,100) : fallback
export function simplify(r) {
  return {
    title:human(r?.title,'Untitled routine'),
    exercises:(Array.isArray(r?.exercises)?r.exercises:[]).slice(0,100).map(e => ({
      title:human(e?.title,'Untitled exercise'),
      kg:(Array.isArray(e?.sets)?e.sets:[]).slice(0,100).map(s=>
        typeof s?.weight_kg==='number' && s.weight_kg>0 && s.weight_kg<=1500 ? s.weight_kg : null)
    }))
  }
}
async function exchange(code,env,send) {
  const body = new URLSearchParams({grant_type:'authorization_code',code,
    client_id:env.HEVY_CLIENT_ID,client_secret:env.HEVY_CLIENT_SECRET})
  // Inspect the first response only. Redirects fail the ok check on both runtimes.
  const opts={redirect:'manual',signal:AbortSignal.timeout(18000)}
  const response = await send(identity+'/api/token',{...opts,method:'POST',body,
    headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'}})
  if (!response.ok) return {error:response.status===429?'limit':'exchange'}
  const {access_token} = await response.json()
  if (!access_token || typeof access_token!=='string') return {error:'exchange'}
  const routines=[]
  for(let page=1;page<=maxPages;page++){
    const response=await send('https://api.hevyapp.com/v1/routines?page='+page+'&pageSize='+pageSize,{
      ...opts,method:'GET',headers:{Authorization:'Bearer '+access_token,Accept:'application/json'}
    })
    if (!response.ok) return {error:response.status===429?'limit':'routines'}
    const data=await response.json()
    if(!Array.isArray(data?.routines)) return {error:'routines'}
    routines.push(...data.routines.slice(0,pageSize).map(simplify))
    if (!data.routines.length || !(Number(data.page_count)>page)) return {routines,more:false}
  }
  return {routines,more:true}
}
export async function route(req,env,asset,send=fetch) {
  const url=new URL(req.url), path=url.pathname, config=conf(env,url,req)
  const plain=(msg,status)=>new Response(msg,{status,headers:{...rules,'Content-Type':'text/plain; charset=utf-8'}})
  if(path.startsWith('/review/')) {
    if(req.method!=='GET' || !config.invite) return plain('Invitation not found.',404)
    return new Response(null,{status:303,headers:{...rules,Location:config.origin+'/',
      'Set-Cookie':config.ticket+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=7200'+(config.secure?'; Secure':'')}})
  }
  if(path==='/oauth/start') {
    if(req.method!=='POST') return plain('Use the import button to begin.',405)
    if(!config.ready) return plain('Hevy import is not configured on this host. Return to the demo.',503)
    if(req.headers.get('origin')!==config.origin || !req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')) return plain('Origin rejected.',403)
    if(!new URLSearchParams(await req.text()).has('consent','yes')) return plain('Consent required.',400)
    const state=stateValue()
    const target=new URL(identity+'/oauth/authorize')
    target.search=new URLSearchParams({client_id:env.HEVY_CLIENT_ID,redirect_uri:config.origin+'/oauth/callback',state})
    return new Response(null,{status:303,headers:{...rules,Location:target.href,'Set-Cookie':cookie(config,state)}})
  }
  if(req.method!=='GET' && req.method!=='HEAD') return plain('Method not allowed.',405)
  if(path==='/api/status') {
    return Response.json({ready:config.ready,contact:config.contact,...(config.review?{review:true}:{})},{headers:rules})
  }
  if(path==='/oauth/callback') {
    const q=url.searchParams
    if(req.method!=='GET') return plain('Method not allowed.',405)
    let result
    if(!config.ready || !valid(req,config,q.get('state'))) result={error:'state'}
    else if(q.has('error')) result={error:'cancel'}
    else if(!q.get('code') || q.get('code').length>4096) result={error:'code'}
    else {
      try { result=await exchange(q.get('code'),env,send) }
      catch { result={error:'network'} }
    }
    const template=await asset('/index.html')
    if(!template.ok) return plain('Could not open the import screen.',503)
    // Inert JSON with all HTML delimiters escaped. Use a function to prevent $ substitution.
    const input=JSON.stringify(result).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026')
    return new Response((await template.text()).replace('<!--IMPORT-->',()=>'<script type="application/json" id="payload">'+input+'</script>'),
      {headers:{...rules,'Content-Type':'text/html; charset=utf-8','Set-Cookie':cookie(config,'')}})
  }
  const resource = await asset(path==='/'?'/index.html':path==='/privacy'?'/privacy.html':path)
  if(!resource.ok) return resource.status===416 ? plain('Invalid range',416) : plain('Not found',404)
  const headers = new Headers(resource.headers)
  for(const [key,value] of Object.entries(rules)) headers.set(key,value)
  if(path==='/relay.mp4' && resource.status===200) {
    headers.set('Accept-Ranges','bytes')
    const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range')||'')
    if(req.method==='GET' && range && (range[1]||range[2])) {
      // Some static hosts return the entire small clip even for a range request.
      const file=await resource.arrayBuffer(), size=file.byteLength
      const start=range[1]?Number(range[1]):Math.max(0,size-Number(range[2]))
      const end=range[1] && range[2]?Math.min(size-1,Number(range[2])):size-1
      if(start>end) return new Response(null,{status:416,headers:{...rules,'Content-Range':'bytes */'+size}})
      headers.set('Content-Range','bytes '+start+'-'+end+'/'+size)
      headers.set('Content-Length',String(end-start+1))
      return new Response(file.slice(start,end+1),{headers,status:206})
    }
  }
  if(/\.(ttf|css|js|svg)$/.test(path)) headers.set('Cache-Control','public, max-age=300')
  return new Response(req.method==='HEAD'?null:resource.body,{headers,status:resource.status})
}
