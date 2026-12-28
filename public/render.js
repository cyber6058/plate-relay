// All SVG geometry is generated locally from the active, validated stack.
const colors = ['#f4ce42','#57a7ff','#39d8a0','#fa7567','#f9fbff','#ba9cf4','#9cacc5','#f39c54']
export function paint(w,u) {
  const kg = {25:3,20:1,15:0,10:2,5:4,2.5:5,1.25:6,0.5:7}
  const lb = {55:3,45:1,35:0,25:2,10:4,5:5,2.5:6,1.25:7}
  return colors[(u==='kg'?kg:lb)[w] ?? Math.round(w*997)%colors.length]
}

export function barbell(step,unit) {
  const stack=step.after
  const extras=step.add.length
  const bar = '<defs>'+
    '<linearGradient id="steel" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#8e9fb6"/><stop offset=".23" stop-color="#fff"/><stop offset=".44" stop-color="#c3d4e4"/><stop offset=".71" stop-color="#7886a1"/><stop offset=".88" stop-color="#45516c"/><stop offset="1" stop-color="#c5d3ed"/></linearGradient>'+
    '<linearGradient id="rubber" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".6"/><stop offset=".19" stop-color="#fff" stop-opacity=".02"/><stop offset=".45" stop-color="#000" stop-opacity=".03"/><stop offset=".9" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity=".44"/></linearGradient>'+
    '<pattern id="grip" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 0l6 6m0-6L0 6" stroke="#38455d" stroke-width=".8" opacity=".5"/></pattern>'+
    '<radialGradient id="shade"><stop stop-color="#030a17" stop-opacity=".66"/><stop offset="1" stop-color="#030a17" stop-opacity="0"/></radialGradient>'+
    '</defs><ellipse cx="300" cy="156" rx="289" ry="9" fill="url(#shade)"/>'+
    '<rect x="172" y="76" width="256" height="14" rx="2" fill="url(#steel)"/>'+
    '<path d="M208 76h60v14h-60zm124 0h60v14h-60z" fill="url(#grip)"/>'+
    '<path d="M236 76v14m128-14v14" stroke="#bbc8d9" stroke-width="5"/>'
  let pieces=''
  const d=Math.min(38,122/Math.max(stack.length,1))
  for (const dir of [-1,1]) {
    pieces+='<g transform="translate(300 83) scale('+dir+' 1)">'+
      '<rect x="123" y="-26" width="16" height="52" rx="3" fill="url(#steel)"/>'+
      '<rect x="136" y="-13" width="150" height="26" rx="3" fill="url(#steel)"/>'+
      '<path d="M277-13v26m4-26v26" stroke="#53617e" stroke-width="2"/>'
    for (let i=0;i<stack.length;i++) {
      const w=stack[i]
      const radius=Math.min(72,Math.round(29+10*Math.sqrt(w*(unit==='kg'?1:.454))))
      const x=142+i*d
      const color=paint(w,unit)
      const width=d-1.3
      const rx=Math.min(6,width*.15)
      pieces+='<g transform="translate('+x+' 0)"><rect x="0" y="-'+radius+'" width="'+width+'" height="'+(2*radius)+'" rx="'+rx+'" fill="'+color+'" stroke="#101d30" stroke-width="1.2"/>'+
        '<rect x=".5" y="-'+radius+'" width="'+(width-1)+'" height="'+(radius*2)+'" rx="'+rx+'" fill="url(#rubber)"/>'+
        '<path d="M3 -'+(radius-4)+'v'+(2*radius-8)+'" stroke="white" stroke-opacity=".3" stroke-width="1.5"/>'+
        '<path d="M'+(width-3)+' -'+(radius-4)+'v'+(2*radius-8)+'" stroke="#061124" stroke-opacity=".35" stroke-width="2"/>'
      if(width>18) {
        pieces+='<text transform="scale('+dir+' 1)" x="'+(dir*width/2)+'" y="5" text-anchor="middle" fill="#101c32" font-size="'+Math.min(18,(width-8)*1.5/String(w).length)+'" font-family="Manrope, sans-serif" font-weight="800">'+w+'</text>'
      }
      if (i>=stack.length-extras && step.before.length) {
        pieces+='<path d="M'+(width/2)+' -'+(radius+4)+'l-5 -7h10z" fill="#e4ff60"/>'
      }
      pieces+='</g>'
    }
    pieces+='</g>'
  }
  return '<svg viewBox="0 0 600 174" xmlns="http://www.w3.org/2000/svg">'+bar+pieces+'</svg>'
}
