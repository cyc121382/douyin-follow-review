const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const id='MS4wLjAB123456789000',now=Date.now(),day=86400,old=Math.floor(now/1000)-181*day
const ctx={location:{pathname:'/user/'+id},getComputedStyle:()=>({visibility:'visible'})}
const link={innerText:'',closest:()=>null,getClientRects:()=>[1],getAttribute:()=>'/note/1234567890123456789',querySelector:()=>null,
  __reactFiber$test:{memoizedProps:{awemeInfo:{awemeId:'1234567890123456789',createTime:old}}}}
const grid={querySelectorAll:()=>[link]}
ctx.document={body:{innerText:'粉丝 1062 获赞 3万 抖音号 000\n作品 6 推荐 喜欢'},querySelector:()=>grid}
vm.createContext(ctx)
for(const f of ['page','rules'])vm.runInContext(fs.readFileSync(''+f+'.js','utf8'),ctx)
const page=ctx.readProfilePage(id)
const result=(p,banner='',extra={})=>ctx.pageResult(id,{page:p,...extra},banner,now)
assert.equal(page.count,6)
assert.equal(page.items[0].time,old)
assert.equal(result(page).tags[0],'180天未更新')
assert(!result({...page,hidden:true}).tags.length)
assert(!result({...page,items:[{pin:true,time:old}]}).tags.length)
assert(!result({...page,items:[{pin:false,time:0}]}).tags.length)
assert(!result({...page,items:[{pin:true,time:old},{pin:false,time:old+10*day}]}).tags.length)
assert(!result(page,'',{post:{items:[{author:id,time:old+10*day}]}}).tags.length)
const empty={...page,count:0,value:'0',items:[],empty:true}
ctx.document.body.innerText='粉丝 2711 获赞 6.6万 抖音号 000\n作品 0 推荐 喜欢\n暂无内容\n该账号还未发布过作品哦～'
assert.equal(ctx.readProfilePage(id).empty,true)
assert.equal(result(ctx.readProfilePage(id)).tags.length,0)
grid.querySelectorAll=()=>[]
assert.equal(result(ctx.readProfilePage(id)).tags[0],'无作品')
ctx.document.body.innerText=ctx.document.body.innerText.replace('该账号还未发布过作品哦～','暂无内容')
assert.equal(ctx.readProfilePage(id).empty,false)
assert.equal(result(empty).tags[0],'无作品')
assert(!result({...empty,empty:false}).tags.length)
assert(!result({...empty,hidden:true}).tags.length)
assert(!result(empty,'',{user:{count:1}}).tags.length)
assert.equal(result(null,'该用户已被禁言').tags[0],'禁言')
assert.equal(result(null,'该账号禁止被关注').tags[0],'禁止关注')
console.log('PASS: rendered count, card date, private, pinned, unknown, recent, zero, conflicting data, two restrictions')
