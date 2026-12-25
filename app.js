import {measure,problems,summary,jpeg} from './quality.js?v=2.6.13'
import {lens} from './lens.js?v=2.6.13'
import {defaultLabel,batchTitle,batchDetail,keys} from './batch.js?v=2.6.13'
import {recordUse} from './history.js?v=2.6.13'
import {openBatch,readBatch} from './voice.js?v=2.6.13'
import {shotName,stamp,pack} from './files.js?v=2.6.13'
import {init,read,write,reserve} from './storage.js?v=2.6.13'

const $=id=>document.getElementById(id)
const video=document.querySelector('video')
let state={point:1,shot:'wide',label:'合格'}, rows=[], signer
let stream, timer, toastTimer, current, download
let requesting=false, fallback=false
const optics=lens(video,$('zoom'),()=>{render();meter()})
const urls=[]
const selected=()=>rows.filter(r=>r.selected)
const mb=n=>(n/1048576).toFixed(1)+' MB'
const sequence=n=>String(n).padStart(3,'0')
const preferences=next=>write(['settings'],t=>t('settings').put(next,'state'))

function toast(text) {
  const box=$('toast')
  const active=[...document.querySelectorAll('dialog[open]')].pop()
  ;(active||document.body).append(box)
  box.textContent=text
  box.hidden=false
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>box.hidden=true,3200)
}

let running=false
async function work(job,text='处理中…') {
  if (running) return
  running=true
  const modal=[...document.querySelectorAll('dialog[open]')].pop()
  const busy=$('busy')
  ;(modal||document.body).append(busy)
  busy.textContent=text
  busy.hidden=false
  if (modal) modal.inert=true
  document.querySelector('main').inert=true
  try { await job() }
  catch (e) { toast(e.name==='QuotaExceededError' ? '空间不足，请导出并整理暂存照片' : e.message) }
  finally {
    running=false
    busy.hidden=true
    if (modal) modal.inert=false
    document.querySelector('main').inert=false
  }
}

document.querySelectorAll('[data-dismiss]').forEach(button=>{
  button.onclick=()=>button.closest('dialog').close()
})
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('cancel',event=>{ if (running) event.preventDefault() })
}
function render() {
  $('project').textContent=batchReady() ? batchTitle(state.batch) : '请先填写本批信息'
  $('point').textContent='第 '+sequence(state.point)+' 处 · '+shotName(state.shot)+optics.label
  $('tag').textContent=state.label
  $('tag').classList.toggle('bad',state.label==='缺陷')
  $('total').textContent='暂存 '+rows.length
  for (const mode of ['wide','close']) $(mode).setAttribute('aria-pressed',mode===state.shot)
}
async function update(next) {
  await preferences(next)
  const changed=state.shot!==next.shot
  state=next
  if(changed) await optics.preset(state.shot)
  render()
}
for (const shot of ['wide','close']) $(shot).onclick=()=>work(()=>update({...state,shot}))
$('tag').onclick=()=>work(()=>update({...state,label:state.label==='合格'?'缺陷':'合格'}))

const batchReady=()=>keys.every(key=>state.batch?.[key]?.trim())
function edit() {
  openBatch(state.batch,state.history)
}
$('edit').onclick=edit
$('form').onsubmit=event=>{
  event.preventDefault()
  const batch=readBatch()
  if (!batch) return
  work(async()=>{
    const reset=keys.some(k=>batch[k]!==state.batch?.[k]) ? {point:1,shot:'wide',label:defaultLabel(batch.description)} : {}
    await update({...state,...reset,batch,history:recordUse(state.history,batch)})
    $('batch').close()
  })
}

function stop() {
  clearInterval(timer)
  stream?.getTracks().forEach(t=>t.stop())
  stream=null
  optics.detach()
  render()
  video.srcObject=null
  video.hidden=$('live').hidden=true
  $('idle').hidden=false
  $('frame').style.width=''
  $('frame').style.color=''
  $('hint').textContent='将洞口对准取景框中心'
  $('values').textContent=''
  $('torch').textContent='补光'
}

