import {rankOptions} from './history.js'

export function combo(input) {
  const entry=input.parentElement
  const list=document.createElement('div')
  list.id=input.id+'Options'
  list.className='choices'
  list.hidden=true
  list.setAttribute('role','listbox')
  list.setAttribute('aria-labelledby',input.labels[0].id=input.id+'Label')
  entry.after(list)
  const toggle=document.createElement('button')
  toggle.type='button'
  toggle.className='expand'
  toggle.tabIndex=-1
  toggle.setAttribute('aria-label','展开'+input.labels[0].textContent+'选项')
  toggle.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>'
  entry.append(toggle)
  input.setAttribute('role','combobox')
  input.setAttribute('aria-autocomplete','list')
  for (const el of [input,toggle]) {
    el.setAttribute('aria-controls',list.id)
    el.setAttribute('aria-expanded','false')
  }
  let options=[],index=-1,shown=[]
  function close() {
    list.hidden=true
    index=-1
    input.removeAttribute('aria-activedescendant')
    for (const el of [input,toggle]) el.setAttribute('aria-expanded','false')
  }
  function choose(value) {
    input.value=value
    input.dispatchEvent(new Event('change',{bubbles:true}))
    close()
    input.blur()
  }
  function show(filter='') {
    if (input.readOnly) return
    close()
    shown=options.filter(row=>row.value.includes(filter))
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
    list.hidden=false
    list.scrollTop=0
    entry.parentElement.scrollIntoView({block:'nearest'})
  }
  input.onfocus=()=>show()
  input.onclick=()=>{if(list.hidden) show()}
  input.oninput=e=>{if(!e.isComposing) show(input.value.trim())}
  input.oncompositionend=()=>show(input.value.trim())
  for (const el of [toggle,list]) el.onmousedown=e=>e.preventDefault()
  toggle.onclick=()=>{
    if (!list.hidden) return close()
    input.focus()
    show()
  }
  let beganInside=false
  const inside=target=>entry.contains(target)||list.contains(target)
  document.addEventListener('pointerdown',e=>{beganInside=inside(e.target)})
  document.addEventListener('click',e=>{if(!beganInside && !inside(e.target)) close()})
  document.addEventListener('focusin',e=>{if(e.target.matches('input,textarea')&&!entry.contains(e.target)&&!list.contains(e.target)) close()})
  input.onkeydown=e=>{
    if (e.isComposing) return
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
  return history=>{ close(); options=rankOptions(history,input.name) }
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
