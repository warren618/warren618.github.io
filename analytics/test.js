import {test} from 'node:test'
import assert from 'node:assert/strict'
import {local} from './local.js'
import worker from './worker.js'
import {report} from './report.js'
const origin='https://warren618.github.io'
function fixture(){
  const env={...local(),LOCAL:false,ADMIN_KEY:crypto.randomUUID()}
  const send=async(event,headers={})=>{
    const req=new Request('https://test.invalid/api/collect',{method:'POST',headers:{origin,'user-agent':'Mac OS Chrome','CF-Connecting-IP':'192.0.2.4',...headers},body:JSON.stringify(event)})
    req.cf={country:'SG',city:'Singapore',latitude:'1.36',longitude:'103.85'}
    return worker.fetch(req,env)
  }
  return {env,send}
}
test('public grid, attribution, UV, idempotence and private reports',async()=>{
  const {env,send}=fixture()
  const view={id:crypto.randomUUID(),type:'view',source:'github',medium:'referral',campaign:'homepage',content:'readme'}
  for(const event of [view,view,{...view,id:crypto.randomUUID()},{id:view.id,type:'click',target:'CV · PDF',section:'Profile'},{id:view.id,type:'read',depth:83,seconds:72}]) assert.equal((await send(event)).status,204)
  const pub=await report(env.DB,0,false)
  assert.equal(pub.totals[0].pv,2)
  assert.equal(pub.totals[0].uv,1)
  assert.equal(pub.dots[0].lat,2)
  assert.equal(pub.dots[0].lon,104)
  assert.equal(pub.dots[0].n,2)
  assert.doesNotMatch(JSON.stringify(pub),/Singapore|github|readme|192\.0/)
  for(const path of ['private?days=30','live']){
    const url='https://test.invalid/api/'+path
    assert.equal((await worker.fetch(new Request(url),env)).status,401)
    const res=await worker.fetch(new Request(url,{headers:{authorization:'Bearer '+env.ADMIN_KEY}}),env)
    assert.equal(res.status,200)
    const data=await res.json()
    if(path==='live')assert.equal(data.active,1)
    else{
      assert.equal(data.channels[0].cv,1)
      assert.equal(data.channels[0].source,'github')
      assert.equal(data.live[0].duration,36)
      assert.equal(data.live[0].engaged,1)
      assert.equal(data.city[0].name,'Singapore')
    }
  }
})
test('reject foreign origins, bots, opt-outs and invalid events',async()=>{
  const {env,send}=fixture()
  const view={id:crypto.randomUUID(),type:'view'}
  assert.equal((await send(view,{origin:'https://other.invalid'})).status,403)
  for(const headers of [{dnt:'1'},{'sec-gpc':'1'},{'user-agent':'Googlebot'}]) await send(view,headers)
  await send({...view,id:'bad'})
  assert.equal((await report(env.DB,0,false)).totals[0].pv,0)
})
