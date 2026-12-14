import {draw,fmt,region} from './map.js'
const $=s=>document.querySelector(s)
let data, key='', pending
const demo=location.port==='7619'
const notice=s=>$('#status').textContent=(demo?'演示数据 · ':'')+s
function rows(container,items){
  container.className='rows'
  container.textContent=items.length?'':'暂无记录'
  for(const {name,n} of items){
    const row=document.createElement('div')
    row.style.setProperty('--w',100*n/items[0].n+'%')
    const value=document.createElement('b')
    value.textContent=fmt(n)
    row.append(name,value)
    container.append(row)
  }
}
function trend(){
  const days=Number($('#period').value)
  const today=Math.floor((Date.now()/1000+28800)/86400)
  const first=days?today-days+1:Math.floor(((data.totals[0].since||Date.now()/1000)+28800)/86400)
  const records=new Map(data.trend.map(r=>[r.date,r]))
  const points=Array.from({length:today-first+1},(_,i)=>{
    const date=new Date((first+i)*86400000).toISOString().slice(0,10)
    return records.get(date)||{date,pv:0,uv:0}
  })
  const max=Math.max(2,...points.map(p=>p.pv))
  const x=i=>points.length===1?460:48+820*i/(points.length-1)
  const y=v=>159-v*140/max
  let svg='<svg viewBox="0 0 908 190" font-size="11" fill="#547085">'
  for(const v of [0,Math.round(max/2),max]) svg+='<text x="0" y="'+(y(v)+4)+'">'+v+'</text><path stroke="#dce7ef" d="M45 '+y(v)+'h830"/>'
  for(const k of ['pv','uv']){
    const c=k==='pv'?'#1f5275':'#c23535'
    svg+='<polyline fill="none" stroke="'+c+'" stroke-width="2" points="'+points.map((p,i)=>x(i)+','+y(p[k])).join(' ')+'"/>'
    points.forEach((p,i)=>{
      if(points.length<95) svg+='<circle cx="'+x(i)+'" cy="'+y(p[k])+'" r="3" fill="'+c+'"/>'
      if(k==='uv' && i%Math.ceil(points.length/9)===0) svg+='<text text-anchor="middle" x="'+x(i)+'" y="181">'+p.date.slice(5)+'</text>'
    })
  }
  points.forEach((p,i)=>{
    const width=820/Math.max(1,points.length-1)
    svg+='<rect fill="transparent" x="'+(x(i)-width/2)+'" width="'+width+'" height="165"><title>'+p.date+' · PV '+p.pv+' · UV '+p.uv+'</title></rect>'
  })
  $('#trend').innerHTML=svg+'</svg>'
}
function render(){
  const {pv,uv,countries}=data.totals[0],{active,duration,depth,engaged}=data.live[0]
  $('#metrics').innerHTML=Object.entries({'浏览量':fmt(pv),'独立访客':fmt(uv),'国家与地区':countries,'活跃访客':active,'点击访客':engaged,'平均阅读':(duration||0)+'s','平均滚动':(depth||0)+'%'}).map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')
  $('#live').onchange=()=>{ draw($('.chart'),$('#live').selectedIndex?data.recent:data.dots); if($('#live').selectedIndex) refreshLive() }
  draw($('.chart'),$('#live').selectedIndex?data.recent:data.dots)
  rows($('#regions'),data.countries.map(r=>({...r,name:region(r.name)})))
  trend()
  $('tbody').replaceChildren()
  for(const r of data.channels){
    const tr=$('tbody').insertRow()
    for(const v of [r.source,r.medium,r.campaign,r.pv,r.uv,r.clicks,r.cv,(100*r.engaged/r.uv).toFixed(1)+'%']) tr.insertCell().textContent=v===''?'—':v
  }
  $('#ranks').replaceChildren()
  for(const [k,title] of Object.entries({targets:'链接点击',placements:'页面位置与点击',attribution:'渠道与点击',city:'城市',region:'地区',ref:'引荐域名',device:'设备',browser:'浏览器',os:'操作系统',source:'来源',medium:'媒介',campaign:'活动',content:'推广内容',term:'关键词'})){
    const box=document.createElement('div')
    box.innerHTML='<h2>'+title+'</h2><div></div>'
    rows(box.lastChild,data[k])
    $('#ranks').append(box)
  }
  const heat=$('#heat')
  heat.innerHTML='<span></span>'+Array.from({length:24},(_,i)=>'<span>'+i+'</span>').join('')
  const peak=Math.max(1,...data.heat.map(r=>r.n))
  for(let d=1;d<=7;d++){
    const day='日一二三四五六'[d%7]
    heat.insertAdjacentHTML('beforeend','<span>周'+day+'</span>')
    for(let h=0;h<24;h++){
      const n=data.heat.find(r=>+r.weekday===d%7 && +r.hour===h)?.n||0
      const cell=document.createElement('i')
      cell.style.background='rgba(27,84,121,'+(.05+.95*n/peak)+')'
      cell.title='周'+day+' '+h+' 时 · '+n+' 次浏览'
      heat.append(cell)
    }
  }
}
async function load(){
  pending?.abort()
  pending=new AbortController()
  notice('加载中…')
  try{
    const res=await fetch('/api/private?days='+$('#period').value,{headers:key?{Authorization:'Bearer '+key}:{},signal:pending.signal})
    if(res.status===401){
      $('#login').hidden=false
      $('#dash').hidden=true
      notice(key?'密钥无效':'请登录')
      key=''
      return
    }
    if(!res.ok)throw Error()
    data=await res.json()
    $('#login').hidden=true
    $('#dash').hidden=false
    render()
    notice('更新于 '+new Date().toLocaleTimeString())
  }catch(e){if(e.name!=='AbortError')notice('加载失败，请刷新重试')}
}
$('#login').onsubmit=e=>{e.preventDefault();key=$('#login input').value.trim();e.target.reset();load()}
$('#logout').onclick=()=>location.reload()
$('#refresh').onclick=$('#period').onchange=load
function save(contents,ext){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([contents]))
  a.download='visitors-'+$('#period').value+'d.'+ext
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('#save').onclick=()=>save(JSON.stringify(data,null,2),'json')
$('#csv').onclick=()=>{
  const columns=['source','medium','campaign','pv','uv','clicks','cv','engaged']
  const quote=v=>'"'+String(v).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"'
  save('\ufeff'+[columns,...data.channels.map(r=>columns.map(k=>r[k]))].map(row=>row.map(quote).join(',')).join('\r\n'),'csv')
}
const form=$('#utm')
const presets=[['x','social','profile'],['zhihu','social','profile'],['github','referral','readme'],['wechat','social','article'],['linkedin','social','profile'],['substack','newsletter','post'],['email','email','signature'],['conference','qr','slide'],['','','']]
form.oninput=()=>{
  const url=new URL('https://warren618.github.io/')
  for(const [k,v] of new FormData(form)) if(k!=='preset' && v.trim()) url.searchParams.set('utm_'+k,v.trim().slice(0,80))
  $('output').textContent=url.href
  $('#utm button').textContent='复制链接'
}
form.preset.onchange=()=>{
  ;[form.source.value,form.medium.value,form.content.value]=presets[form.preset.selectedIndex]
  form.oninput()
}
form.onsubmit=async e=>{
  e.preventDefault()
  try{await navigator.clipboard.writeText($('output').textContent);$('#utm button').textContent='已复制'}
  catch{notice('请手动复制生成的链接')}
}
form.preset.onchange()
load()

async function refreshLive(){
  if(document.hidden || !data || $('#dash').hidden || !$('#live').selectedIndex) return
  try{
    const res=await fetch('/api/live',{headers:key?{Authorization:'Bearer '+key}:{}})
    if(!res.ok) throw Error()
    const {active,recent}=await res.json()
    if(!$('#live').selectedIndex) return
    data.recent=recent
    data.live[0].active=active
    $('#metrics div:nth-child(4) b').textContent=active
    draw($('.chart'),recent)
    notice('实时地图更新于 '+new Date().toLocaleTimeString())
  }catch{notice('实时更新失败，请刷新重试')}
}
setInterval(refreshLive,30000)