function meter() {
  if (!stream || !video.videoWidth || document.querySelector('dialog[open]') || running) return
  const box=$('finder')
  const scale=Math.min(box.clientWidth/video.videoWidth,box.clientHeight/video.videoHeight)
  $('frame').style.width=scale*Math.min(video.videoWidth,video.videoHeight)*.55+'px'
  const q=measure(video,true,optics.scale)
  const issue=problems(q,true)[0]
  $('hint').textContent=issue||'画面达标，可以拍摄'
  $('values').textContent=summary(q)
  $('frame').style.color=issue?'var(--accent)':'#82efb7'
}

async function start() {
  if (requesting || stream) return
  requesting=true
  $('start').disabled=true
  try {
    const camera=await navigator.mediaDevices.getUserMedia({audio:false,video:{
      facingMode:{ideal:'environment'}, width:{ideal:3840},height:{ideal:2880},aspectRatio:{ideal:4/3}
    }})
    if(document.hidden) { camera.getTracks().forEach(t=>t.stop()); return }
    stream=camera
    video.srcObject=stream
    video.hidden=false
    await video.play()
    if(stream!==camera) return
    const track=stream.getVideoTracks()[0]
    track.onended=stop
    const caps=track.getCapabilities?.()||{}
    $('idle').hidden=true
    $('live').hidden=false
    $('torch').hidden=!caps.torch
    fallback=false
    await optics.attach(track,state.shot)
    if(stream!==camera) return
    timer=setInterval(meter,500)
    meter()
  } catch {
    stop()
    fallback=true
    $('instruction').textContent='实时取景不可用，请按下方快门使用系统相机'
  } finally {
    requesting=false
    $('start').disabled=false
  }
}
$('start').onclick=start
$('stop').onclick=()=>{ stop(); fallback=true; $('instruction').textContent='按快门使用系统相机，倍率由系统控制' }
window.addEventListener('pagehide',stop)
document.addEventListener('visibilitychange',()=>{ if (document.hidden) stop() })
async function adjust(setting) {
  try { await stream.getVideoTracks()[0].applyConstraints({advanced:[setting]}); return true }
  catch { toast('此设备不支持该操作，可切换至系统相机'); return false }
}
$('torch').onclick=async()=>{
  const torch=$('torch').textContent==='补光'
  if (await adjust({torch})) $('torch').textContent=torch?'关补光':'补光'
}


function now() {
  const d=new Date()
  return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19).replace('T',' ')
}
async function save(photo,thumb,metrics,time) {
  const {batch,shot,label,point}=state
  const seq=await reserve(1)
  const tag=[batch.source,batch.part,batch.structure].filter(Boolean).join('_').replace(/[^\p{L}\p{N}_.-]/gu,'_').slice(0,48)
  const file=[tag,sequence(point),shot,String(seq).padStart(6,'0')].join('_')+'.jpg'
  const info={...batch,id:seq,seq,file,point,shot,label,metrics,taken_at:time,device:'Web '+navigator.platform,
    note:'',defect:'',selected:true,superseded:[]}
  const {image,row}=await stamp(photo,info,signer)
  const next={...state,point:shot==='wide'?point:point+1,shot:shot==='wide'?'close':'wide'}
  await write(['photos','rows','thumbs','settings'],t=>{
    t('photos').add(image,row.id)
    t('rows').add(row,row.id)
    t('thumbs').add(thumb,row.id)
    t('settings').put(next,'state')
  })
  state=next
  rows.unshift(row)
  await optics.preset(next.shot)
  render()
  toast('已暂存第 '+point+' 处'+shotName(shot)+' · '+row.uid.slice(-4))
}

