import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {local} from './local.js'
import worker from './worker.js'

const env=local()
const demo=process.argv.includes('--demo')
const port=demo?7619:7618
if(demo){
  const cities=[
    ['HK','Hong Kong',22,114],['SG','Singapore',2,104],['US','San Francisco',38,-122],['GB','London',52,0],
    ['CN','Beijing',40,116],['CN','Shanghai',32,122],['JP','Tokyo',36,140],['US','Boston',42,-72],
    ['CA','Toronto',44,-80],['AU','Sydney',-34,152],['DE','Berlin',52,14],['FR','Paris',48,2],
    ['BR','São Paulo',-24,-46],['ZA','Cape Town',-34,18],['IN','Delhi',28,78],['KR','Seoul',38,126],
    ['US','Seattle',48,-122],['TW','Taipei',26,122],['NZ','Auckland',-36,174],['CH','Zurich',48,8],
    ['ES','Madrid',40,-4],['AE','Dubai',26,56],['MX','Mexico City',20,-100],['EG','Cairo',30,32],
    ['TH','Bangkok',14,100],['ID','Jakarta',-6,106],['CL','Santiago',-34,-70],['KE','Nairobi',-2,36]
  ]
  const add=env.DB.sql.prepare('INSERT INTO views VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
  const click=env.DB.sql.prepare('INSERT INTO clicks VALUES(?,?,?,?)')
  for(let i=0;i<1900;i++){
    const [country,city,lat,lon]=cities[Math.floor(Math.random()**2*cities.length)]
    const ts=Math.floor(Date.now()/1000-(i<5?0:Math.random()**1.35*2592000))
    const src=['github','x','wechat','Direct','google.com'][i%5]
    add.run(String(i),ts,String(i%1294),country,city,city,lat,lon,src,src,i%2?'social':'referral','homepage','profile','','Desktop',i%3?'Chrome':'Safari','macOS',i%166,i%101)
    if(i%3===0) click.run(String(i),['CV · PDF','Vibe-Trading','Google Scholar','AGX'][i%4],'Profile',ts)
  }
}
createServer(async(req,res)=>{
  try{
    if(req.headers.host!=='127.0.0.1:'+port) {res.writeHead(403).end();return}
    const url=new URL(req.url,'http://'+req.headers.host)
    let path=url.pathname
    if(path.startsWith('/api/')){
      const request=new Request(url,{method:req.method,headers:req.headers,body:req.method==='POST'?req:undefined,duplex:'half'})
      const reply=await worker.fetch(request,env)
      res.writeHead(reply.status,Object.fromEntries(reply.headers)).end(await reply.text())
      return
    }
    if(path.endsWith('/'))path+='index.html'
    if(!/^\/(index.html|style.css|files\/Haozhe_Wu_CV.pdf|(?:stats|images|admin)\/[\w.-]+\.(?:html|js|css|png|jpg|svg|webp))$/.test(path)){res.writeHead(404).end();return}
    const file=path.startsWith('/admin/')?'dist/'+path.slice(7):'..'+path
    const mime={html:'text/html',css:'text/css',js:'text/javascript',svg:'image/svg+xml',png:'image/png',jpg:'image/jpeg',webp:'image/webp',pdf:'application/pdf'}
    let body=readFileSync(file)
    if(demo && path.endsWith('.html'))body=body.toString().replace('<body>','<body><div style="position:fixed;top:0;right:0;background:#942323;color:white;padding:4px 12px;z-index:10">Demo data</div>').replace('<h1>Visitors','<h1>Demo · Visitors')
    res.setHeader('Content-Type',mime[file.split('.').pop()])
    res.end(body)
  }catch(e){console.error(e.message);res.writeHead(500).end()}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))
