const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const id='MS4wLjAB1234567890123',origin='https://www.douyin.com'
const mark={textContent:'已关注',childElementCount:0}
const box={innerText:'已关注',clientHeight:320,scrollHeight:900,scrollTop:0,querySelectorAll:()=>[mark]}
let links=[{href:origin+'/user/'+id,innerText:'小明'}]
const row={innerText:'小明\n已关注',parentElement:box,querySelector:()=>({}),querySelectorAll:()=>links}
mark.parentElement=row
const search={placeholder:'搜索用户名或抖音号',value:'',getClientRects:()=>[1],parentElement:{innerText:'已关注',querySelectorAll:()=>[box]}}
const ctx={URL,location:{origin,href:origin+'/user/self'},getComputedStyle:()=>({overflowY:'auto'}),document:{querySelectorAll:()=>[search],body:{}}}
vm.createContext(ctx)
vm.runInContext(fs.readFileSync('list.js','utf8'),ctx)
const read=ctx.readFollowingRows
assert.equal(read().rows[0].id,id)
assert.equal(read().rows[0].fan,undefined)
row.innerText='小明\n互相关注';mark.textContent='互相关注'
assert.equal(read().rows[0].fan,1)
links=[]
assert.equal(read(true).rows.length,0)
assert.equal(box.scrollTop,900)
row.__reactFiber$test={memoizedProps:{userInfo:{nickname:'小明',secUid:id}}}
assert.equal(read().rows[0].id,id)
links=[{href:origin+'/user/'+id+'2',innerText:'小明'}]
assert.equal(read().rows.length,0)
search.value='x'
assert.equal(read().rows.length,0)
console.log('PASS: visible profile, mutual, empty scroll, React, ambiguous identity, search')
search.value=''
let notify,fullScans=0
ctx.setInterval=()=>0
ctx.MutationObserver=class{constructor(fn){notify=fn}observe(){}disconnect(){}}
box.isConnected=true
box.contains=()=>true
box.querySelectorAll=()=>{fullScans++;return [mark]}
links=[]
assert.equal(read().rows.length,1)
assert.equal(read(true).rows.length,0)
notify([{type:'childList',addedNodes:[{nodeType:1,matches:()=>false,querySelectorAll:()=>[mark]}]}])
assert.equal(read(true).rows.length,1)
assert.equal(read(true).rows.length,0)
assert.equal(fullScans,1)
console.log('PASS: incremental observer returns only changed rows, no repeat scan')
ctx.location.pathname='/user/self'
const raw=row.__reactFiber$test.memoizedProps.userInfo
row.dataset={};row.innerText='小明\n已关注';row.contains=b=>b===mark
Object.assign(mark,{dataset:{},textContent:'已关注',innerText:'已关注',closest:()=>mark,getClientRects:()=>[1]})
const lookup=()=>read(false,0,id,'stamp')
assert(!lookup().target)
Object.assign(raw,{followStatus:1,followerStatus:1})
assert(lookup().protected)
raw.followerStatus=0
assert(!read(false,0,id+'2','stamp').target)
assert.equal(lookup().target,id)
assert.equal(mark.dataset.dyReviewButton,'stamp')
search.value='小明'
assert.equal(read(false,0,id,'test','小明').target,id)
assert(!read(false,0,id,'test','其他').target)
assert.equal(read().rows.length,0)
search.value=''
links=[{href:origin+'/user/'+id+'2',innerText:'小明'}]
assert(!lookup().target)
