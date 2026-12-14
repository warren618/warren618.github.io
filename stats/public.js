import {api} from './config.js'
import {draw,fmt,region} from './map.js'
const chart=document.querySelector('.chart')
const summary=document.querySelector('#summary')
const list=document.querySelector('#countries')
draw(chart,[])
async function load(){
  try{
    const res=await fetch(api+'/api/public',{credentials:'omit',referrerPolicy:'no-referrer'})
    if(!res.ok) throw Error()
    const {dots,totals,countries}=await res.json()
    const {pv,uv,countries:count,since}=totals[0]
    draw(chart,dots)
    const metric=(n,singular,plural)=>'<strong>'+fmt(n)+'</strong> '+(n===1?singular:plural)
    summary.innerHTML=[metric(uv,'visitor','visitors'),metric(pv,'view','views'),
      metric(count,'country / region','countries / regions')].join(' &nbsp; · &nbsp; ')
    if(list){
      document.querySelector('#since').textContent=since?'Since '+new Date(since*1000).toLocaleDateString('en-GB',{month:'short',day:'numeric',year:'numeric'}):'No visits recorded yet'
      list.replaceChildren()
      for(const {name,n} of countries){
        const li=document.createElement('li')
        li.style.setProperty('--size',100*n/countries[0].n+'%')
        li.textContent=region(name)
        const value=document.createElement('b')
        value.textContent=fmt(n)
        li.append(value)
        list.append(li)
      }
    }
  } catch {summary.textContent='Visitor statistics temporarily unavailable.'}
}
if(list) {
  load()
  setInterval(()=>{if(!document.hidden) load()},60000)
}
else {
  const observer=new IntersectionObserver(entries=>{
    if(entries[0].isIntersecting){ observer.disconnect();load() }
  },{rootMargin:'400px'})
  observer.observe(chart)
}
