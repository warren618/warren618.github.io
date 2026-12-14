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
    summary.innerHTML='<strong>'+fmt(uv)+'</strong> visitors &nbsp; · &nbsp; <strong>'+fmt(pv)+'</strong> views &nbsp; · &nbsp; <strong>'+fmt(count)+'</strong> countries / regions'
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
if(list) load()
else {
  const observer=new IntersectionObserver(entries=>{
    if(entries[0].isIntersecting){ observer.disconnect();load() }
  },{rootMargin:'400px'})
  observer.observe(chart)
}
