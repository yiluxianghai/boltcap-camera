const version='boltcap-v3'
const assets=['./','./style.css','./app.js','./batch.js','./voice.js','./quality.js','./files.js','./storage.js','./app.webmanifest','./icon.png','./large.png']
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version)
  await Promise.all(assets.map(async path=>{
    const response=await fetch(path,{cache:'reload'})
    if (!response.ok || new URL(response.url).origin!==location.origin) throw Error('无法缓存 '+path)
    if (path==='./' && !(await response.clone().text()).includes('id="finder"')) throw Error('无法缓存首页')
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
  if (url.origin!==location.origin || event.request.method!=='GET' || url.search) return
  if (!assets.some(path=>new URL(path,self.registration.scope).href===url.href)) return
  event.respondWith(caches.open(version).then(async cache=>(await cache.match(event.request)) || fetch(event.request)))
})
