// Same central region, Laplacian and separable binomial filter as Quality.java.
function laplacian(src, n) {
  let total = 0
  for (let y=1; y<n-1; y++) {
    for (let x=1; x<n-1; x++) {
      const i = y*n+x
      total += Math.abs(2*(src[i-n-1]+src[i-n+1]+src[i+n-1]+src[i+n+1])-8*src[i])
    }
  }
  return total/((n-2)**2)
}

function blur(input, output, n, vertical) {
  const weights = [1,6,15,20,15,6,1]
  for (let y=0; y<n; y++) {
    for (let x=0; x<n; x++) {
      let value = 0
      for (let k=-3; k<=3; k++) {
        const p = Math.max(0,Math.min(n-1,(vertical ? y : x)+k))
        value += weights[k+3]*input[vertical ? p*n+x : y*n+p]
      }
      output[y*n+x] = value/64
    }
  }
}

export function measure(source, preview=false, zoom=1) {
  const width = source.videoWidth || source.naturalWidth
  const height = source.videoHeight || source.naturalHeight
  const longSide = Math.max(width,height)
  const region = Math.min(width,height)*0.55/zoom
  const n = Math.max(4,Math.round(region*(preview ? Math.min(1,960*zoom/longSide) : 1600/longSide)))
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(source,(width-region)/2,(height-region)/2,region,region,0,0,n,n)
  const pixels = ctx.getImageData(0,0,n,n).data
  canvas.width = canvas.height = 1
  const roi = new Float32Array(n*n)
  const temp = new Float32Array(n*n)
  let sum=0, over=0, under=0
  for (let i=0; i<roi.length; i++) {
    const pos = i*4
    const v = .299*pixels[pos]+.587*pixels[pos+1]+.114*pixels[pos+2]
    roi[i] = v
    sum += v
    if (v>250) over++
    if (v<12) under++
  }
  const detail = laplacian(roi,n)
  blur(roi,temp,n,false)
  blur(temp,roi,n,true)
  return {longSide, detail, focus:detail/(laplacian(roi,n)+1e-6), luma:sum/roi.length,
    over:over*100/roi.length, under:under*100/roi.length}
}

export function problems(q, preview=false) {
  const issues = []
  if (!preview && q.longSide<1600) issues.push('长边 '+q.longSide+' px，需至少 1600 px')
  if (q.focus<2.5) issues.push(q.detail<12 ? '靠近洞口，让边缘入镜' : '对焦不足，请重新对焦')
  if (q.luma<55 || q.under>24) issues.push('画面偏暗，请补光')
  if (q.luma>200 || q.over>4.5) issues.push('画面过亮，请避开反光')
  return issues
}

export const summary = q => '对焦 '+q.focus.toFixed(2)+'　亮度 '+Math.round(q.luma)+'　过曝 '+q.over.toFixed(1)+'%'

export function jpeg(source,width,height,zoom=1) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw Error('照片过大，请降低相机分辨率后重试')
  if (zoom===1) ctx.drawImage(source,0,0,width,height)
  else {
    const w=source.videoWidth/zoom, h=source.videoHeight/zoom
    ctx.drawImage(source,(source.videoWidth-w)/2,(source.videoHeight-h)/2,w,h,0,0,width,height)
  }
  return new Promise((resolve,reject) => canvas.toBlob(blob => {
    canvas.width = canvas.height = 1
    if (blob) resolve(blob)
    else reject(Error('照片处理失败，请重拍'))
  }, 'image/jpeg', .94))
}
