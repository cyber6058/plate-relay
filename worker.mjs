import {route} from './functions/gateway.mjs'
export default {
  async fetch(request,env) {
    const origin=new URL(request.url).origin
    const asset=path=>{
      const target=new URL(origin)
      target.pathname=path
      return env.ASSETS.fetch(target.href)
    }
    return route(request,env,asset)
  }
}
