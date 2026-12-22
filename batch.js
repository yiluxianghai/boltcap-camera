export const labels = {
  source:'来源', uploader:'上传人',
  part:'拍摄部位', structure:'结构类型', description:'问题描述'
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
  return (row.project?'项目名称　'+row.project+'\n':'')+keys.filter(key=>row[key]).map(key=>labels[key]+'　'+row[key]).join('\n')
}

// Plain JavaScriptCore script. Keep the transcript visible so every inferred field can be checked.
const trim = s => (s || '').replace(/^[，、,。；;！!：:\s]+|[，、,。；;！!：:\s]+$/gu, '')
const clean = s => trim(trim(s).replace(/^(?:是|为|叫做|叫作|叫)/u, ''))
const clauses = /[，、,。；;！!\n]+/u
const markerKeys = {
  照片来源:'source',图片来源:'source',来源:'source',
  项目名称:'ignore',工程名称:'ignore',项目名:'ignore',
  上传人员:'uploader',上传人:'uploader',上传者:'uploader',拍摄人员:'uploader',拍摄人:'uploader',记录人:'uploader',采集人:'uploader',我是:'uploader',我叫:'uploader',
  照片部位:'part',防水部位:'part',拍摄部位:'part',拍摄位置:'part',所在部位:'part',部位:'part',位置:'part',
  结构类型:'structure',结构形式:'structure',结构是:'structure',结构为:'structure',
  问题描述:'description',问题情况:'description',问题是:'description',存在问题:'description',缺陷描述:'description',描述:'description',问题:'description'
}
const marker = new RegExp(Object.keys(markerKeys).join('|'),'gu')
const sourceToken = /^(?:照片来自|来自|这张照片是|这是|在|从)?(网络图片|网络照片|网络上|网络|互联网上|互联网|网上|网图|线上|工程项目现场|项目现场|施工现场|工地现场|工程现场|项目|现场|工地)(?:拍摄的|拍的|下载的|的)?/u
const partToken = /^(地下室(?:外墙|侧墙|顶板|底板|车库)?|地下车库|地下|屋面(?:天沟|女儿墙)?|屋顶|外墙(?:窗边|窗框)?|室内|卫生间|洗手间|厨房|阳台|露台|窗台|窗边|女儿墙|管根|天沟|车库|电梯井|后浇带|施工缝|变形缝|伸缩缝|底板|顶板|侧墙|楼板|墙面|隧道|水池)/u
const structureToken = /(钢筋混凝土(?:框架剪力墙|框架|剪力墙|现浇板|楼板|墙体|结构|板|墙)?|混凝土(?:框架|剪力墙|结构|墙|板)?|框架剪力墙(?:结构)?|框架[一\-－—]剪力墙(?:结构)?|剪力墙(?:结构)?|框剪(?:结构)?|框架(?:结构)?|钢结构|砖混(?:结构)?|砖砌体(?:结构)?|砌体(?:结构)?|木结构|砖墙|空心砖墙|填充墙|现浇板|幕墙|轻钢结构|装配式结构|筏板基础|桩基础|挡土墙|钢筋砼|砼结构)/u
const issueToken = /(?:发现|出现|存在|发生|有了?|可见|局部|严重|轻微)?(?:防水层|防水卷材|卷材|涂膜|墙体|墙面|窗边|管根|接缝|施工缝|螺杆洞|螺栓孔)?(?:渗漏水?|漏水|渗水|洇水|积水|开裂|裂缝|起鼓|鼓包|空鼓|起泡|破损|脱落|脱层|脱胶|剥离|翘边|未封堵|封堵|不密实|开口|泛碱|发霉|返潮|潮湿|蜂窝|麻面|孔洞|无异常|无问题|没有问题|未发现)/u
const normalize = text => trim(text).replace(/[ \t\u3000]+/gu,'')
  .replace(/上船人|上传仁|上传任/gu,'上传人').replace(/结构类形/gu,'结构类型')
  .replace(/(?:剪|简|减|建)(?:力|历|立|利)(?:墙|强|蔷)/gu,'剪力墙')
  .replace(/(?:螺|罗|锣)(?:杆|干|感)(?:洞|动|栋|冻)/gu,'螺杆洞')
  .replace(/封{2,}(?=堵)/gu,'封').replace(/(?:封毒|封度|风堵)(?=不严|不言|不到位|不密实)/gu,'封堵')
  .replace(/封堵不言/gu,'封堵不严').replace(/(螺杆洞|螺栓孔)(?:没有封好|没封严|没封好)/gu,'$1封堵不严')
  .replace(/(渗|甚|肾|慎|胜)(?:露|漏)(?=水|现象|问题|[。；，,]|$)/gu,'渗漏')
  .replace(/(地下|地上)(?:事|是)(?=剪力墙|外墙|结构)/gu,'$1室')
  .replace(/(部位|位置|结构类型|问题描述|上传人|照片来源)[式事士]/gu,'$1是')
  .replace(/部卫士/gu,'部位是').replace(/外强(?=结构|部位|框架|渗|漏|有)/gu,'外墙')
  .replace(/(防水层|防水卷材|卷材)(?:游|有)?(?:奇谷|旗鼓|起谷|起古|鼓起来了)/gu,'$1起鼓')
  .replace(/(屋面|外墙|室内|地下室)[，,]?(?:不对|说错了)[，,]?(?:是|改成)?(?=屋面|外墙|室内|地下室)/gu,'')
  .replace(/(?:[，,。]|^)([\u4e00-\u9fff]{2,3})上传[。]?$/u,'，上传人$1')
  .replace(/钢筋混泥土|钢筋混凝图/gu,'钢筋混凝土').replace(/混泥土/gu,'混凝土')
  .replace(/防水曾|防水成(?=起鼓|开裂|破损)/gu,'防水层').replace(/防水卷才/gu,'防水卷材')
  .replace(/(?:深水|肾水|慎水)(?=现象|问题|[。；，,]|$)/gu,'渗水')
  .replace(/(防水层|卷材)起古/gu,'$1起鼓')
  .replace(/(?:，|,)?(?:更正一下|更正为|改为|改成)(?=来源|上传人|拍摄部位|照片部位|部位|结构类型|问题描述)/gu,'，')