async function processPhoto(input) {
  const time=now()
  const source=new Image()
  const url=URL.createObjectURL(input)
  try {
    source.src=url
    try { await source.decode() }
    catch { throw Error('无法读取，请使用系统相机拍摄或选择 JPEG 照片') }
    const w=source.naturalWidth, h=source.naturalHeight
    const metrics=measure(source)
    const scale=Math.min(1,360/Math.max(w,h))
    const thumb=await jpeg(source,Math.round(w*scale),Math.round(h*scale))
    const fullScale=Math.min(1,Math.sqrt(15000000/(w*h)))
    const photo=input.type==='image/jpeg' ? input : await jpeg(source,Math.round(w*fullScale),Math.round(h*fullScale))
    const issues=problems(metrics)
    if (!issues.length) return await save(photo,thumb,metrics,time)
    $('reason').textContent=issues.join('\n')+'\n'+summary(metrics)+'　欠曝 '+metrics.under.toFixed(1)+'%'
    $('sample').src=URL.createObjectURL(thumb)
    $('keep').onclick=()=>work(async()=>{
      await save(photo,thumb,metrics,time)
      $('review').close()
    })
    $('review').onclose=()=>{
      URL.revokeObjectURL($('sample').src)
      $('keep').onclick=null
    }
    $('review').showModal()
  } finally { URL.revokeObjectURL(url) }
}

$('shoot').onclick=()=>{
  if (!batchReady()) return edit()
  if (!stream) return fallback?$('camera').click():start()
  if (requesting || optics.busy || video.readyState<2 || !video.videoWidth) return toast('请等待相机就绪')
  work(async()=>processPhoto(await jpeg(video,Math.round(video.videoWidth/optics.scale),Math.round(video.videoHeight/optics.scale),optics.scale)),'正在检查照片…')
}
$('import').onclick=()=>batchReady()?$('album').click():edit()
for (const id of ['camera','album']) $(id).onchange=event=>{
  const file=event.target.files[0]
  event.target.value=''
  if (file) work(()=>processPhoto(file),'正在检查照片…')
}

