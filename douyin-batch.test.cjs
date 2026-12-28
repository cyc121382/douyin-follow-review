const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const uiNodes={},node=()=>({children:[],append(...a){this.children.push(...a)},replaceChildren(){this.children=[]},attachShadow(){return ui}})
const ui={querySelector:k=>uiNodes[k]??=node(),querySelectorAll:()=>[]}
const rows=Array.from({length:27},(_,i)=>({id:'MS4wLjAB1234567890'+i,name:'n'+i}))
rows[26].fan=1
const calls=[],failures=new Set([19])
const ctx={document:{body:{innerText:'粉丝 获赞 抖音号：12345\n关注(27)'},documentElement:node(),createElement:node},location:{pathname:'/user/self'},setInterval(){},setTimeout:f=>f(),chrome:{runtime:{onMessage:{addListener(){}},sendMessage:async m=>{
  if(m.type==='resume')return {value:{rows:[]}}
  if(m.type==='save')return {value:{rev:m.rev+1,saved:Date.now()}}
  if(m.type==='list')return {value:{rows}}
  assert.equal(m.type,'check')
  const i=rows.findIndex(u=>u.id===m.id)
  calls.push(i)
  return {value:failures.has(i)?{retry:true,safe:false,tags:[],note:'未读取到主页资料'}:{safe:true,tags:['无作品']}}
}}}}
vm.runInNewContext(fs.readFileSync('panel.js','utf8'),ctx)
const click=async k=>{uiNodes['#'+k].onclick({isTrusted:true});await new Promise(setImmediate)}
;(async()=>{
  ui.querySelector('#parallel').value=1
  await click('scan')
  assert.equal(calls.length,26)
  assert.equal(calls.at(-1),25)
  assert.match(uiNodes['#status'].textContent,/已查主页 25/)
  assert(uiNodes['#run'].disabled)
  await click('scan')
  assert.equal(calls.at(-1),25)
  failures.clear()
  await click('retry')
  assert.equal(calls.at(-1),19)
  assert(uiNodes['#retry'].disabled)
  assert.match(uiNodes['#status'].textContent,/已查主页 26/)
  for(let i=27;i<32;i++){rows.push({id:'MS4wLjAB1234567890'+i,name:'n'+i});failures.add(i)}
  await click('load')
  await click('scan')
  assert.equal(calls.at(-1),31)
  assert.match(uiNodes['#status'].textContent,/跳过 5/)
  assert(uiNodes['#run'].disabled)
  console.log('PASS: completed all, retried only failed, resumed after three failures, no unfollow')
  const prev=ctx.chrome.runtime.sendMessage
  let reviewed=0
  ctx.chrome.runtime.sendMessage=async m=>{
    if(m.type==='check'){reviewed++;return {value:{safe:false,removed:true,tags:[]}}}
    return prev(m)
  }
  await click('review')
  assert.equal(reviewed,26)
  assert.match(uiNodes['#status'].textContent,/复核已不再关注 26/)
  assert.equal(uiNodes['#rows'].children.length,0)
  let clicks=0,accept=false
  const button={isConnected:true,getClientRects:()=>[1],innerText:'已关注',matches:()=>true,closest:()=>null,click(){clicks++}}
  const row={innerText:'n0 已关注',isConnected:true,contains:b=>b===button}
  ctx.document.querySelectorAll=s=>s.includes('review-row')?[row]:s.includes('review-button')?[button]:[]
  Object.assign(ctx,{confirm:()=>accept,crypto:{randomUUID:()=>'test'},pageWarning:()=>'',getComputedStyle:()=>({visibility:'visible'})})
  const candidate={listOnly:true,safe:false,tags:['用户不存在']}
  const extra={id:'MS4wLjAB123456789011122',name:'n0'}
  rows.push(extra)
  const terms=[]
  class Input{
    constructor(){this.placeholder='搜索用户名或抖音号';this.isConnected=true;this.term=''}
    getClientRects(){return [1]}
    get value(){return this.term}
    set value(v){this.term=v;terms.push(v)}
    dispatchEvent(){}
  }
  const input=new Input(),others=ctx.document.querySelectorAll
  ctx.document.querySelectorAll=s=>s==='input'?[input]:others(s)
  Object.assign(ctx,{HTMLInputElement:Input,Event:class{}})
  ctx.chrome.runtime.sendMessage=async m=>{
    if(m.type==='list'&&m.target)return {value:m.query==='n0'?{target:extra.id,name:'n0'}:{found:false}}
    if(m.type==='check'||m.type==='run')return {value:{...candidate,searchHandle:'handle1'}}
    return prev(m)
  }
  await click('load')
  await click('scan')
  await uiNodes['#rows'].children[0].children.at(-1).onclick({isTrusted:true})
  assert.equal(clicks,0)
  assert.deepEqual(terms,['handle1','','n0',''])
  assert.match(uiNodes['#status'].textContent,/试搜成功/)
  await click('all')
  await click('run')
  assert.equal(clicks,0)
  accept=true
  await click('run')
  assert.equal(clicks,1)
  assert.equal(input.value,'n0')
  assert.match(uiNodes['#status'].textContent,/结果待核对/)
  assert.match(uiNodes['#status'].textContent,/已取关 0/)
})()