function takeSource(s, result) {
  const m = s.match(sourceToken)
  if (!m) return s
  result.source = /网|线上/u.test(m[1]) ? '网络' : '项目'
  return trim(s.slice(m[0].length))
}
function issue(s) {
  return trim(s).replace(/^(?:发现了?|出现了?|存在着?|发生了?|有了?|可见|的)(?=.+)/u,'')
}
function parseSpeech(transcript) {
  const text = normalize(transcript)
  const result = {}
  const markers = []
  let inIssue = false
  for (const match of text.matchAll(marker)) {
    const key = markerKeys[match[0]]
    if (inIssue && (!clauses.test(text[match.index-1]) || match[0].length<3)) continue
    if (match[0]==='问题' && /无|没有|未发现|存在的/u.test(text.slice(Math.max(0,match.index-3),match.index))) continue
    markers.push({key, start:match.index, end:match.index+match[0].length})
    inIssue = key==='description'
  }
  // Parse the remainder of a natural utterance in order, without treating every noun as a name.
  function natural(raw, expectName=false, explicitPart=false, explicitStructure=false) {
    let s = trim(raw)
    if (!s) return
    if (!expectName && !explicitPart && !explicitStructure) s = takeSource(s,result)
    const chunks = s.split(clauses).filter(Boolean)
    let first = chunks[0] || ''
    const leadingName = !result.uploader && !explicitPart && !explicitStructure &&
      !partToken.test(first) && !structureToken.test(first) && !issueToken.test(first) &&
      ((result.source && chunks.length>=3) || (chunks.length>=2 && sourceToken.test(chunks[1])))
    if (expectName || leadingName) {
      const boundary = first.search(/在?现场|在?工地|项目现场|施工现场|网络图片|来自|在地下|在屋面|在外墙/u)
      if (boundary>0) first = first.slice(0,boundary)
      else if (expectName && first.length>3) {
        const stop = first.slice(2).search(/地下室|地下车库|屋面|外墙|卫生间|室内|剪力墙|框架|钢筋混凝土/u)
        if (stop>=0) first = first.slice(0,stop+2)
      }
      if (first && (expectName || first.length<=8)) {
        result.uploader=first
        s=trim(s.slice(first.length))
      }
    }
    s=takeSource(s,result).replace(/^(?:拍摄于|拍的是|拍摄的是|位于|在|的)/u,'')
    if (!s) return
    if (explicitStructure) {
      const at=s.search(issueToken)
      const val=trim(at>0?s.slice(0,at):s.split(clauses)[0])
      if (val) result.structure=val
      s=trim(s.slice(val.length))
    } else {
      const structure=s.match(structureToken)
      const issueAt=s.search(issueToken)
      if (structure && (issueAt<0 || structure.index<=issueAt)) {
        const prefix=trim(s.slice(0,structure.index)).replace(/的$/u,'')
        if (prefix && !result.part) result.part=prefix
        result.structure=structure[0]
        s=trim(s.slice(structure.index+structure[0].length))
      } else if (explicitPart) {
        const val=trim(issueAt>0?s.slice(0,issueAt):s.split(clauses)[0])
        if (val) result.part=val
        s=trim(s.slice(val.length))
      } else {
        const part=s.match(partToken)
        if (part && !result.part) {
          result.part=part[0]==='屋顶'?'屋面':part[0]
          s=trim(s.slice(part[0].length))
        }
      }
    }
    if (s && (issueToken.test(s) || result.structure || /^(?:无|正常|合格)$/u.test(s))) {
      const description=issue(s)
      if (description) result.description=description
    }
  }
  natural(text.slice(0,markers[0]?.start??text.length))
  markers.forEach(({key,end},i)=>{
    let s=clean(text.slice(end,markers[i+1]?.start??text.length))
    if (!s || key==='ignore') return
    if (key==='description') result.description=issue(s)
    else if (key==='source') natural(takeSource(s,result))
    else natural(s,key==='uploader',key==='part',key==='structure')
  })
  return result
}

export {parseSpeech}
export function singleField(key,text) {
  const value=normalize(text)
  const first=value.matchAll(marker).next().value
  return first?.index===0 && markerKeys[first[0]]===key ? clean(value.slice(first[0].length)) : value
}
