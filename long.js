const resources=[
 [
  "cmvn.json",
  11086,
  "sha256-Ipzw3LAZ578KWkZ2AmgHs59ZGTMpNYDR64zykyJNdKg="
 ],
 [
  "tokens.txt",
  75756,
  "sha256-Wauohzou0eEiwl/uQh4l8oO2MpDvvehcHwGoU9g8tuY="
 ],
 [
  "zh-0.bin",
  41943040,
  "sha256-6WAsDDX+I3oByksi7T6vY2/iEFB4TBF5jERpkcA+dEI="
 ],
 [
  "zh-1.bin",
  41943040,
  "sha256-uqXoq0uIRmFZcBbU9OeT6XFidbz4UNoBPJm91ZxQ2jE="
 ],
 [
  "zh-2.bin",
  41943040,
  "sha256-pPK8DTDmUGpLXdw3XDALai2fKxlSchUGNP88I+MZ9XU="
 ],
 [
  "zh-3.bin",
  41943040,
  "sha256-twu4XIs6PCgnFxW/MtGzgIOLzfuq0aqCQ9cBgj9oWkY="
 ],
 [
  "zh-4.bin",
  41943040,
  "sha256-qFGMhIrbxQs1PMryGqrn30XJ4gD+MQpVCmiBlucUghs="
 ],
 [
  "zh-5.bin",
  33656018,
  "sha256-cY/EeXuEA92wW2JizSpyA3pB1IK18vH61voBRYl/p4k="
 ]
]
const cacheName='bc-paraformer-zh-int8-20230914'
const asset=file=>new URL('./asr/long/'+file,import.meta.url).href
export async function downloaded() {
  if (!globalThis.caches || !await caches.has(cacheName)) return false
  const urls=(await (await caches.open(cacheName)).keys()).map(req=>req.url)
  return resources.every(([file])=>urls.includes(asset(file)))
}
const source='https://huggingface.co/csukuangfj/sherpa-onnx-paraformer-zh-2023-09-14/resolve/def027084691107096b5ebba69785756d63de6c5/model.int8.onnx'
export async function download(signal,progress,file) {
  const cache=await caches.open(cacheName)
  const total=243371218
  if(file && file.size!==total) throw Error('模型不匹配')
  const options={signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'}
  for(const [name,,integrity] of resources.filter(([s])=>!s.endsWith('.bin'))) {
    const res=await fetch(asset(name),{...options,integrity})
    if(!res.ok) throw Error('无法下载模型')
    await cache.put(asset(name),res)
  }
  const res=file?new Response(file):await fetch(source,options)
  if(!res.ok || !res.body) throw Error('无法读取长句模型')
  const reader=res.body.getReader()
  let bytes=0, rest=new Uint8Array(), percent=-1
  try {
    for (const [name,length,integrity] of resources.filter(([s])=>s.endsWith('.bin'))) {
      const block=new Uint8Array(length)
      let offset=0
      while(offset<length) {
        if(signal.aborted) throw new DOMException('取消','AbortError')
        if(!rest.length) {
          const {done,value}=await reader.read()
          if(done) throw Error('模型不完整')
          rest=value
        }
        const size=Math.min(length-offset,rest.length)
        block.set(rest.subarray(0,size),offset)
        offset+=size
        rest=rest.subarray(size)
        const n=Math.floor(100*(bytes+offset)/total)
        if(n!==percent) progress(percent=n)
      }
      const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',block))
      if('sha256-'+btoa(String.fromCharCode(...hash))!==integrity) throw Error('模型校验失败')
      await cache.put(asset(name),new Response(block))
      bytes+=length
    }
  } finally { await reader.cancel().catch(()=>{}) }
}
export const removeLong=()=>caches.delete(cacheName)
async function loadModel(ort) {
  const cache=await caches.open(cacheName)
  const read=async name=>{
    const res=await cache.match(asset(name))
    if(!res) throw Error('长句模型缺失')
    return res
  }
  const shards=resources.filter(([name])=>name.endsWith('.bin'))
  const bytes=new Uint8Array(shards.reduce((n,[,size])=>n+size,0))
  let offset=0
  for(const [name,size] of shards) {
    const data=await (await read(name)).arrayBuffer()
    if(data.byteLength!==size) throw Error('模型长度不符')
    bytes.set(new Uint8Array(data),offset)
    offset+=size
  }
  const [mean,scale]=await (await read('cmvn.json')).json()
  const tokens=(await (await read('tokens.txt')).text()).trim().split('\n').map(s=>s.split(' ')[0])
  const model=await ort.InferenceSession.create(bytes,{graphOptimizationLevel:'basic',enableCpuMemArena:false})
  return {model,tokens,mean,scale}
}
function boundary(samples) {
  if(samples.length<=320000) return samples.length
  let best=Infinity, pos=240000
  for(let i=192000;i<=288000;i+=320) {
    let sum=0,power=0
    for(let j=i-800;j<i+800;j++){sum+=samples[j];power+=samples[j]**2}
    const score=power-sum*sum/1600
    if(score<best){best=score;pos=i}
  }
  return pos
}
export async function longText(samples,features,ort) {
  const {model,tokens,mean,scale}=await loadModel(ort)
  let text=''
  try {
    while(samples.length) {
      const size=boundary(samples)
      const bank=features(samples.subarray(0,size),true)
      samples=samples.subarray(size)
      const n=bank.length/80, frames=Math.ceil(n/6)
      const data=new Float32Array(frames*560)
      for(let i=0;i<frames;i++) for(let j=0;j<560;j++) {
        const t=Math.max(0,Math.min(n-1,i*6+Math.floor(j/80)-3))
        data[i*560+j]=(bank[t*80+j%80]+mean[j])*scale[j]
      }
      const {logits,token_num}=await model.run({
        speech:new ort.Tensor('float32',data,[1,frames,560]),
        speech_lengths:new ort.Tensor('int32',Int32Array.of(frames),[1])
      })
      const scores=logits.data, count=logits.dims[2]
      let part=''
      for(let t=0;t<token_num.data[0];t++){
        const start=t*count
        let top=0
        for(let k=1;k<count;k++) if(scores[start+k]>scores[start+top]) top=k
        if(top>2 && tokens[top]!=='<unk>') part+=tokens[top]
      }
      if(!part) return ''
      text+=part
    }
    return text.replaceAll('@@','').replaceAll('▁',' ').trim()
  } finally {await model.release()}
}
