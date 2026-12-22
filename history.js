// Shared by JavaScriptCore and the web app. Each list is stored newest first.
const commonChoices = {
  part: ['地下室','屋面','外墙','室内','地下','卫生间','地下车库','阳台','厨房','屋面女儿墙','电梯井','地下室顶板','地下室底板','施工缝','管根','后浇带','门窗洞口'],
  structure: ['剪力墙','框架结构','钢结构','砖混结构','砌体结构','混凝土墙','楼板','底板','顶板','挡土墙','钢筋混凝土结构','框架剪力墙结构','梁','柱','筏板基础']
}
function historyRows(history,key) {
  const list = history?.[key]
  if (!Array.isArray(list)) return []
  return list.filter(row=>typeof row?.value==='string' && row.value.trim() &&
    Number.isSafeInteger(row.count) && row.count>0).slice(0,30)
}
function recordUse(history,batch) {
  const result={}
  for (const key of Object.keys(commonChoices)) {
    const rows=historyRows(history,key)
    const value=batch[key]?.trim()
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
  const ranked=rankOptions(history,key)
  const pinned=ranked.filter(r=>r.badge.startsWith('最常用')||r.badge==='最近使用')
  const used=new Set(pinned.map(r=>r.value))
  const result=pinned.map((r,i)=>({value:r.value,kind:i?'recent':'frequent'}))
  for (const value of commonChoices[key]) {
    if (!used.has(value) && value.length<=4) result.push({value,kind:'common'})
    if (result.length===10) break
  }
  return result
}

function extraChoices(history,key) {
  const shortcuts=new Set(quickChoices(history,key).map(row=>row.value))
  return rankOptions(history,key).filter(row=>!shortcuts.has(row.value))
}

export {recordUse,extraChoices,quickChoices}
