import {combo} from './choices.js?v=2.6.13'
import {openSettings,profile,record} from './speech.js?v=2.6.13'
import {keys, labels, parseSpeech, oneField, reviewOptions} from './batch.js?v=2.6.13'

const $=id=>document.getElementById(id)
const form=$('form')
const spoken=$('spoken')
const inputs=form.elements
const microphones=[...form.querySelectorAll('[data-voice]')]
const Speech=window.SpeechRecognition || window.webkitSpeechRecognition
let source=''
let active=null

function status(message='') {
  $('voiceState').textContent=message
  $('voiceState').hidden=!message
}

function showText(show) {
  spoken.hidden=!show
  $('showText').textContent=show ? '收起原文' : '查看原文'
  $('compare').hidden=!alternate
  if (show) grow(spoken)
  $('showText').setAttribute('aria-expanded',show)
}

function setSource(value) {
  source=value
  for (const option of document.querySelectorAll('[data-source]')) {
    option.setAttribute('aria-pressed',option.dataset.source===value)
  }
}

const populate=[combo(inputs.part),combo(inputs.structure)]
const pinned=new Set()
let undo, feedback, alternate=''
const get=key=>key==='source'?source:inputs[key].value
function grow(field) {
  if(field.hidden || !$('batch').open) return
  const top=$('batch').scrollTop
  field.style.height='auto'
  field.style.height=(field.scrollHeight+2)+'px'
  $('batch').scrollTop=top
}
function resize() { grow(spoken); grow(inputs.description) }
window.addEventListener('resize',resize)
window.visualViewport?.addEventListener('resize',resize)
function revised(key) {
  if (key) pinned.add(key)
  undo=null
  $('clearDraft').textContent='清空内容'
  clearTimeout(feedback)
  $('insert').textContent='自动录入'
  status()
}
function review() {
  const field=inputs.description, box=$('resolve')
  const hit=reviewOptions(field.value)
  box.hidden=!hit
  box.replaceChildren()
  if (!hit) return
  const title=document.createElement('span')
  title.textContent='核对「'+hit.text+'」'
  box.append(title)
  for(const value of hit.choices) {
    const button=document.createElement('button')
    button.type='button'
    button.textContent=value
    button.onclick=()=>{
      field.setRangeText(value,hit.start,hit.start+hit.text.length,'end')
      field.dispatchEvent(new Event('input',{bubbles:true}))
    }
    box.append(button)
  }
}
function set(key,value) {
  if (key==='source') return setSource(value)
  const field=inputs[key]
  field.value=value
  field.dispatchEvent(new Event('change'))
  if (key==='description') { grow(field); review() }
}
for (const option of document.querySelectorAll('[data-source]')) {
  option.onclick=()=>{ revised('source'); setSource(option.dataset.source) }
}
$('fields').addEventListener('input',event=>{
  revised(event.target.name)
  if (event.target===inputs.description) { grow(event.target); review() }
})
spoken.oninput=()=>{ revised(); grow(spoken) }
function updateVoice(){
  $('dictate').querySelector('span').textContent=profile().name+' · 开始口述'
}
$('settings').onclick=()=>openSettings(updateVoice)
$('showText').onclick=()=>showText(spoken.hidden)
$('compare').onclick=()=>{
  revised()
  const text=spoken.value
  spoken.value=alternate
  alternate=text
  showText(true)
}
$('clearDraft').onclick=()=>{
  document.activeElement.blur()
  const old=undo
  revised()
  if (!old) {
    undo={text:spoken.value,alternate,show:!spoken.hidden,pinned:[...pinned],values:keys.map(get)}
    $('clearDraft').textContent='撤销清空'
  }
  pinned.clear()
  old?.pinned.forEach(key=>pinned.add(key))
  keys.forEach((key,i)=>set(key,old?.values[i]||''))
  spoken.value=old?.text||''
  alternate=old?.alternate||''
  showText(!!old?.show)
}

function fill(text,manual=false,cloud={}) {
  if (!text.trim()) {
    showText(true)
    spoken.focus()
    return status('请先输入或粘贴原文')
  }
  if(text.length>5000) return status('请分段录入，每段不超过 5000 字')
  const values=parseSpeech(text)
  let found=false, changed=false
  for (const key of keys) {
    const usable=s=>typeof s==='string' && s.trim() && (key==='source'?['项目','网络'].includes(s):s.trim().length<=inputs[key].maxLength)
    const value=usable(values[key])?values[key]:cloud[key]
    if (!usable(value)) continue
    found=true
    const old=get(key).trim()
    if (value.trim()===old || (!manual && old && pinned.has(key))) continue
    set(key,value.trim())
    changed=true
  }
  if (!found) return status('未识别到可填写的内容，请补充字段名')
  if (manual) {
    $('insert').textContent=changed?'已录入':'已核对'
    feedback=setTimeout(()=>$('insert').textContent='自动录入',1500)
  }
}
$('insert').onclick=()=>{
  if(active) return
  document.activeElement.blur()
  revised()
  fill(spoken.value,true)
}

function showRecording(button,recording) {
  button.setAttribute('aria-pressed',recording)
  const svg=button.querySelector('svg')
  svg.innerHTML=recording ? '<rect x="5" y="5" width="14" height="14" rx="2"/>' : '<use href="#mic"/>'
  button.setAttribute('aria-label',recording ? '结束口述' : button.dataset.voice==='all' ? '整段口述，自动填写' : '口述'+labels[button.dataset.voice])
  if (button.id==='dictate') button.querySelector('span').textContent=recording ? '结束口述' : '整段口述，自动填写'
  if (!recording) updateVoice()
  $('dictate').setAttribute('aria-label',recording?'结束口述':'整段口述，自动填写')
  $('settings').disabled=recording
  $('saveBatch').disabled=recording
  for (const other of microphones) other.disabled=recording && other!==button && other.id!=='dictate'
  if(recording && button.id!=='dictate') $('dictate').querySelector('span').textContent=profile().url?'结束并发送':'结束口述'
  for(const field of $('fields').querySelectorAll('input,textarea')) field.readOnly=recording
  for(const el of $('fields').querySelectorAll('[data-source],.quickChoices,.expand,.choices,#resolve')) el.inert=recording
  $('tools').inert=recording
  spoken.readOnly=recording
  $('cancelVoice').hidden=!recording
  if(!recording) status()
}

