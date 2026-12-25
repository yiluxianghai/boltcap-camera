const release='?v=2.6.13'
const version='boltcap-web-2.6.13'
const assets=['./','./style.css','./app.js','./lens.js','./batch.js','./voice.js','./choices.js','./history.js','./speech.js','./asr.js','./long.js','./quality.js','./files.js','./storage.js','./app.webmanifest','./icon.png','./large.png']
const speechCache='zipformer-zh-14m-ort-1.22.0'
const modelPaths=new Set(['ort.wasm.min.mjs','ort-wasm-simd-threaded.mjs','ort-wasm-simd-threaded.wasm','encoder.onnx','decoder.onnx','waterproof-v2.onnx','hotwords.txt','tokens.txt'].map(name=>new URL('./asr/'+name,self.registration.scope).href))
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version)
  await Promise.all(assets.map(async path=>{
    const response=await fetch(path+release,{cache:'reload'})
    if (!response.ok || new URL(response.url).origin!==location.origin) throw Error('无法缓存 '+path)
    if (path==='./' && !(await response.clone().text()).includes('v2.6.13')) throw Error('无法缓存首页')
    const type=response.headers.get('Content-Type')
    if (path!=='./' && type?.includes('text/html')) throw Error('未载入 '+path)
    if (!response.redirected) return cache.put(path,response)
    const headers=new Headers(response.headers)
    headers.delete('Content-Encoding')
    headers.delete('Content-Length')
    await cache.put(path,new Response(await response.blob(),{headers}))
  }))
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for (const name of await caches.keys()) {
    if (name.startsWith('boltcap-') && name!==version) await caches.delete(name)
  }
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url)
  if (url.origin!==location.origin || event.request.method!=='GET' || (url.search && url.search!==release)) return
  url.search=''
  if(url.href===new URL('./index.html',self.registration.scope).href) url.pathname=url.pathname.slice(0,-10)
  if (modelPaths.has(url.href)) {
    event.respondWith((async()=>{
      const cache=await caches.open(speechCache)
      const cached=await cache.match(event.request)
      if(cached) return cached
      const response=await fetch(event.request)
      if(response.ok && !response.headers.get('Content-Type')?.includes('text/html')) {
        await cache.put(event.request,response.clone()).catch(()=>{})
      }
      return response
    })())
    return
  }
  if (!assets.some(path=>new URL(path,self.registration.scope).href===url.href)) return
  event.respondWith(caches.open(version).then(async cache=>(await cache.match(url.href)) || fetch(event.request)))
})
