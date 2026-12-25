// Streaming Zipformer 14M INT8, ONNX Runtime Web 1.22.0. See asr/ for licenses.
import * as ort from './asr/ort.wasm.min.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./asr/',self.location.href).href

// Kaldi-compatible 25 ms windows at 16 kHz with 10 ms stride.
function features(audio,long=false) {
  const N=512
  const table=fn=>Float64Array.from({length:N},(_,i)=>fn(i))
  const window=table(i=>long?0.54-0.46*Math.cos(2*Math.PI*i/399):(0.5-0.5*Math.cos(2*Math.PI*i/399))**0.85)
  const cos=table(i=>Math.cos(2*Math.PI*i/N))
  const sin=table(i=>-Math.sin(2*Math.PI*i/N))
  const reversed=table(i=>parseInt(i.toString(2).padStart(9,'0').split('').reverse().join(''),2))
  const mel=f=>Math.log1p(f/700)
  const filters=Array.from({length:80},()=>[])
  for(let k=1;k<N/2;k++) {
    const position=(mel(16000*k/N)-mel(20))*81/(mel(long?8000:7600)-mel(20))-1
    for(let j=Math.floor(position);j<=Math.ceil(position);j++) {
      if(filters[j]) filters[j].push([k,1-Math.abs(position-j)])
    }
  }
  const x=new Float64Array(400),re=new Float64Array(N),im=new Float64Array(N)
  const frames=long?1+Math.floor((audio.length-400)/160):Math.ceil((audio.length+16000)/160/32)*32+7
  const result=new Float32Array(80*frames)
  for(let frame=0;frame<frames;frame++) {
    const start=frame*160-(long?0:120)
    let mean=0
    for(let i=0;i<400;i++) {
      const n=start+i
      x[i]=(audio[n<0?-n-1:n]||0)*(long?32768:1)
      mean+=x[i]/400
    }
    re.fill(0); im.fill(0)
    for(let i=0;i<400;i++) re[reversed[i]]=(x[i]-mean-0.97*(x[Math.max(0,i-1)]-mean))*window[i]
    for(let size=2;size<=N;size*=2) {
      const half=size/2
      for(let offset=0;offset<N;offset+=size) for(let i=0;i<half;i++) {
        const a=offset+i,b=a+half,k=i*N/size
        const r=re[b]*cos[k]-im[b]*sin[k],v=re[b]*sin[k]+im[b]*cos[k]
        re[b]=re[a]-r; im[b]=im[a]-v; re[a]+=r; im[a]+=v
      }
    }
    for(let k=0;k<N/2;k++) re[k]=re[k]**2+im[k]**2
    for(let j=0;j<80;j++) {
      let power=0
      for(const [k,w] of filters[j]) power+=re[k]*w
      result[frame*80+j]=Math.log(Math.max(1.1920929e-7,power))
    }
  }
  return result
}

