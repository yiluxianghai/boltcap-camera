// Shared by JavaScriptCore and the web app. Each list is stored newest first.
const commonChoices = {
  part: ['地下室','屋面','外墙','室内','卫生间','地下车库','阳台','厨房','屋面女儿墙','电梯井','地下','地下室顶板','地下室底板','东侧外墙','西侧外墙','南侧外墙','北侧外墙','施工缝','管根','后浇带','门窗洞口','穿墙孔','屋面天沟','变形缝'],
  structure: ['剪力墙','框架结构','钢结构','砖混结构','砌体结构','混凝土墙','楼板','底板','顶板','挡土墙','钢筋混凝土结构','框架剪力墙结构','梁','柱','筏板基础']
}
function historyRows(history,key) {
  const list = history?.[key]
  if (!Array.isArray(list)) return []
  const merged=new Map()
  for (const row of list.slice(0,30)) {
    if (typeof row?.value!=='string' || !row.value.trim() || !Number.isSafeInteger(row.count) || row.count<=0) continue
    const value=historyName(key,row.value)
    merged.set(value,(merged.get(value)||0)+row.count)
  }
  return Array.from(merged,([value,count])=>({value,count}))
}
function historyName(key,text) {
  const value=text.trim()
  return key==='part' && /^地下室(?:负|地下)?[一二三四五六七八九十两0-9]+层/u.test(value)?'地下室':value
}
function recordUse(history,batch) {
  const result={}
  for (const key of Object.keys(commonChoices)) {
    const rows=historyRows(history,key)
    const value=historyName(key,batch[key]||'')
    if (!value) { result[key]=rows; continue }
    const count=(rows.find(row=>row.value===value)?.count || 0)+1
    result[key]=[{value,count},...rows.filter(row=>row.value!==value)].slice(0,30)
  }
  return result
}
function rankOptions(history,key) {
  const rows=historyRows(history,key)
  const choices=new Map()
  if (rows.length) {
    const top=rows.reduce((a,b)=>a.count>=b.count?a:b)
    const latest=rows.find(row=>row.value!==top.value)
    choices.set(top.value,top===rows[0]?'最常用 · 最近':'最常用')
    if (latest) choices.set(latest.value,'最近使用')
    for (const row of rows) if (!choices.has(row.value)) choices.set(row.value,'历史')
  }
  for (const value of commonChoices[key]) if (!choices.has(value)) choices.set(value,'')
  return Array.from(choices,([value,badge])=>({value,badge}))
}

// Two rows of five. Leave older custom values in the full list so the
// construction shortcuts are always available, even with a long history.
function quickChoices(history,key) {
  const rows=historyRows(history,key)
  const top=rows.length ? rows.reduce((a,b)=>a.count>=b.count?a:b).value : ''
  const latest=rows[0]?.value||''
  const result=[{value:top,label:top||'暂无',kind:'frequent'},
    {value:latest,label:!latest?'暂无':latest===top?'同常用':latest,kind:'recent'}]
  const used=new Set([top,latest])
  for(const value of commonChoices[key]) {
    if(!used.has(value)&&value.length<=4) result.push({value,kind:'common'})
    if(result.length===10) break
  }
  return result
}

function extraChoices(history,key) {
  const shortcuts=new Set(quickChoices(history,key).map(row=>row.value))
  return rankOptions(history,key).filter(row=>!shortcuts.has(row.value)).map(row=>({...row,badge:row.badge?'历史':''}))
}

export {recordUse,quickChoices,extraChoices}
