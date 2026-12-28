import {test} from 'node:test'
import assert from 'node:assert/strict'
import {route} from '../functions/gateway.mjs'
import {asset} from '../server.mjs'
import worker from '../worker.mjs'
const root='https://example.org'
const env={APP_ORIGIN:root,SUPPORT_EMAIL:'test@example.org',HEVY_CLIENT_ID:'fixture-client',HEVY_CLIENT_SECRET:'fixture-secret'}
const request=(path,opts={})=>new Request(root+path,opts)
const post=(consent=true,origin=root)=>request('/oauth/start',{method:'POST',headers:{origin},body:new URLSearchParams({consent:consent?'yes':'no'})})
async function redirect(){
  const r=await route(post(),env,asset)
  const u=new URL(r.headers.get('location'))
  const state=u.searchParams.get('state')
  const cookie=r.headers.get('set-cookie')
  const callback=(args='code=abc',s=state,c=cookie.split(';')[0])=>request('/oauth/callback?'+args+'&state='+s,{headers:{cookie:c}})
  return {u,cookie,state,callback}
}
async function result(req,send){
  const res=await route(req,env,asset,send)
  assert.match(res.headers.get('cache-control'),/no-store/)
  assert.match(res.headers.get('set-cookie'),/Max-Age=0/)
  const html=await res.text()
  assert.doesNotMatch(html,/fixture-secret|fake-token|fake-user|user-id|private-note|refresh-token/)
  const input=html.match(/id="payload">([^<]+)<\/script>/)[1]
  return JSON.parse(input)
}
test('start checks host, consent, methods and app configuration',async()=>{
  assert.equal((await route(post(),{},asset)).status,503)
  assert.equal((await route(post(false),env,asset)).status,400)
  assert.equal((await route(post(true,'https://elsewhere.example'),env,asset)).status,403)
  assert.equal((await route(request('/oauth/start'),env,asset)).status,405)
  assert.equal((await route(post(),{...env,APP_ORIGIN:'https://other.example'},asset)).status,503)
  const status=await (await route(request('/api/status'),env,asset)).json()
  assert.deepEqual(status,{ready:true,contact:env.SUPPORT_EMAIL})
})
test('only invited testers can start imports during review, while the demo stays open',async()=>{
  const slug='this-is-only-a-fixture'
  const settings={...env,SUPPORT_EMAIL:'',SUPPORT_URL:'https://github.com/example/project/issues',HEVY_REVIEW_PATH:slug}
  const run=r=>route(r,settings,asset)
  assert.equal((await run(request('/'))).status,200)
  assert.equal((await run(request('/review/wrong'))).status,404)
  assert.equal((await run(post())).status,503)
  const status=await (await run(request('/api/status'))).json()
  assert.deepEqual(status,{ready:false,review:true,contact:settings.SUPPORT_URL})
  const access=await run(request('/review/'+slug))
  assert.equal(access.status,303)
  assert.equal(access.headers.get('location'),root+'/')
  const ticket=access.headers.get('set-cookie')
  assert.match(ticket,/HttpOnly; SameSite=Lax; Max-Age=7200; Secure/)
  const r=post()
  r.headers.set('cookie',ticket.split(';')[0])
  const begin=await run(r)
  assert.equal(begin.status,303)
  assert.ok(!begin.headers.get('location').includes(slug))
  assert.equal((await route(r,{...settings,HEVY_REVIEW_PATH:'invalid'},asset)).status,503)
})
test('state changes, callback is exact and cookie is temporary and private',async()=>{
  const {u,cookie,state}=await redirect()
  assert.equal(u.origin+u.pathname,'https://hevy.com/oauth/authorize')
  assert.equal(u.searchParams.get('redirect_uri'),root+'/oauth/callback')
  assert.equal(u.searchParams.get('client_id'),env.HEVY_CLIENT_ID)
  assert.doesNotMatch(u.href,/fixture-secret/)
  assert.notEqual(state,(await redirect()).state)
  assert.match(cookie,/^__Host-plate_relay=[0-9a-f]{64}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=600; Secure/)
})
test('invalid state, denial or bad callback never use the token endpoint',async()=>{
  const {callback}=await redirect()
  let calls=0
  for(const [req,reason] of [[callback('code=t','wrong'),'state'],[callback('code=abc',undefined,''),'state'],[callback('error=access_denied'),'cancel'],[callback('code='),'code']])
    assert.equal((await result(req,()=>{calls++})).error,reason)
  assert.equal(calls,0)
})
const token=()=>Response.json({access_token:'fake-token',refresh_token:'refresh-token',username:'fake-user',user_id:'user-id'})
test('two mock pages, auth methods, minimization, escaping and nonnumeric sets',async()=>{
  const {callback}=await redirect()
  const calls=[]
  const title='</script><b> & $&'
  const data=await result(callback(),async(url,opts)=>{
    calls.push({url,opts})
    if(calls.length===1) return token()
    return Response.json({page_count:2,routines:[{title,exercises:[{title:'Press',notes:'private-note',sets:[{weight_kg:50},{weight_kg:null},{weight_kg:55}]}]}]})
  })
  assert.equal(calls[0].url,'https://hevy.com/api/token')
  assert.equal(calls[0].opts.method,'POST')
  assert.equal(calls[0].opts.body.get('grant_type'),'authorization_code')
  assert.equal(calls[0].opts.body.get('client_secret'),'fixture-secret')
  assert.equal(calls[1].opts.headers.Authorization,'Bearer fake-token')
  assert.equal(calls[2].url,'https://api.hevyapp.com/v1/routines?page=2&pageSize=10')
  assert.equal(data.routines.length,2)
  assert.deepEqual(data.routines[0],{title,exercises:[{title:'Press',kg:[50,null,55]}]})
})
test('credentialed requests reject redirects without following them',async()=>{
  const {callback}=await redirect()
  for (const phase of [1,2]) {
    let requests=0
    const data=await result(callback(),async (url,opts)=>{
      assert.equal(opts.redirect,'manual')
      requests++
      if (requests<phase) return token()
      return Response.redirect('https://example.org/elsewhere',307)
    })
    assert.equal(data.error,phase===1?'exchange':'routines')
    assert.equal(requests,phase)
  }
})
test('mock API failures are bounded and private',async()=>{
  const {callback}=await redirect()
  const afterToken=status=>async url=>url.endsWith('/api/token')?token():new Response(null,{status})
  for(const [send,code] of [[async()=>new Response(null,{status:401}),'exchange'],[afterToken(429),'limit'],[afterToken(403),'routines'],[()=>{throw Error('fixture-secret')},'network']])
    assert.equal((await result(callback(),send)).error,code)
  let reads=0
  const data=await result(callback(),async url=>{if(url.endsWith('/api/token'))return token();reads++;return Response.json({page_count:100,routines:[{}]})})
  assert.equal(reads,5)
  assert.equal(data.more,true)
})
test('walkthrough requests retain partial responses without forwarding cookies',async()=>{
  const mock={ASSETS:{fetch:(url,options)=>{
    assert.equal(url,root+'/relay.mp4')
    assert.deepEqual(options.headers,{Range:'bytes=0-2'})
    return new Response('abc',{status:206,headers:{'content-range':'bytes 0-2/123','content-type':'video/mp4'}})
  }}}
  const res=await worker.fetch(request('/relay.mp4',{headers:{Range:'bytes=0-2',cookie:'private'}}),mock)
  assert.equal(res.status,206)
  assert.equal(res.headers.get('content-range'),'bytes 0-2/123')
  assert.equal(await res.text(),'abc')
})
test('video seeks also work when the static host only serves full clips',async()=>{
  for(const [range,status,body] of [['0-1',206,'ab'],['2-',206,'cde'],['-2',206,'de'],['7-9',416,'']]){
    const res=await route(request('/relay.mp4',{headers:{Range:'bytes='+range}}),{},()=>new Response('abcde'))
    assert.equal(res.status,status)
    assert.equal(await res.text(),body)
  }
})
test('Worker serves protected pages, demo and assets without any credential',async()=>{
  const mock={ASSETS:{fetch:url=>asset(new URL(url).pathname)}}
  for (const path of ['/','/privacy','/privacy.html','/app.js','/demo.html','/demo.css','/fonts/Manrope-600.ttf','/api/status']) {
    const r=await worker.fetch(request(path),mock)
    assert.equal(r.status,200,path)
    assert.equal(r.headers.get('referrer-policy'),'strict-origin')
    if(path==='/api/status')assert.equal((await r.json()).ready,false)
  }
  for (const path of ['/worker.mjs','/.env','/functions/gateway.mjs','/test/oauth.test.mjs'])
    assert.equal((await worker.fetch(request(path),mock)).status,404)
})
