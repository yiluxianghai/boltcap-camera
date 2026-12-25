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
function parseBatchFields(transcript) {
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

// Appended to the trial's batch.js. Keep the original transcript in the editor.
// Correct only location-shaped phrases, before the description. A shortened
// correction inherits the unchanged floor/wing from the immediately prior value.
function locationEdit(s) {
  const zone = '(?:地下室|地下车库|地下停车场|地库|屋面|外墙|室内|卫生间|阳台)'
  const floor = '(?:(?:负|地下)?[零一二三四五六七八九十两0-9]+层)'
  const side = '(?:[东南西北]{1,2}侧)'
  const item = '(?:外墙|内墙|侧墙|底板|顶板|楼板|墙面|窗边|女儿墙|天沟)'
  const room = '(?:'+zone+floor+'?'+side+'?'+item+'?|'+floor+side+'?'+item+'?|'+side+item+'?|'+item+')'
  const correction = '(?:(?:不对|说错了|部队)[，,。]*(?:更正为|更认为|跟政委|更为|应该是|改成|改称|改为|是)?|更正为|更认为|改成|改为)'
  const pattern = new RegExp('('+room+')[，,。]*'+correction+'[，,。]*('+room+')','gu')
  let v = s.replace(/地下[市师](?=[负副富福傅一二三四])/gu,'地下室')
    .replace(/(地下室|地下车库|地下停车场|地库|部位是|更正为)[负副富福傅附]([一二三四尔])[层城](?=[东西南北]|外墙|顶板|底板|侧墙|结构|[，,。]|$)/gu,
      (_,p,n)=>p+'负'+(n==='尔'?'二':n)+'层')
    .replace(/([东南西北]侧)外形[式是](?=钢筋混凝土|混凝土|剪力墙|框架)/gu,'$1外墙，结构类型是')
    .replace(/(拍摄部位|位置|部位)实(?=地库|地下)/gu,'$1是')
  for (let pass=0;pass<6;pass++) {
    const next=v.replace(pattern,(_,prev,updated)=>{
      if (/^[东西南北]{1,2}侧/u.test(updated)) {
        const head=prev.match(new RegExp('^('+zone+'?'+floor+'?)'+side+'('+item+'?)$','u'))
        if (head) return head[1]+updated+(/侧$/u.test(updated)?head[2]:'')
      }
      if (/^负/u.test(updated)) {
        const prior=prev.match(new RegExp('^('+zone+')'+floor+'(.*)$','u'))
        if(prior) return prior[1]+updated+(/层$/u.test(updated)?prior[2]:'')
      }
      return updated
    })
    if(next===v) break
    v=next
  }
  return v
}
function engineeringText(raw) {
  const s=trim(raw).replace(/[ \t\u3000]+/gu,'')
    .replace(/[嗯呃唔]+[，,、…]*/gu,'')
    .replace(/(?:然后|接着|就是|这个|那个)[，,、…]*(?=照片来源|来源|上传人|拍摄部位|拍摄位置|结构类型|结构形式|问题描述|更正|不对|改成|改为)/gu,'')
    .replace(/(来源|上传人|拍摄部位|拍摄位置|结构类型|结构形式|问题描述|更正为)[呢啊嘛呀吧]+[，,、…]*/gu,'$1')
    .replace(/((?:来源|来自)[是为]?)[，,、…]*(?:(?:就是|这个|那个|然后|啊|呢)[，,、…]*){1,8}(?=项目|施工现场|现场|网络|网上)/gu,'$1')
    .replace(/(地下室?|车库|地库|号楼|栋)[付赴富附副妇复](?=[零〇一二两三四五六七八九十百0-9]+[层曾楼成])/gu,'$1负')
    .replace(/(负[零〇一二两三四五六七八九十百0-9]+)[曾成](?=[东南西北]|外墙|顶板|底板)/gu,'$1层')
    .replace(/层的(?=顶板|底板|外墙|侧墙|楼板|屋面)/gu,'层')
  if(/^(?:[，,。；;、…！!呢呀哦额啊哎诶嗯呃唔欸]|那个|这个|然后|就是)*$/u.test(s)) return ''
  const split=s.search(/问题描述|问题情况|缺陷描述|问题是|存在问题|描述|问题/u)
  const prefix=(split<0?s:s.slice(0,split))
    .replace(/污免(?=防水|卷材|结构|剪力墙|钢筋|[，,])/gu,'屋面')
    .replace(/(?:嗯+|呃+|那个|这个)(?=拍摄部位|结构类型|问题描述|上传人|照片来源)/gu,'')
  return locationEdit(prefix
    .replace(/项(?=项目现场)/gu,'')
    .replace(/(剪力墙|混凝土墙|框架结构)[数述]?(?=穿墙螺杆洞|螺杆洞封堵)/gu,'$1，问题描述')
  )+(split<0?'':s.slice(split))
}
function engineeringIssue(text) {
  if(!text) return text
  return text
    .replace(/(螺杆洞|螺栓孔|穿墙孔)(?:封土|封图|风土)密实/gu,'$1封堵密实度待核对')
    .replace(/([米处条片]|明显|出现|发现|可见|存在|局部|有)(的?)私字(?=暂|尚|目|需|沿|[，,。；]|$)/gu,'$1$2【私字待核对】')
    .replace(/发泡[既计技](?=填充|封堵|注入|不饱满|未填)/gu,'发泡剂')
    .replace(/止水袋(?=未见|破损|搭接|连接|安装|偏移|断裂|开裂)/gu,'止水带')
    .replace(/(渗水|漏水|渗漏|起鼓|开裂)的?量处(?=存在|有|出现|发现)/gu,'$1，两处')
    .replace(/(起鼓|开裂|翘边|漏刷|空鼓|渗水|起泡|渗漏)[，,]?然后(?=局部|目前|暂未|尚未|另外|还有)/gu,'$1，')
    .replace(/后胶带(?=两侧|附近|周边|渗漏|渗水)/gu,'后浇带')
    .replace(/封(?:风|堵)封堵/gu,'封堵')
    .replace(/(防水涂膜|卷材|防水层)开开裂/gu,'$1开裂')
    .replace(/(开裂|空鼓|破损|起鼓|翘边|脱层)(?:合|核|河|何)(?=脱层|开裂|破损|起鼓|空鼓)/gu,'$1和')
    .replace(/(开裂|破损|翘边|存在|出现)(?:其鼓|旗鼓|奇鼓)(?=合|和|开裂|破损|现象|[、，]|$)/gu,'$1起鼓')
    .replace(/起鼓合(?=脱层)/gu,'起鼓和')
    .replace(/(开裂|起鼓|空鼓|奇|破损)[和合]拖层层?(?=线下|现象|其中|[，,。]|$)/gu,'$1和脱层')
    .replace(/(开裂|起鼓|脱层)次?线下(?=其中)/gu,'$1现象')
    .replace(/(明显的?|有明显的?|[一二三四五六七八九十两0-9]处有)水[质字](?=施工缝|后浇带|管根|止水带|局部|其中|附近|建议|[，,。；;]|$)/gu,'$1水渍')
    .replace(/(施工缝|后浇带|管根|止水带)附附近/gu,'$1附近')
    .replace(/(附近|周围|两侧|周边)[站在]未(?=发现|见)/gu,'$1暂未')
    .replace(/(漏水|渗漏|渗水|积水)(?:间疑|见意|见翼|溅意|建议)(?:于|与|女|雨|予)?后(?=进一步|复查|再检查)/gu,'$1建议雨后')
    .replace(/(渗水|漏水|渗漏)其实(?=[一二三四五六七八九十两0-9]+处)/gu,'$1')
    .replace(/(封堵不密实|封堵不严|明显水渍)(?=局部)/gu,'$1，')
    .replace(/(开裂|起鼓|脱层|破损|翘边|空鼓)(?=起鼓|开裂|空鼓|破损|脱层|翘边)/gu,'$1、')
    .replace(/(现象|开裂|起鼓|脱层|破损|渗漏|渗水|水渍)(?=其中)/gu,'$1，')
    .replace(/(漏水|渗水|渗漏|水渍|积水)(?=[一二三四五六七八九十两0-9]+处(?:有|存在|疑似|发现|可能|未))/gu,'$1，')
    .replace(/(水渍|渗水|漏水|渗漏|积水)(?=施工缝|后浇带|管根|止水带|建议)/gu,'$1，')
}
function unclearSpeech(raw) {
  const notes=[]
  if(/其骨盒|起骨和|待核对/u.test(raw)) notes.push('请核对缺陷词，可在问题描述下方选词。')
  if (/不密布|安指防水|墙数穿墙/u.test(raw))
    notes.push('请确认封堵情况和涂膜材料，原文不足以判断是否为聚氨酯。')
  if (/奇[和合]|裂其[和合]/u.test(raw)) notes.push('请确认是否提到了起鼓。')
  if (/([一二三四五六七八九两])\1+处|吧处/u.test(raw)) notes.push('处数可能重复或听错，请手动核实。')
  if (/吴(?:起鼓|漏水|渗水|开裂)|(?:也没|未发现有|未发现|暂未|也没有|疑似)[。！]?$/u.test(raw))
    notes.push('否定词或句尾可能缺失，请核实后补全。')
  return notes.join('')
}
function speechReview(raw) {
  const warnings=[]
  if (/(?:部队|跟政委|更认为|更正为|不对|改为|改成|说错了|[副福傅富]尔?[一二三四]?[城层])/u.test(raw))
    warnings.push('请核对更正后的楼层和方位')
  const uncertain=unclearSpeech(raw)
  if (uncertain) warnings.push(uncertain.replace(/。$/u,''))
  if (/[一二三四五六七八九十两0-9]处|疑似|暂未|未发现|未见|水[质字]/u.test(raw))
    warnings.push('请核对数量、疑似和否定表述')
  return warnings.join('。')
}
function parseSpeech(transcript) {
  const fields=parseBatchFields(engineeringText(transcript))
  if(fields.description) fields.description=engineeringIssue(fields.description)
  return fields
}

// Single-field dictation never overwrites the other four fields.
function oneField(raw,key) {
  const s=normalize(engineeringText(raw))
  const fields=parseSpeech(raw)
  if(key==='source') return fields.source || (/^(?:来自|来源是?)?(?:网络|网图|网上|互联网)/u.test(s)?'网络':'')
  if(key==='description') return engineeringIssue(clean(s.replace(/^(?:问题描述|问题是|描述)/u,'')))
  if(key==='part') return clean(s.replace(/^(?:拍摄部位|照片部位|拍摄位置|部位|位置)/u,''))
  if(key==='structure') return clean(s.replace(/^(?:结构类型|结构形式|结构)/u,''))
  if(key==='uploader') return fields.uploader || clean(s.replace(/^(?:我叫|我是|上传人)/u,''))
  return ''
}
function reviewOptions(description) {
  const cases=[
    [/【私字待核对】/u,['湿渍','水渍']],
    [/封堵密实度待核对/u,['封堵密实','封堵不密实']],
    [/(?:封堵不密布安指|封堵不密实局部安指)(?=防水涂膜)/u,['封堵不密实，局部聚氨酯','封堵不密实，局部']],
    [/(?:其骨盒|起骨和|奇和)(?=脱层)/u,['起鼓和','空鼓和']],
    [/(?:污免)(?=卷材|防水)/u,['屋面']],
    [/吴(?=起鼓|渗水|漏水|开裂)/u,['无','有']],
    [/([一二三四五六七八九两])\1+处/u,[]],
    [/吧处/u,['八处']],
    [/待核对/u,[]]
  ]
  for (const [re,choices] of cases) {
    const hit=description.match(re)
    if(hit) return {text:hit[0],start:hit.index,choices:choices.length||!hit[1]?choices:[hit[1]+'处']}
  }
  return null
}

export {parseSpeech,oneField,reviewOptions}

// Match each finding in full, so a normal clause cannot hide a defect.
const passing=/^(?:(?:本次|现场|目前|当前|经检查|经复查|经现场检查|检查结果|检查结论|问题描述|判定|结论)(?:为|是)?[:：]?)?(?:(?:(?:施工|施工质量|工程质量|质量|做法|防水|防水工程|验收|检查|检测|复查|检验|全部|均|完全|一切|情况|状态|表现|外观|结果)){0,3}(?:合格(?:做法|项|品|无问题|无缺陷|无异常)?|正常|良好|完好(?:无损)?|达标|通过|符合(?:设计|质量|验收|施工|防水|技术|相关|国家|行业|规范|标准|及|和){0,6}(?:标准|规范|要求))|(?:暂时|暂|尚|均)?(?:无|没有|未见|未发现|没有发现|未观察到|未出现|不存在|未检出|没发现|没见|没)(?:(?:任何|明显的?|其他|质量|明显质量|施工质量|防水)?(?:异常|问题|缺陷|不良|质量问题|质量缺陷|隐患|渗漏水?|漏水|渗水|水渍|湿渍|裂缝|开裂|脱层|起鼓|空鼓|积水|破损|不合格项|异常情况)(?:现象|情况|问题)?)?|(?:螺杆洞|穿墙螺杆洞|孔洞)?封堵(?:密实|严密|完好|合格)|不渗不漏|不渗漏|不漏水|不渗水|未渗漏|未漏水|未渗水|无异常|无问题合格|无缺陷合格|合格无渗漏|良好无异常|OK|PASS)$/iu
export function defaultLabel(description='') {
  const clauses=description.replace(/[\t \u3000]+/gu,'').split(/[，,、。；;！!.\r\n]+|并且|且/u)
  return clauses.some(c=>c && !passing.test(c))?'缺陷':'合格'
}
