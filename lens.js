// Keep the preview, focus meter and JPEG on the same area of the sensor.
export function lens(video,slider,onChange) {
  const view=video.parentElement, box=view.parentElement
  let track, range, crop=1, actual=1, zoom=1, busy=false, pending, pinch
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
  function fit() {
    const w=video.videoWidth, h=video.videoHeight
    if (!w || !h) return
    const scale=Math.min(box.clientWidth/w,box.clientHeight/h)
    view.style.width=w*scale+'px'
    view.style.height=h*scale+'px'
  }
  new ResizeObserver(fit).observe(box)
  video.addEventListener('resize',fit)
  async function request(value) {
    if (!track) return
    pending=clamp(value,+slider.min,+slider.max)
    if(busy) return
    busy=true
    try {
      while(pending!=null && track) {
        const target=pending, current=track
        pending=null
        if(range) {
          const step=range.step||.01
          const hw=clamp(range.min+Math.floor((target-range.min)/step+1e-5)*step,range.min,range.max)
          if (Math.abs(hw-actual)>.001) {
            try { await current.applyConstraints({advanced:[{zoom:hw}]}) }
            catch { /* Some browsers expose a range but reject the request. */ }
            if(current!==track) continue
            actual=current.getSettings().zoom||1
          }
        }
        crop=Math.max(1,target/actual)
        zoom=crop*actual
        video.style.transform='scale('+crop+')'
        slider.value=zoom
        onChange()
      }
    } finally { busy=false }
  }
  slider.oninput=()=>request(+slider.value)
  function distance(e) {
    const [a,b]=e.touches
    return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)
  }
  view.addEventListener('touchstart',e=>{
    if(e.touches.length===2) pinch={gap:distance(e),start:zoom}
  })
  view.addEventListener('touchmove',e=>{
    if(e.touches.length!==2||!pinch?.gap) return
    e.preventDefault()
    request(pinch.start*distance(e)/pinch.gap)
  },{passive:false})
  for(const type of ['touchend','touchcancel']) view.addEventListener(type,()=>{pinch=null})
  const preset=shot=>{
    const wide=+slider.min
    return request(shot==='wide'?wide:wide<1?1:wide*2)
  }
  return {
    preset,
    attach(current,shot) {
      track=current
      const caps=track.getCapabilities?.()||{}
      range=caps.zoom?.max>caps.zoom?.min ? caps.zoom : null
      actual=range?track.getSettings().zoom||1:1
      const min=range?.min>0?range.min:1
      Object.assign(slider,{min,max:Math.max(2*min,Math.min(range?.max||3,10)),step:.05,hidden:false})
      fit()
      return preset(shot)
    },
    detach() {
      track=pending=pinch=null
      zoom=actual=crop=1
      video.style.transform=''
    },
    get scale(){return crop},
    get label(){return track?' · '+Number(zoom.toFixed(2))+'×':''},
    get busy(){return busy}
  }
}
