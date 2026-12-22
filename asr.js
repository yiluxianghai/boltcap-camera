// Streaming Zipformer 14M INT8, ONNX Runtime Web 1.22.0. See asr/ for licenses.
import * as ort from './asr/ort.wasm.min.mjs'
ort.env.wasm.numThreads=1
ort.env.wasm.wasmPaths=new URL('./asr/',self.location.href).href

// Kaldi-compatible 25 ms windows at 16 kHz with 10 ms stride.
function features(audio) {
  const N=512
  const table=fn=>Float64Array.from({length:N},(_,i)=>fn(i))
  const window=table(i=>(0.5-0.5*Math.cos(2*Math.PI*i/399))**0.85)
  const cos=table(i=>Math.cos(2*Math.PI*i/N))
  const sin=table(i=>-Math.sin(2*Math.PI*i/N))
  const reversed=table(i=>parseInt(i.toString(2).padStart(9,'0').split('').reverse().join(''),2))
  const mel=f=>Math.log1p(f/700)
  const filters=Array.from({length:80},()=>[])
  for(let k=1;k<N/2;k++) {
    const position=(mel(16000*k/N)-mel(20))*81/(mel(7600)-mel(20))-1
    for(let j=Math.floor(position);j<=Math.ceil(position);j++) {
      if(filters[j]) filters[j].push([k,1-Math.abs(position-j)])
    }
  }
  const x=new Float64Array(400),re=new Float64Array(N),im=new Float64Array(N)
  const frames=Math.ceil((audio.length+16000)/160/32)*32+7
  const result=new Float32Array(80*frames)
  for(let frame=0;frame<frames;frame++) {
    const start=frame*160-120
    let mean=0
    for(let i=0;i<400;i++) {
      const n=start+i
      x[i]=audio[n<0?-n-1:n]||0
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
  const [decoder,joiner,tokens]=await Promise.all(['decoder.onnx','joiner.onnx','tokens.txt'].map(load))
  postMessage({status:'正在本机识别中文…'})
  const data=features(samples),cache={}
  for(const metadata of encoder.inputMetadata.slice(1)) {
    const shape=metadata.shape.map(n=>n==='N'?1:n)
    const ArrayType=metadata.type==='int64'?BigInt64Array:Float32Array
    cache[metadata.name]=new ort.Tensor(metadata.type,new ArrayType(shape.reduce((a,b)=>a*b)),shape)
  }
  const ids=[-1,0]
  async function predict(){
    const y=new ort.Tensor('int64',BigInt64Array.from(ids.slice(-2),BigInt),[1,2])
    return (await decoder.run({y})).decoder_out
  }
  let prediction=await predict()
  for(let offset=0;offset+39*80<=data.length;offset+=32*80) {
    const x=new ort.Tensor('float32',data.subarray(offset,offset+39*80),[1,39,80])
    const output=await encoder.run({x,...cache})
    for(const name of Object.keys(cache)) cache[name]=output['new_'+name]
    const chunk=output.encoder_out.data
    for(let i=0;i<chunk.length;i+=320) {
      const frame=new ort.Tensor('float32',chunk.subarray(i,i+320),[1,320])
      const {logit}=await joiner.run({encoder_out:frame,decoder_out:prediction})
      const scores=logit.data
      let best=0
      for(let j=1;j<scores.length;j++) if(scores[j]>scores[best]) best=j
      if(best>2) { ids.push(best); prediction=await predict() }
    }
  }
  return ids.slice(2).map(id=>tokens[id]).join('').replaceAll('▁',' ').trim()
}
self.onmessage=async({data})=>{
  try {postMessage({text:await recognize(data)})}
  catch(e) {
    console.error('离线识别',e.message)
    postMessage({error:'无法运行离线中文，请联网重试或选择系统听写。'})
  }
}
