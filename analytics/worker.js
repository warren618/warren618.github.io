import {report} from './report.js'

const clean = value => typeof value === 'string' ? value.replace(/[^\p{L}\p{N}_. /·#:+→-]/gu,'').trim().slice(0,80) : ''
const detect = (ua, pairs, fallback='Other') => pairs.find(([pattern])=>pattern.test(ua))?.[1] || fallback
const grid = n => Number.isFinite(parseFloat(n)) ? Math.round(Number(n)/2)*2 : null

async function record(req,env) {
  const ua = req.headers.get('user-agent') || ''
  if (!ua || /bot|crawl|spider|preview|Headless|slurp|facebookexternalhit/i.test(ua) ||
      req.headers.get('DNT')==='1' || req.headers.get('Sec-GPC')==='1') return
  if (+req.headers.get('content-length')>2500) return
  const raw = await req.text()
  if (raw.length>2500) return
  const event = JSON.parse(raw)
  const {id,type} = event
  if (typeof id!=='string' || !/^[a-f0-9-]{36}$/.test(id)) return
  const now = Math.floor(Date.now()/1000)
  const ip = req.headers.get('CF-Connecting-IP') || 'local'
  const key = await crypto.subtle.importKey('raw',new TextEncoder().encode(env.HASH_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  const signature = await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(ip+'|'+ua))
  const visitor = Array.from(new Uint8Array(signature).slice(0,16),n=>n.toString(16).padStart(2,'0')).join('')
  if (type==='view') {
    const cf = env.LOCAL ? {} : req.cf || {}
    const device = detect(ua,[[/iPad|Tablet|Android(?!.*Mobile)/i,'Tablet'],[/Mobi|iPhone/i,'Mobile']],'Desktop')
    const browser = detect(ua,[[/MicroMessenger/,'WeChat'],[/Edg/,'Edge'],[/Firefox|FxiOS/,'Firefox'],[/OPR/,'Opera'],[/Chrome|CriOS/,'Chrome'],[/Safari/,'Safari']])
    const os = detect(ua,[[/iPhone|iPad/,'iOS'],[/Android/,'Android'],[/Windows/,'Windows'],[/Mac OS/,'macOS'],[/Linux/,'Linux']])
    const ref = clean(event.ref) || 'Direct'
    await env.DB.prepare(`INSERT OR IGNORE INTO views
      (id,ts,visitor,country,region,city,lat,lon,ref,source,medium,campaign,content,term,device,browser,os)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).bind(id,now,visitor,cf.country || null,
      cf.region || '',cf.city || '',grid(cf.latitude),grid(cf.longitude),ref,clean(event.source)||ref,
      ...['medium','campaign','content','term'].map(k=>clean(event[k])),device,browser,os).run()
  } else if (type==='click' && clean(event.target)) {
    await env.DB.prepare(`INSERT INTO clicks SELECT id,?,?,? FROM views WHERE id=? AND visitor=?
      AND (SELECT count(*) FROM clicks WHERE view_id=?)<100`).bind(clean(event.target),clean(event.section),now,id,visitor,id).run()
  } else if (type==='read') {
    const clamp = (v,max)=>Math.max(0,Math.min(max,parseInt(v)||0))
    await env.DB.prepare('UPDATE views SET seconds=max(seconds,?),depth=max(depth,?) WHERE id=? AND visitor=?')
      .bind(clamp(event.seconds,86400),clamp(event.depth,100),id,visitor).run()
  }
}

export default {
  async fetch(req,env,ctx) {
    const url = new URL(req.url)
    const path = url.pathname
    const origin = req.headers.get('origin')
    const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
    if (origin && origin!==url.origin && origin!=='https://warren618.github.io') return new Response(null,{status:403})
    if (path==='/api/collect' && req.method==='POST') {
      if (!origin || !env.HASH_KEY) return new Response(null,{status:403})
      try { await record(req,env) } catch(e) {
        if(e instanceof SyntaxError) return new Response(null,{status:400})
        throw e
      }
      return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':origin}})
    }
    const admin = path==='/api/private' || path==='/api/live'
    if (req.method!=='GET' || (!admin && path!=='/api/public')) return new Response(null,{status:404})
    if (admin && !(env.LOCAL && ['127.0.0.1','localhost'].includes(url.hostname)) &&
        (!env.ADMIN_KEY || req.headers.get('Authorization')!=='Bearer '+env.ADMIN_KEY))
      return new Response(null,{status:401,headers})
    if (path==='/api/live') {
      const start = Math.floor(Date.now()/1000)-300
      const [active,recent] = await env.DB.batch([
        env.DB.prepare('SELECT count(distinct visitor) n FROM views WHERE ts>=?').bind(start),
        env.DB.prepare('SELECT lat,lon,country,count(*) n FROM views WHERE ts>=? AND lat IS NOT NULL AND lon IS NOT NULL GROUP BY lat,lon,country').bind(start)
      ])
      return Response.json({active:active.results[0].n,recent:recent.results},{headers})
    }
    const days = Number(url.searchParams.get('days')||'0')
    if (!(admin?[0,1,7,30,90,365]:[0]).includes(days)) return new Response(null,{status:400})
    if (!admin) {
      headers['Access-Control-Allow-Origin']='*'
      headers['Cache-Control']='public,max-age=60'
      if(!env.LOCAL) {
        const key = new Request(url.origin+'/api/public?days='+days)
        const cached = await caches.default.match(key)
        if(cached) return cached
        const res = Response.json(await report(env.DB,days,false),{headers})
        ctx.waitUntil(caches.default.put(key,res.clone()))
        return res
      }
    }
    return Response.json(await report(env.DB,days,admin),{headers})
  }
}