async function load(name) {
  const response=await fetch('./asr/'+name)
  if(!response.ok) throw Error('model unavailable')
  return name==='tokens.txt' ? (await response.text()).trim().split('\n').map(line=>line.split(' ')[0])
    : ort.InferenceSession.create(new Uint8Array(await response.arrayBuffer()))
}
async function recognize(samples) {
  const encoder=await load('encoder.onnx')
  const [decoder,joiner,tokens]=await Promise.all(['decoder.onnx','waterproof-v2.onnx','tokens.txt'].map(load))
  postMessage({status:'正在本机识别中文…'})
  const data=features(samples),cache={}
  for(const metadata of encoder.inputMetadata.slice(1)) {
    const shape=metadata.shape.map(n=>n==='N'?1:n)
    const ArrayType=metadata.type==='int64'?BigInt64Array:Float32Array
    cache[metadata.name]=new ort.Tensor(metadata.type,new ArrayType(shape.reduce((a,b)=>a*b)),shape)
  }
  const words=await (await fetch('./asr/hotwords.txt')).text()
  const expand=beamDecoder(tokens,words)
  let paths=[{text:'',ids:[-1,0],prefix:'',score:0}]
  for(let offset=0;offset+39*80<=data.length;offset+=32*80) {
    const x=new ort.Tensor('float32',data.subarray(offset,offset+39*80),[1,39,80])
    const output=await encoder.run({x,...cache})
    for(const name of Object.keys(cache)) cache[name]=output['new_'+name]
    const chunk=output.encoder_out.data
    for(let i=0;i<chunk.length;i+=320) {
      const size=paths.length
      const y=new ort.Tensor('int64',BigInt64Array.from(paths.flatMap(p=>p.ids),BigInt),[size,2])
      const {decoder_out}=await decoder.run({y})
      const frames=new Float32Array(size*320)
      for(let j=0;j<size;j++) frames.set(chunk.subarray(i,i+320),j*320)
      const encoder_out=new ort.Tensor('float32',frames,[size,320])
      const {logit}=await joiner.run({encoder_out,decoder_out})
      paths=expand(paths,logit.data)
    }
  }
  paths.sort((a,b)=>(b.score-1.1*b.prefix.length)-(a.score-1.1*a.prefix.length))
  return paths[0].text.replaceAll('▁',' ').trim()
}
// Keep several competing transcripts. Reward a partial hotword only while
// it remains a prefix, so abandoned words don't bias later characters.
function beamDecoder(tokens,words) {
  const prefixes=new Map(), complete=new Set()
  const known=new Set(tokens)
  for (const word of words.trim().split(/\s+/u)) {
    if (![...word].every(ch=>known.has(ch))) continue
    complete.add(word)
    for(let i=0;i<word.length;i++){
      const prefix=word.slice(0,i)
      if(!prefixes.has(prefix)) prefixes.set(prefix,new Set())
      prefixes.get(prefix).add(tokens.indexOf(word[i]))
    }
  }
  function advance(prefix,token) {
    let next=prefix+token
    while(next && !complete.has(next) && !prefixes.has(next)) next=next.slice(1)
    const delta=1.1*(next.length-prefix.length)
    return [complete.has(next)?'':next,delta]
  }
  return (paths,logits)=>{
    const merged=new Map(),width=logits.length/paths.length
    for (let i=0;i<paths.length;i++) {
      const path=paths[i], start=i*width
      const best=[]
      let max=-Infinity
      for (let k=0;k<width;k++) {
        const x=logits[start+k]
        if (x>max) max=x
        if(best.length===6 && x<=logits[start+best[5]]) continue
        let pos=best.length
        while(pos>0 && x>logits[start+best[pos-1]]) pos--
        best.splice(pos,0,k)
        if(best.length>6) best.pop()
      }
      let total=0
      for (let k=0;k<width;k++) total+=Math.exp(logits[start+k]-max)
      const base=path.score-max-Math.log(total)
      const options=new Set([0,...best,...(prefixes.get(path.prefix)||[])])
      for (const k of options) {
        if(k>=width || logits[start+k]<max-14) continue
        const token=k>2?tokens[k]:''
        const [prefix,delta]=token?advance(path.prefix,token):[path.prefix,0]
        const text=path.text+token
        let score=base+logits[start+k]+delta
        const prev=merged.get(text)
        if(prev) score=Math.max(score,prev.score)+Math.log1p(Math.exp(-Math.abs(score-prev.score)))
        merged.set(text,{text,prefix,score,ids:token?[path.ids[1],k]:path.ids})
      }
    }
    return [...merged.values()].sort((a,b)=>b.score-a.score).slice(0,6)
  }
}
import {longText,downloaded} from './long.js?v=2.6.13'
self.onmessage=async({data})=>{
  try {
    const samples=data.samples||data
    let voiced=0
    for(let i=0;i+320<=samples.length && voiced<4;i+=320) {
      let sum=0,power=0
      for(let j=i;j<i+320;j++){sum+=samples[j];power+=samples[j]**2}
      if((power-sum*sum/320)/320>=1/1048576) voiced++
    }
    if(voiced<4) return postMessage({error:'没有听清，请重新口述'})
    let main='',light=''
    if(samples.length>=96000 && data.enhance && await downloaded().catch(()=>false)) {
      postMessage({status:'正在本机识别长句…'})
      try { main=await longText(samples,features,ort) }
      catch(e) {console.warn('长句识别不可用',e.message)}
    }
    try { light=await recognize(samples) }
    catch(e){ if(!main) throw e }
    postMessage({text:main||light,alternate:main && light!==main?light:''})
  } catch(e) {
    console.error('离线识别',e.message)
    postMessage({error:'无法运行离线中文，请联网重试或选择系统听写。'})
  }
}
