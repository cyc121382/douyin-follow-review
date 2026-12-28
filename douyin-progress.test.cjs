const {indexedDB,IDBKeyRange}=require('fake-indexeddb')
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const file=name=>fs.readFileSync(''+name+'.js','utf8')
function worker(){
  const ctx={indexedDB,IDBKeyRange}
  vm.runInNewContext(file('progress'),ctx)
  return ctx
}
let db=worker()
const rows=Array.from({length:9876},(_,i)=>({id:'MS4wLjAB1234567890'+i,name:'test'+i,pos:i}))
const history=[]
let reads=0
function panel(key,loaded=false){
  const nodes={},node=()=>({children:[],append(...x){this.children.push(...x)},replaceChildren(){this.children=[]},attachShadow:()=>ui})
  const ui={querySelector:k=>nodes[k]??=node(),querySelectorAll:()=>[]}
  const ctx={document:{body:{innerText:'粉丝 获赞 抖音号：'+key+'\n'+(loaded?'关注(5)':'')},documentElement:node(),createElement:node},location:{pathname:'/user/self'},setInterval(){},setTimeout:f=>f(),chrome:{runtime:{onMessage:{addListener(){}},sendMessage:async m=>{
    if(m.type==='resume'||m.type==='save')return {value:await db.progressRequest(m)}
    if(m.type==='list'){reads++;return {value:{rows:[...rows.slice(0,4),{...rows[4],fan:1}]}}}
    if(m.type==='stop')return {value:true}
    assert.equal(m.type,'check')
    history.push(m.id)
    if(history.length===2)return {value:{safe:false,retry:true,note:'超时',tags:[]}}
    if(history.length===3)throw Error('模拟中断')
    return {value:{safe:true,tags:['无作品']}}
  }}}}
  vm.runInNewContext(file('panel'),ctx)
  ui.querySelector('#parallel').value=1
  return {nodes,click:k=>nodes['#'+k].onclick({isTrusted:true})}
}
async function until(condition){
  for(let i=0;i<1000;i++){await new Promise(setImmediate);if(condition())return}
  throw Error('test timed out')
}
;(async()=>{
  const a=panel('accountA',true)
  a.click('scan')
  await until(()=>/模拟中断/.test(a.nodes['#status'].textContent))
  a.click('all')
  assert.match(a.nodes['#status'].textContent,/已勾选 1/)
  ;(await db.progressDB()).close()
  db=worker()
  const b=panel('accountA')
  b.click('open')
  await until(()=>/已恢复/.test(b.nodes['#status'].textContent))
  assert.match(b.nodes['#status'].textContent,/已读取 5\/5 · 已查主页 1 · 互关保护 1/)
  assert.match(b.nodes['#status'].textContent,/待查 2 · 可选 1 · 已勾选 0/)
  assert(b.nodes['#run'].disabled)
  assert.equal(history.length,3)
  b.click('scan')
  await until(()=>/本次完成 2/.test(b.nodes['#status'].textContent))
  assert.equal(reads,1)
  assert.deepEqual(history.slice(3),[rows[2].id,rows[3].id])
  b.click('retry')
  await until(()=>/本次完成 1/.test(b.nodes['#status'].textContent))
  assert.equal(history.at(-1),rows[1].id)
  assert.equal((await db.progressRequest({account:'accountB',type:'resume'})).rows.length,0)
  await assert.rejects(db.progressRequest({account:'accountA',type:'save',rev:1,rows:[]}),/标签页/)
  await db.progressRequest({account:'large',type:'save',rev:0,total:9876,rows})
  ;(await db.progressDB()).close()
  db=worker()
  const saved=await db.progressRequest({type:'resume',account:'large'})
  assert.equal(saved.rows.length,9876)
  assert(saved.rows.every((r,i)=>r.id===rows[i].id))
  console.log('PASS: reopen DB, 9876 ordered entries, interrupted scan resumes without list, retry and mutual retained, zero checks selected, account isolation, stale writes rejected')
})()
