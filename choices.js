import {extraChoices,quickChoices} from './history.js?v=2.6.13'

export function combo(input) {
  const entry=input.parentElement
  const list=document.createElement('div')
  list.id=input.id+'Options'
  list.className='choices'
  list.hidden=true
  list.setAttribute('role','listbox')
  list.setAttribute('aria-labelledby',input.labels[0].id=input.id+'Label')
  const chips=document.createElement('div')
  chips.className='quickChoices'
  chips.setAttribute('role','group')
  chips.setAttribute('aria-label',input.labels[0].textContent+'快捷标签')
  entry.after(chips,list)
  function mark() {
    for(const chip of chips.children) chip.setAttribute('aria-pressed',!!chip.value && chip.value===input.value.trim())
  }
  function draw(history) {
    chips.replaceChildren(...quickChoices(history,input.name).map(({value,label,kind})=>{
      const chip=document.createElement('button')
      chip.type='button'
      chip.value=value
      chip.className=kind
      chip.title=value
      chip.disabled=!value
      if(kind!=='common') {
        const tag=document.createElement('span')
        tag.textContent=kind==='frequent'?'★ 常用':'◷ 最近'
        chip.append(tag)
      }
      const name=document.createElement('strong')
      name.textContent=label||value
      chip.append(name)
      chip.onclick=()=>{if(!input.readOnly) choose(value)}
      return chip
    }))
    mark()
  }
  input.addEventListener('change',mark)
  input.addEventListener('input',mark)
  const toggle=document.createElement('button')
  toggle.type='button'
  toggle.className='expand'
  function disclosure(open) {
    const action=open?'收起':'更多'
    toggle.textContent=open?'收起 ⌃':'更多 '+options.length+' ⌄'
    toggle.setAttribute('aria-label',action+input.labels[0].textContent+'选项，'+options.length+' 项')
  }
  entry.append(toggle)
  input.setAttribute('role','combobox')
  toggle.setAttribute('aria-haspopup','listbox')
  for (const el of [input,toggle]) {
    el.setAttribute('aria-controls',list.id)
    el.setAttribute('aria-expanded','false')
  }
  let options=[],index=-1,shown=[]
  function close() {
    list.hidden=true
    disclosure(false)
    index=-1
    input.removeAttribute('aria-activedescendant')
    for (const el of [input,toggle]) el.setAttribute('aria-expanded','false')
  }
  function choose(value) {
    input.value=value
    input.dispatchEvent(new Event('input',{bubbles:true}))
    close()
    input.blur()
  }
  function show() {
    if (input.readOnly) return
    close()
    shown=options
    if (!shown.length) return
    list.replaceChildren(...shown.map(({value,badge},i)=>{
      const row=document.createElement('div')
      row.id=list.id+i
      row.setAttribute('role','option')
      row.setAttribute('aria-selected',value===input.value)
      row.textContent=value
      if (badge) {
        const hint=document.createElement('small')
        hint.textContent=badge
        row.append(hint)
      }
      row.onclick=()=>choose(value)
      return row
    }))
    for (const el of [input,toggle]) el.setAttribute('aria-expanded','true')
    disclosure(true)
    list.hidden=false
    list.scrollTop=0
    const area=entry.parentElement
    if(area.offsetHeight+30<input.closest('dialog').clientHeight) area.scrollIntoView({block:'nearest'})
    else entry.scrollIntoView({block:'start'})
  }
  input.onfocus=close
  input.onclick=close
  toggle.onclick=()=>{
    if (document.activeElement.matches('input,textarea')) document.activeElement.blur()
    if (list.hidden) show()
    else close()
  }
  document.addEventListener('click',e=>{
    if(!entry.contains(e.target) && !list.contains(e.target)) close()
  })
  document.addEventListener('focusin',e=>{
    if(!entry.contains(e.target) && !list.contains(e.target)) close()
  })
  toggle.onkeydown=input.onkeydown=e=>{
    if (e.isComposing || input.readOnly) return
    if (e.key==='ArrowDown'||e.key==='ArrowUp') {
      e.preventDefault()
      if (list.hidden) show()
      const step=e.key==='ArrowDown'?1:-1
      list.children[index]?.classList.remove('highlight')
      index=index<0?(step>0?0:shown.length-1):(index+step+shown.length)%shown.length
      const row=list.children[index]
      row.classList.add('highlight')
      input.setAttribute('aria-activedescendant',row.id)
      row.scrollIntoView({block:'nearest'})
    } else if (!list.hidden && ['Escape','Enter'].includes(e.key)) {
      e.preventDefault()
      if (index>=0 && e.key==='Enter') choose(shown[index].value)
      else close()
    } else if (e.key==='Tab') close()
  }
  return history=>{ options=extraChoices(history,input.name); close(); draw(history) }
}

function fitKeyboard() {
  const viewport=window.visualViewport
  if (!viewport) return
  const root=document.documentElement
  root.style.setProperty('--visible',Math.max(120,viewport.height-12)+'px')
  root.style.setProperty('--covered',Math.max(0,window.innerHeight-viewport.height-viewport.offsetTop*2)+'px')
  const editor=document.activeElement
  if (editor?.matches('dialog input,dialog textarea')) {
    const block=editor.closest('.entry')?.parentElement
    const target=block && block.offsetHeight<viewport.height-40 ? block : editor
    target.scrollIntoView({block:'nearest'})
  }
}
window.visualViewport?.addEventListener('resize',fitKeyboard)
