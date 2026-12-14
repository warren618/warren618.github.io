export const fmt = n=>Number(n).toLocaleString('en-US')
const names = new Intl.DisplayNames(['en'],{type:'region'})
export function region(code){
  return /^[A-Z]{2}$/.test(code) ? names.of(code) : 'Unknown'
}
export function draw(el,dots){
  el.innerHTML='<svg viewBox="0 0 1080 450" role="img" aria-label="Visits by approximate location"></svg><span class="key"><i style="width:5px;height:5px"></i>1 <i style="width:9px;height:9px"></i>10 <i style="width:14px;height:14px"></i>100+ views</span>'
  const svg=el.firstChild
  for(const {lat,lon,n,country} of dots){
    const circle=document.createElementNS(svg.namespaceURI,'circle')
    circle.setAttribute('cx',Math.min(1076,Math.max(4,(180+lon)*3)))
    circle.setAttribute('cy',Math.min(446,(90-lat)*3))
    circle.setAttribute('r',3.5+Math.min(6.5,Math.log10(n)*3.25))
    const title=document.createElementNS(svg.namespaceURI,'title')
    title.textContent=region(country)+' · '+fmt(n)+' views'
    circle.append(title)
    svg.append(circle)
  }
}