function keyboard(key,reason) {
  const grouped=key==='all' || key==='source'
  if (grouped) {
    showText(true)
    spoken.focus()
    spoken.select()
  } else {
    inputs[key].focus()
    inputs[key].select()
  }
  status(reason+'，请点键盘上的麦克风听写。')
}

function finish(session,reason='') {
  if (active!==session) return
  active=null
  clearTimeout(session.timeout)
  showRecording(session.button,false)
  const {key,text}=session
  if (!$('batch').open) return
  if (!text) return keyboard(key,reason || '未识别到语音')
  if (key==='all') {
    spoken.value=text
    revised()
    alternate=session.alternate||''
    showText(true)
    fill(text,false,session.values)
    if(session.notice) status(session.notice)
    $('batch').scrollTop=0
  } else {
    const value=oneField(text,key)
    if (value) {
      if(key!=='source' && value.length>inputs[key].maxLength) return status('内容过长，请分段口述')
      revised(key)
      set(key,value)
    }
    else status(key==='source' ? '请说“项目”或“网络”。' : '未识别到内容，请重试。')
  }
}

function stop(session) {
  if (active!==session) return
  clearTimeout(session.timeout)
  session.timeout=setTimeout(()=>finish(session),1800)
  try { session.recognizer.stop() } catch { finish(session) }
}

function dictate(button) {
  if (active?.audio) return active.audio.finish()
  if (active) return stop(active)
  const key=button.dataset.voice
  if (profile().id==='system' && !Speech) return keyboard(key,'当前浏览器不支持直接识别')
  const session={button,key,text:''}
  active=session
  showRecording(button,true)
  document.activeElement.blur()
  status('正在启动麦克风…')
  try {
    if (profile().id!=='system') {
      session.audio=record(profile(), {
        status,button,
        done(result) {
          Object.assign(session,result)
          finish(session)
        },
        fail(reason) {
          if (active!==session) return
          cancel()
          status(reason)
        }
      })
      return
    }
    const recognizer=new Speech()
    session.recognizer=recognizer
    recognizer.lang='zh-CN'
    recognizer.interimResults=false
    recognizer.continuous=key==='all'
    recognizer.onstart=()=>{
      if (active!==session) return
      status(key==='all' ? '正在听…' : '正在听，请说'+labels[key]+'…')
    }
    recognizer.onresult=event=>{
      if (active!==session) return
      session.text=Array.from(event.results,r=>r[0].transcript).join('').trim()
      status('正在听…')
      clearTimeout(session.timeout)
      session.timeout=setTimeout(()=>stop(session),key==='all'?3200:1700)
    }
    recognizer.onend=()=>finish(session)
    recognizer.onerror=event=>{
      const reason={
        'not-allowed':'没有麦克风或语音识别权限',
        'service-not-allowed':'系统语音识别不可用',
        'audio-capture':'麦克风不可用',
        'no-speech':'未听到声音',
        network:'语音服务连接失败'
      }[event.error] || '语音识别不可用'
      finish(session,reason)
    }
    session.timeout=setTimeout(()=>stop(session),45000)
    recognizer.start()
  } catch { finish(session,'语音识别不可用') }
}

for (const button of microphones) {
  if (!button.querySelector('svg')) button.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><use href="#mic"/></svg>'
  button.onclick=()=>dictate(button)
}
function cancel() {
  if (!active) return
  const session=active
  active=null
  clearTimeout(session.timeout)
  showRecording(session.button,false)
  session.audio?.cancel()
  session.recognizer?.abort()
  status()
}
$('cancelVoice').onclick=cancel
$('batch').addEventListener('close',cancel)
document.addEventListener('visibilitychange',()=>{ if (document.hidden) cancel() })

export function openBatch(batch,history) {
  pinned.clear()
  if(batch?.source) pinned.add('source')
  if(batch?.uploader||batch?.shooter) pinned.add('uploader')
  revised()
  alternate=''
  updateVoice()

  setSource(['项目','网络'].includes(batch?.source)?batch.source:'')
  for (const key of keys) {
    if (key!=='source') inputs[key].value=batch?.[key] ?? (key==='uploader'?batch?.shooter:'') ?? ''
  }
  for(const reset of populate) reset(history)
  review()
  showText(false)
  spoken.value=''
  status()
  $('batch').showModal()
  resize()
  $('batch').scrollTop=0
}

export function readBatch() {
  if (active) return
  if (!['项目','网络'].includes(source)) {
    status('请选择来源')
    $('sourceOptions').querySelector('button').focus()
    return
  }
  const batch={source}
  for (const key of keys) {
    if (key==='source') continue
    const field=inputs[key]
    const value=field.disabled?'':field.value.trim()
    if ((field.required && !value) || value.length>field.maxLength) {
      status(value ? labels[key]+'最多填写 '+field.maxLength+' 个字符。' : '请填写'+labels[key])
      field.focus()
      return
    }
    batch[key]=value
  }
  if (batch.description.includes('待核对')) {
    inputs.description.focus()
    $('resolve').scrollIntoView({block:'nearest'})
    status('请先核对问题描述')
    return
  }
  return batch
}
