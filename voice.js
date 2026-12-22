import {combo} from './choices.js'
import {openSettings,profile,record} from './speech.js'
import {keys, labels, parseSpeech, singleField} from './batch.js'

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
  $('showText').textContent=show ? '收起文本' : '听写文本'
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
let before={},applied={}
for (const option of document.querySelectorAll('[data-source]')) {
  option.onclick=()=>{ pinned.add('source'); setSource(option.dataset.source) }
}
inputs.uploader.oninput=()=>pinned.add('uploader')
function updateVoice(){
  const {name}=profile()
  $('dictate').querySelector('span').textContent=name+' · 开始口述'
}
$('settings').onclick=()=>openSettings(updateVoice)
$('showText').onclick=()=>{
  showText(spoken.hidden)
  if (!spoken.hidden) spoken.focus()
}

function fill(values,single=false) {
  const filled=[]
  for (const key of keys) {
    const value=values[key]
    if (!single && pinned.has(key)) continue
    const current=key==='source'?source:inputs[key].value
    if (!single && key in before && current!==(applied[key]??before[key])) continue
    if (!single) before[key]??=current
    if (value===undefined && (single || !(key in applied))) continue
    const next=value??before[key]
    if (key==='source') setSource(next)
    else { inputs[key].value=next; inputs[key].dispatchEvent(new Event('change')) }
    if (!single) applied[key]=next
    if (value!==undefined) filled.push(labels[key])
  }
  if (!filled.length) return status('未更新字段，请核对原文。来源和上传人保存后可直接点按修改。')
  status('已填入'+filled.join('、')+'，请核对。')
}
spoken.oninput=event=>{
  if (!event.isComposing && !active) fill(parseSpeech(spoken.value))
}
spoken.oncompositionend=()=>fill(parseSpeech(spoken.value))

function showRecording(button,recording) {
  button.setAttribute('aria-pressed',recording)
  const svg=button.querySelector('svg')
  svg.innerHTML=recording ? '<rect x="5" y="5" width="14" height="14" rx="2"/>' : '<use href="#mic"/>'
  button.setAttribute('aria-label',recording ? '结束口述' : button.dataset.voice==='all' ? '整段口述，自动填写' : '口述'+labels[button.dataset.voice])
  if (button.id==='dictate') button.querySelector('span').textContent=recording ? '结束口述' : '整段口述，自动填写'
  if (!recording) updateVoice()
  $('settings').disabled=recording
  $('saveBatch').disabled=recording
  for (const other of microphones) other.disabled=recording && other!==button
  $('fields').querySelectorAll('input,textarea').forEach(field=>field.readOnly=recording)
  $('fields').querySelectorAll('.quickChoices button,.expand').forEach(button=>button.disabled=recording)
  spoken.readOnly=recording
  $('showText').disabled=recording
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
    fill(session.values || parseSpeech(text))
    if(session.notice) status(session.notice)
  } else {
    const value=singleField(key,text)
    if (value) {
      if(key==='uploader') pinned.add(key)
      fill({[key]:value},true)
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
  if (key==='all') {
    showText(true)
    before={}; applied={}
    spoken.value=''
  }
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
    recognizer.interimResults=true
    recognizer.continuous=key==='all'
    recognizer.onstart=()=>{
      if (active!==session) return
      status(key==='all' ? '正在听，请按示例说完后点“结束口述”。' : '正在听，请说'+labels[key]+'…')
    }
    recognizer.onresult=event=>{
      if (active!==session) return
      session.text=Array.from(event.results,r=>r[0].transcript).join('').trim()
      if (key==='all') spoken.value=session.text
      else status('正在听 · '+session.text)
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
$('batch').addEventListener('close',cancel)
document.addEventListener('visibilitychange',()=>{ if (document.hidden) cancel() })

export function openBatch(batch,history) {
  pinned.clear()
  if(batch?.source) pinned.add('source')
  if(batch?.uploader||batch?.shooter) pinned.add('uploader')
  before={}; applied={}
  updateVoice()

  setSource(['项目','网络'].includes(batch?.source)?batch.source:'')
  for (const key of keys) {
    if (key!=='source') inputs[key].value=batch?.[key] ?? (key==='uploader'?batch?.shooter:'') ?? ''
  }
  for(const reset of populate) reset(history)
  $('resetHint').hidden=!batch
  showText(false)
  spoken.value=''
  status()
  $('batch').showModal()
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
  return batch
}
