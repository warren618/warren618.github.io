import {api} from './config.js'

const id = crypto.randomUUID()
const utm = new URLSearchParams(location.search)
const ref = document.referrer && new URL(document.referrer).hostname
const fields = Object.fromEntries(['source','medium','campaign','content','term'].map(k=>[k,utm.get('utm_'+k)?.slice(0,80)]))
const send = (type, data) => fetch(api+'/api/collect',{
  method:'POST',body:JSON.stringify({id,type,...data}),keepalive:true,credentials:'omit',referrerPolicy:'no-referrer'
}).catch(()=>{})

function label(a) {
  const u = new URL(a.href)
  const path = u.pathname
  if(a.download) return 'CV · PDF'
  switch(u.hostname) {
    case 'github.com': return path==='/warren618'?'GitHub':(path.split('/')[2] || 'HKUDS') + (path.includes('/releases/')?' · '+path.split('/').pop():'')
    case 'agx.cool': return u.hash?'AGX · GameHub':'AGX'
    case 'arxiv.org': return 'arXiv · '+path.split('/').pop()+' · '+(path.includes('pdf')?'PDF':'Abstract')
    case 'mp.weixin.qq.com': return a.textContent.trim()
    case 'scholar.google.com': return 'Google Scholar'
    case 'x.com': return 'X'
    case 'www.zhihu.com': return 'Zhihu'
    case 'www.linkedin.com': return 'LinkedIn'
    case 'substack.com': return 'Substack'
    case 'modelscope.cn': return 'ModelScope DevCon'
    case 'www.cfasocietyhongkong.org': return 'CFA · FinTech'
    case 'www.xiaoyuzhoufm.com': return '42章经'
    case 'doi.org': return 'ASOC · DOI'
    case 'authors.elsevier.com': return 'ASOC · Share'
    case 'www.sciencedirect.com': return 'ASOC · ScienceDirect'
    default: return a.textContent.trim() || u.hostname
  }
}
function start(){
  const ready = send('view',{...fields,ref:ref===location.hostname?'Internal':ref})
  let section = 'Profile'
  for(const el of document.querySelectorAll('h2,a[href]')){
    if(el.closest('#news')) continue
    if(el.matches('h2')) section=el.textContent.trim()
    else el.dataset.area=el.closest('#news')?'News':el.closest('#profile')?'Profile':section
  }
  function click(e){
    const a=e.target.closest('a[href]')
    if(!a || (e.type==='auxclick' && e.button!==1)) return
    const article = a.closest('.writing li')
    const target = article ? article.querySelector('.title').textContent.trim() : label(a)
    const section = article ? ['Articles', article.dataset.topic, a.dataset.edition].join(' · ') : a.dataset.area
    ready.then(()=>send('click',{target,section}))
  }
  for(const type of ['click','auxclick']) document.addEventListener(type,click,true)
  let since=performance.now(),elapsed=0,depth=0,visible=!document.hidden
  function measure(){
    depth=Math.max(depth,Math.round(100*(scrollY+innerHeight)/document.documentElement.scrollHeight))
  }
  measure()
  addEventListener('scroll',measure,{passive:true})
  function flush(){
    if(!visible) return
    elapsed+=performance.now()-since
    since=performance.now()
    ready.then(()=>send('read',{depth,seconds:Math.round(elapsed/1000)}))
  }
  document.addEventListener('visibilitychange',()=>{
    flush()
    visible=!document.hidden
    since=performance.now()
  })
  addEventListener('pagehide',flush)
}
if(!navigator.globalPrivacyControl && navigator.doNotTrack!=='1' && !navigator.webdriver &&
   !location.search.includes('notrack=1')) start()