function stats() {
  const list=selected()
  $('select').textContent=rows.length && list.length===rows.length?'取消全选':'全选'
  $('select').disabled=!rows.length
  $('count').textContent='已选 '+list.length+' / '+rows.length+' · '+mb(list.reduce((n,r)=>n+r.bytes,0))
  for (const id of ['remove','pack','relabel']) $(id).disabled=!list.length
}
function clearGallery() {
  $('gallery').replaceChildren()
  urls.splice(0).forEach(url=>URL.revokeObjectURL(url))
}
async function gallery() {
  clearGallery()
  stats()
  render()
  if (!rows.length) $('gallery').textContent='暂无照片'
  for (const row of rows) {
    const tile=document.createElement('div')
    tile.className='tile'
    const button=document.createElement('button')
    const image=new Image()
    const url=URL.createObjectURL(await read('thumbs',row.id))
    urls.push(url)
    image.src=url
    const meta=document.createElement('small')
    meta.textContent=batchTitle(row)
    button.append(image,sequence(row.point)+' '+shotName(row.shot)+' · '+row.label,meta)
    button.onclick=()=>work(()=>detail(row))
    const label=document.createElement('label')
    const box=document.createElement('input')
    box.type='checkbox'
    box.checked=row.selected
    box.setAttribute('aria-label','选择 '+row.file)
    box.onchange=()=>work(async()=>{
      try { await patch([row],{selected:box.checked}) }
      finally { box.checked=row.selected }
    })
    label.append(box)
    tile.append(button,label)
    $('gallery').append(tile)
  }
}
$('stage').onclose=clearGallery
$('open').onclick=()=>work(async()=>{
  stop()
  rows=(await read('rows')).reverse()
  await gallery()
  $('stage').showModal()
})
async function patch(list,changes) {
  await write(['rows'],t=>list.forEach(r=>t('rows').put({...r,...changes},r.id)))
  list.forEach(r=>Object.assign(r,changes))
  stats()
}
$('select').onclick=()=>work(async()=>{
  const all=selected().length!==rows.length
  await patch(rows,{selected:all})
  document.querySelectorAll('.tile input').forEach(box=>box.checked=all)
})
async function detail(row) {
  const blob=await read('photos',row.id)
  current=new File([blob],row.file,{type:'image/jpeg'})
  $('large').src=URL.createObjectURL(current)
  $('info').textContent=[batchDetail(row),row.taken_at+' · '+row.label,summary(row.metrics),row.uid].join('\n')
  $('note').value=row.note
  $('saveNote').onclick=()=>work(async()=>{
    await patch([row],{note:$('note').value.trim()})
    $('detail').close()
  })
  $('detail').showModal()
}
$('detail').onclose=()=>{ URL.revokeObjectURL($('large').src); current=null }
function choose(title,text,options) {
  $('question').textContent=title
  $('explain').textContent=text
  $('options').replaceChildren()
  for (const [name,job] of Object.entries({取消:null,...options})) {
    const button=document.createElement('button')
    button.textContent=name
    if (job) button.className='primary'
    button.onclick=()=>{
      $('choice').close()
      if (job) work(job)
    }
    $('options').append(button)
  }
  $('choice').showModal()
}
$('remove').onclick=()=>{
  const list=selected()
  choose('删除 '+list.length+' 张照片？','删除后无法恢复。',{删除:async()=>{
    const stores=['rows','photos','thumbs']
    await write(stores,t=>list.forEach(row=>stores.forEach(name=>t(name).delete(row.id))))
    rows=rows.filter(r=>!r.selected)
    await gallery()
  }})
}
async function relabel(label) {
  const list=selected().filter(r=>r.label!==label)
  if (!list.length) return
  let seq=await reserve(list.length)
  const results=[]
  for (const row of list) {
    const photo=await read('photos',row.id)
    results.push(await stamp(photo,{...row,label,seq:seq++,superseded:[...row.superseded,row.uid]},signer))
  }
  await write(['photos','rows'],t=>{
    for (const {image,row} of results) {
      t('photos').put(image,row.id)
      t('rows').put(row,row.id)
    }
  })
  rows=(await read('rows')).reverse()
  await gallery()
}
$('relabel').onclick=()=>choose('更改所选照片的标签','标签更改后会重新签码，旧码记录保留在清单内。',{
  合格:()=>relabel('合格'),缺陷:()=>relabel('缺陷')
})
function canShare(file) {
  return navigator.canShare?.({files:[file]})
}
async function share(file) {
  if (canShare(file)) {
    try { await navigator.share({files:[file]}) }
    catch (e) { if (e.name!=='AbortError') toast('分享失败，请尝试下载') }
  } else {
    const a=document.createElement('a')
    a.href=URL.createObjectURL(file)
    a.download=file.name
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  }
}
$('saveImage').onclick=()=>share(current)
$('pack').onclick=()=>work(async()=>{
  const list=selected()
  download=await pack(list,id=>read('photos',id))
  $('zipInfo').textContent=list.length+' 张照片 · '+mb(download.size)+'\n含 JPEG 原图、metadata.csv、manifest.jsonl 和说明。'
  $('download').href=URL.createObjectURL(download)
  $('download').download=download.name
  $('share').hidden=!canShare(download)
  $('ready').showModal()
},'正在校验照片并打包…')
$('share').onclick=()=>share(download)
$('ready').onclose=()=>{ URL.revokeObjectURL($('download').href); download=null }

async function offline() {
  const status=$('offline')
  try {
    await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'})
    const registration=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('等待离线缓存超时')),30000))])
    if (!registration.active) throw Error()
    status.textContent='离线可用 · 照片仅存本机'
  } catch (error) {
    console.warn('离线缓存不可用',error.message)
    status.textContent='需联网打开 · 照片仅存本机'
  }
}
offline()
work(async()=>{
  try {
    signer=await init()
    state=(await read('settings','state'))||state
    state.label=defaultLabel(state.batch?.description)
    if (state.batch?.source) {
      delete state.batch.project
      state.history ??= recordUse({},state.batch)
    }
    rows=(await read('rows')).reverse()
    render()
  } catch {
    $('project').textContent='存储不可用，请用 Safari 正常窗口打开'
    document.querySelectorAll('main button').forEach(b=>b.disabled=true)
  }
},'正在读取暂存区…')
