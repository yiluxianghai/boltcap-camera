export const labels = {
  source:'来源', project:'项目名称', uploader:'上传人',
  part:'照片部位', structure:'结构类型', description:'问题描述'
}
export const keys = Object.keys(labels)

export function batchTitle(row) {
  const values = row.source
    ? [row.project || row.source, row.part, row.structure, row.uploader]
    : [row.project, row.building, row.floor, row.axis]
  return values.filter(Boolean).join(' · ')
}

export function batchDetail(row) {
  if (!row.source) return [batchTitle(row), row.part, row.stage, row.structure, row.shooter].filter(Boolean).join(' · ')
  return keys.filter(key=>row[key]).map(key=>labels[key]+'　'+row[key]).join('\n')
}

const markers = {
  照片来源:'source', 图片来源:'source', 来源:'source',
  项目名称:'project', 项目名字:'project', 项目名:'project', 工程名称:'project', 项目叫:'project',
  上传人员:'uploader', 上传人:'uploader', 上传者:'uploader', 拍摄人:'uploader',
  照片部位:'part', 拍摄部位:'part', 防水部位:'part', 部位:'part',
  结构类型:'structure', 结构形式:'structure', 结构是:'structure', 结构为:'structure',
  问题描述:'description', 问题情况:'description', 描述:'description', 问题:'description'
}
const markerPattern = new RegExp(Object.keys(markers).join('|'),'gu')
const trimEdges = value=>value.replace(/^[\s，,。！、：:；;]+|[\s，,。！、：:；;]+$/gu,'')
const stripPrefix = value=>trimEdges(value).replace(/^(?:是|为|叫作|叫做|叫)[\s，,:：]*/u,'')
const asSource = value=>/^(网络|网上|互联网|网络图片|网络来源|网图|线上)/u.test(value) ? '网络'
  : /^(项目|工程项目|项目现场|现场|工地)/u.test(value) ? '项目' : ''

// Avoid splitting free text such as “部位出现裂缝” inside a description.
export function parseSpeech(transcript) {
  const text=transcript.trim().replace(/([\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/gu,'$1')
  const matches=[]
  let inDescription=false
  for (const match of text.matchAll(markerPattern)) {
    if (inDescription) {
      const boundary=/[，,。；;\n]/u.test(text[match.index-1])
      if (!boundary || match[0].length<3 && !/^[是为:：]/u.test(text.slice(match.index+match[0].length))) continue
    }
    matches.push(match)
    inDescription=markers[match[0]]==='description'
  }
  const result={}
  const prefix=trimEdges(text.slice(0,matches[0]?.index??text.length))
  const source=asSource(prefix)
  if (source) result.source=source
  if (!matches.length && source) {
    const values=prefix.split(/[,，、；;\n]+/u).map(trimEdges)
    const order=source==='项目' && values.length>=6
      ? ['source','project','uploader','part','structure','description']
      : ['source','uploader','part','structure','description']
    if (values.length>=order.length) {
      for (let index=1;index<order.length-1;index++) result[order[index]]=values[index]
      result.description=values.slice(order.length-1).join('，')
    }
  }
  for (const [i,match] of matches.entries()) {
    const key=markers[match[0]]
    const end=matches[i+1]?.index??text.length
    const value=stripPrefix(text.slice(match.index+match[0].length,end))
    if (!value) continue
    if (key==='source') {
      const type=asSource(value)
      if (type) result.source=type
      if (type==='项目' && value.startsWith('项目')) {
        const name=trimEdges(value.slice(2))
        if (name && name!=='现场') result.project=name
      }
    } else result[key]=value
  }
  if (result.source==='网络') result.project=''
  else if (result.project) result.source='项目'
  return result
}

export function singleField(key,text) {
  const trimmed=trimEdges(text)
  const [first]=trimmed.matchAll(markerPattern)
  const value=first?.index===0 && first[0]!=='问题' && markers[first[0]]===key
    ? stripPrefix(trimmed.slice(first[0].length)) : trimmed
  return key==='source' ? asSource(value) : value
}

