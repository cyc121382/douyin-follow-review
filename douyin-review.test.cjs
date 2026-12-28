const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const read=file=>fs.readFileSync(__dirname+'/'+file,'utf8')
const manifest=JSON.parse(read('manifest.json'))
for(const f of [manifest.background.service_worker,...manifest.content_scripts.flatMap(o=>o.js)])new vm.Script(read(f))
const ctx={URL,location:{origin:'https://www.douyin.com',pathname:'/user/self'},window:{},XMLHttpRequest:class{},setTimeout:f=>f()}
ctx.chrome={runtime:{onMessage:{addListener(){}}}}
vm.createContext(ctx)
const now=Date.now(),id='MS4wLjAB123456789012',time=Math.floor(now/1000)-180*86400
const u={follow:1,fan:0,id,name:'测试',private:0,count:2}
const item={author:id,time,pin:0},p={items:[item],more:1}
vm.runInContext(read('guard.js')+read('rules.js')+read('panel.js').split('\nmount()')[0],ctx)
const {single,reasons,profile}=ctx
assert(single(u))
for(const bad of [{fan:1},{follow:2},{fan:undefined},{fan:null},{follow:0}])assert(!single({...u,...bad}))
assert.equal(reasons(u,p,'',time*1000+180*86400000)[0],'180天未更新')
assert.equal(reasons(u,p,'',time*1000+180*86400000-1).length,0)
for(const change of [{pin:1},{author:'other'},{time:0},{time:undefined}])assert(!reasons(u,{items:[{...item,...change}],more:1}).length)
assert(!reasons(u,{items:[item,{...item,time:time+86400}]}).length)
assert(!reasons({...u,private:1},p).length)
assert(!reasons({...u,count:0},null).length)
assert.equal(reasons({...u,count:0},{items:[],more:0})[0],'无作品')
assert.equal(reasons(u,null,'该账号已被禁言')[0],'禁言')
assert.equal(reasons(u,null,'该账号被禁止关注')[0],'禁止关注')
let clicks=0
const parent={innerText:'测试 粉丝 获赞 抖音号',contains:()=>true,isConnected:true}
const btn={innerText:'已关注',parentElement:parent,isConnected:true,closest:()=>null,getClientRects:()=>[1],click(){clicks++;this.innerText='关注'}}
ctx.location.pathname='/user/'+id
ctx.getComputedStyle=()=>({visibility:'visible'})
ctx.document={body:{innerText:'测试'},querySelector:()=>null,querySelectorAll:s=>s.startsWith('button')?[btn]:[]}
async function test(){
  const m={type:'act',data:{user:u,post:p},id,tags:['180天未更新']}
  await profile({...m,type:'inspect'})
  await profile({...m,id:'other'})
  await profile({...m,tags:['无作品']})
  await profile({...m,data:{user:{...u,fan:1},post:p}})
  ctx.document.body.innerText='互相关注'
  await profile(m)
  assert.equal(clicks,0)
  ctx.document.body.innerText='测试'
  assert((await profile(m)).done)
  assert.equal(clicks,1)
  assert((await profile({...m,data:{user:{...u,follow:0}}})).removed)
  assert((await profile(m)).listOnly)
  ctx.document.body.innerText='用户不存在'
  const gone=await profile({...m,data:{}})
  assert(gone.listOnly&&!gone.safe&&gone.tags.includes('用户不存在'))
  ctx.document.body.innerText='用户不存在\n安全验证'
  assert((await profile({...m,data:{}})).block)
  assert.equal(clicks,1)
  ctx.location.pathname='/user/self'
  ctx.window.fetch=async url=>({url,clone:()=>({json:async()=>({status_code:0,followings:[{sec_uid:id,nickname:'测试'}]})})})
  vm.runInContext(read('observe.js'),ctx)
  await ctx.window.fetch('https://www.douyin.com/aweme/v1/web/user/following/list/')
  await new Promise(setImmediate)
  assert.equal(ctx.window.__dyReviewRead1(null)[0].id,id)
  console.log('PASS: manifest, scripts, response parsing, filters, simulated button and mutual protection')
}
test().catch(e=>{console.error(e);process.exitCode=1})
