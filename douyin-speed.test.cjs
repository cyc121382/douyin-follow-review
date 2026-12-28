const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const read=f=>fs.readFileSync(''+f+'.js','utf8')
const id='MS4wLjAB1234567890123',root='https://www.douyin.com/user/'
async function workerTest(kind){
  let url=root+id,updates=0,reloads=0,closed=0,acts=0
  let notify
  const delays=[],listener={addListener(f){notify=f}}
  const chrome={webRequest:{onErrorOccurred:listener,onCompleted:listener},runtime:{onMessage:{addListener(){}}},tabs:{
    create:async()=>{if(kind==='login')url='https://www.douyin.com/login'
      else if(!['missing','slash','network','recover','timeout'].includes(kind))url='https://www.douyin.com/'
      else if(kind==='slash')url+='/'
      return {id:10}},
    get:async k=>{
      if(k===10&&(kind==='network'||kind==='recover'&&updates<2)){
        notify({url:root+id,tabId:10,error:'net::ERR_CONNECTION_RESET'})
        url=undefined
      }
      return {id:k,url:k===10?url:root+'self',status:kind==='timeout'?'loading':'complete'}
    },
    update:async(k,arg)=>{updates++;if(kind!=='twice')url=arg.url},
    reload:async()=>{reloads++},remove:async()=>{closed++},
    sendMessage:async(k,m)=>{if(m.type==='networkRetry')delays.push(m.delay);if(m.type==='act')acts++;return kind==='missing'&&!reloads?{retry:true}:{safe:false,tags:[]}}
  },scripting:{executeScript:async o=>{
    if(kind==='timeout')throw Error('still loading')
    return [{result:o.func.name==='readProfilePage'?{header:true,value:'3',items:[{time:1}]}:o.world?{}:kind==='challenge'?'登录验证':''}]
  }}}
  const ctx={chrome,URL,importScripts(){},setTimeout:f=>f(),readProfilePage:function readProfilePage(){},pageWarning(){}}
  vm.runInNewContext(read('worker'),ctx)
  const call=ctx.handle({type:kind==='run'?'run':'check',id},{tab:{id:1},url:root+'self',frameId:0})
  if(['login','challenge','run'].includes(kind))await assert.rejects(call,/登录|暂停/)
  else assert.equal(!!(await call).retry,['twice','network','timeout'].includes(kind))
  assert.equal(acts,0)
  assert.deepEqual(delays,kind==='recover'?[2,4]:['network','timeout'].includes(kind)?[2,4,8]:[])
  assert.equal(updates,delays.length+Number(['twice','once'].includes(kind)))
  assert.equal(reloads,Number(kind==='missing'))
  assert.equal(closed,Number(!['login','challenge','run'].includes(kind)))
}
async function batch(){
  const nodes={},node=()=>({append(){},replaceChildren(){},attachShadow:()=>ui})
  const ui={querySelector:k=>nodes[k]??=node(),querySelectorAll:()=>[]}
  const seen=new Set()
  let n=0,active=0,max=0,reads=0
  const ctx={location:{pathname:'/user/self'},document:{body:{innerText:'粉丝 获赞 抖音号：12345\n关注(9876)'},documentElement:node(),createElement:node},setInterval(){},setTimeout:f=>f(),
    chrome:{runtime:{onMessage:{addListener(){}},sendMessage:async m=>{
      if(m.type==='resume')return {value:{rows:[]}}
      if(m.type==='save')return {value:{rev:m.rev+1,saved:Date.now()}}
      if(m.type==='list'){
        reads++
        const rows=[]
        for(let i=0;i<20&&n<9876;i++,n++)rows.push({id:id+n,name:'test',fan:n<87?1:0})
        return {value:{rows,height:n*100}}
      }
      assert.equal(m.type,'check')
      assert(!seen.has(m.id))
      seen.add(m.id);max=Math.max(max,++active)
      for(let i=0;i<5;i++)await Promise.resolve()
      active--
      return {value:{safe:false,tags:[]}}
    }}}}
  vm.runInNewContext(read('panel'),ctx)
  ui.querySelector('#parallel').value=3
  for(const k of ['more','scan']){
    nodes['#'+k].onclick({isTrusted:true})
    await new Promise(setImmediate)
  }
  assert.equal(seen.size,9789);assert.equal(max,3)
  assert.match(nodes['#status'].textContent,/已查主页 9789/)
  assert.match(nodes['#status'].textContent,/已取关 0/)
  console.log('PASS simulated 9876 rows, 87 protected, 9789 unique checks, concurrency',max,'list calls',reads)
}
;(async()=>{
  for(const kind of ['network','recover','timeout','once','twice','missing','login','challenge','run','slash'])await workerTest(kind)
  console.log('PASS redirect/reload limits, login and verification stops, no action retry')
  await batch()
})()
