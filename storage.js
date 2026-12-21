let db

export function write(stores,change) {
  return new Promise((resolve,reject)=>{
    const tx = db.transaction(stores,'readwrite')
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error || Error('保存失败，请检查手机剩余空间'))
    try { change(name=>tx.objectStore(name)) }
    catch (error) { tx.abort(); reject(error) }
  })
}

export function read(store,key) {
  return new Promise((resolve,reject)=>{
    const table = db.transaction(store).objectStore(store)
    const req = key===undefined ? table.getAll() : table.get(key)
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}

export async function init() {
  db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('boltcap',1)
    req.onupgradeneeded=()=>{
      for (const store of ['photos','rows','thumbs','settings']) req.result.createObjectStore(store)
    }
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
  if (!await read('settings','signer')) {
    const key=await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
    const kid='web'+crypto.getRandomValues(new Uint32Array(1))[0].toString(16)
    await write(['settings'],table=>{
      const settings=table('settings')
      const req=settings.get('signer')
      req.onsuccess=()=>{ if (!req.result) settings.put({key,kid},'signer') }
    })
  }
  return read('settings','signer')
}

export async function reserve(count) {
  let first
  await write(['settings'],table=>{
    const settings=table('settings')
    const req=settings.get('sequence')
    req.onsuccess=()=>{
      first=(req.result || 0)+1
      settings.put(first+count-1,'sequence')
    }
  })
  return first
}
