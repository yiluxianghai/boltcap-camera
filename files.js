import {labels,keys} from './batch.js?v=2.6.13'
const utf8 = new TextEncoder()
const encode = text => utf8.encode(text)
const hex = buffer => Array.from(new Uint8Array(buffer), b=>b.toString(16).padStart(2,'0')).join('')
const hash = async bytes => hex(await crypto.subtle.digest('SHA-256',bytes))
const legacyKeys = ['project','building','floor','axis','part','category','structure','stage','shooter']
const legacyLabels = {project:'项目名称',building:'楼栋',floor:'楼层',axis:'轴线',category:'项目类别',stage:'施工阶段',shooter:'拍摄人'}
export const shotName = mode => mode==='wide' ? '全景' : '特写'

function imageParts(data) {
  const content = [], headers = []
  const invalid = () => { throw Error('JPEG 格式异常，请换一张照片') }
  if (data[0]!==255 || data[1]!==216) invalid()
  let i = 2
  let insertAt = 0
  let scanned = false
  while (i+1<data.length) {
    if (data[i]!==255) invalid()
    const marker = data[i+1]
    if (marker===217) break
    const length = data[i+2]*256+data[i+3]
    let end = i+length+2
    if (!(length>=2 && end<=data.length)) invalid()
    if (marker===254 || (marker>=224 && marker<=239)) {
      if (!insertAt) {
        const text = new TextDecoder().decode(data.subarray(i+4,end))
        const old = marker===254 ? text.startsWith('WD1|') :
          marker===225 && text.startsWith('http://ns.adobe.com/xap/1.0/') && text.includes('http://dsh.local/ns/wd/1.0/')
        if (!old) headers.push(data.subarray(i,end))
      }
    } else {
      if (!insertAt) insertAt = i
      if (marker===218) {
        scanned = true
        while (end+1<data.length) {
          if (data[end]===255) {
            const next = data[end+1]
            if (next===0 || (next>=208 && next<=215)) {
              end += 2
              continue
            }
            if (next!==255) break
          }
          end++
        }
      }
      content.push(data.subarray(i,end))
    }
    i=end
  }
  if (!scanned || data[i+1]!==217) invalid()
  return {content,headers,insertAt}
}

function code(mac) {
  const alphabet='0123456789ABCDEFGHJKMNPQRSTVWXYZ'
  let value=0, bits=0, text=''
  for (const byte of new Uint8Array(mac,0,10)) {
    value=(value<<8)|byte
    bits+=8
    while (bits>=5) {
      bits-=5
      text+=alphabet[(value>>>bits)&31]
    }
  }
  return 'WD-'+text.match(/.{4}/g).join('-')
}

function segment(marker,text) {
  const body=encode(text)
  const size=body.length+2
  if (size>65535) throw Error('批次信息过长')
  return new Blob([new Uint8Array([255,marker,size>>8,size&255]),body])
}

function xml(value) {
  return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}

// Sign with the key created in this browser. Never publish the native app's shared secret.
export async function stamp(photo, row, signer) {
  const data = new Uint8Array(await photo.arrayBuffer())
  if (row.sha256 && row.sha256!==await hash(data)) throw Error('文件校验失败，已停止改签')
  const {content,headers,insertAt} = imageParts(data)
  const digest=await hash(await new Blob(content).arrayBuffer())
  const day=row.taken_at.slice(0,10).replaceAll('-','')
  const sn=signer.kid+'-'+day+'-'+row.seq.toString().padStart(6,'0')
  const record={v:1,kid:signer.kid,sn,digest,time:row.taken_at}
  const metadata=row.source ? keys : legacyKeys
  for (const k of [...metadata,'device','label','shot']) record[k]=row[k]
  const json=JSON.stringify(record,Object.keys(record).sort())
  const mac=await crypto.subtle.sign('HMAC', signer.key,encode(json))
  const uid=code(mac), sig=hex(mac)
  const fields=Object.entries(record).map(([k,v])=>'<wd:'+k+'>'+xml(v)+'</wd:'+k+'>').join('')
  const xmp='http://ns.adobe.com/xap/1.0/\0<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:wd="http://dsh.local/ns/wd/1.0/">'+fields+'</rdf:Description></rdf:RDF></x:xmpmeta>'
  const image=new Blob([data.subarray(0,2),...headers,segment(225,xmp),
    segment(254,'WD1|'+JSON.stringify({...record,uid,sig})),data.subarray(insertAt)],{type:'image/jpeg'})
  const sha256=await hash(await image.arrayBuffer())
  return {image,row:{...row,uid,sig,digest,sn,sha256,kid:signer.kid,quality:row.label,bytes:image.size}}
}

const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for (let i=0;i<8;i++) n=(n>>>1)^((n&1) ? 0xedb88320 : 0)
  return n
})

function crc32(data) {
  let crc=0xffffffff
  for (let i=0;i<data.length;i++) crc=(crc>>>8)^crcTable[(crc^data[i])&255]
  return (crc^0xffffffff)>>>0
}

function words(...values) {
  return new Uint8Array(values.flatMap(n=>[n&255,n>>>8&255]))
}
const number = n => words(n,n>>>16)

function csv(v) {
  let s=String(v??'')
  if (/^[=+@\-\t\r]/.test(s)) s="'"+s
  return '"'+s.replaceAll('"','""')+'"'
}

export async function pack(rows,read) {
  const parts=[], directory=[], lines=[]
  const columns=rows.some(r=>!r.source) ? {...labels,...legacyLabels} : rows.some(r=>r.project) ? {...labels,project:'项目名称'} : labels
  const table=[['文件名',...Object.values(columns),'拍摄时间','设备型号','做法','缺陷','全景或特写','点位序号','防伪码','序号','内容摘要','备注'].join(',')]
  let offset=0
  function add(path,body,bytes) {
    const name=encode(path)
    const size=number(bytes.length)
    const header=[words(20,2048,0,0,33),number(crc32(bytes)),size,size,words(name.length,0)]
    parts.push(number(0x04034b50),...header,name,body)
    directory.push(number(0x02014b50),words(20),...header,new Uint8Array(10),number(offset),name)
    offset+=30+name.length+bytes.length
    if (offset>0xffff0000) throw Error('请分批导出')
  }
  for (const row of rows) {
    const image=await read(row.id)
    const bytes=new Uint8Array(await image.arrayBuffer())
    if (await hash(bytes)!==row.sha256) throw Error('文件校验失败：'+row.file)
    const path='images/'+row.file
    add(path,image,bytes)
    const {id,selected, ...fields}=row
    lines.push(JSON.stringify({...fields,file:path}))
    table.push([row.file,...Object.keys(columns).map(k=>row[k]),row.taken_at,row.device,row.quality,
      row.defect,shotName(row.shot),row.point,row.uid,row.sn,row.digest.slice(0,16),row.note].map(csv).join(','))
  }
  for (const [name,body] of Object.entries({
    'metadata.csv':'\ufeff'+table.join('\r\n')+'\r\n',
    'manifest.jsonl':lines.join('\n')+'\n',
    '说明.txt':'螺杆洞拍摄（网页版）\nimages/ 为照片，metadata.csv 为批次数据，manifest.jsonl 含文件 SHA-256 和改码记录。\n网页版使用本机签码密钥。请直接传送 ZIP 以保留原文件。\n'
  })) {
    const bytes=encode(body)
    add(name,bytes,bytes)
  }
  const central=new Blob(directory)
  const count=rows.length+3
  if (count>=65535 || offset+central.size+22>=2**32) throw Error('请分批导出')
  const end=[number(0x06054b50),words(0,0,count,count),number(central.size),number(offset),words(0)]
  return new File([...parts,central,...end],'螺杆洞采集_'+rows[0].taken_at.slice(0,10)+'.zip',{type:'application/zip'})
}
