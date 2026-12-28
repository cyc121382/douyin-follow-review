function single(u) {
  return !!u && u.follow===1 && u.fan===0
}
function pageResult(id,data,banner,now=Date.now()){
  const page=data?.page, u=data?.user, post=data?.post
  const tags=reasons({},null,banner,now)
  const hasPage=!!(page?.header&&page.value)
  const cards=hasPage?page.items:[]
  const dated=cards.filter(a=>a.time)
  const newest=dated.reduce((best,a)=>a.time>best.time?a:best,{time:0})
  const apiLatest=Math.max(0,...(post?.items||[]).filter(a=>a.author===id).map(a=>Number(a.time)||0))
  const latest=Math.max(newest.time,apiLatest)
  const source=latest?(newest.time===latest?newest.source:'作品列表'):''
  const details=[]
  if(hasPage)details.push('网页作品 '+page.value)
  if(latest)details.push(source+' '+new Date(latest*1000).toLocaleDateString())
  const hidden=page?.hidden||u?.private===1||u?.private===true
  const conflict=hasPage&&Number.isInteger(page.count)&&Number.isInteger(u?.count)&&u.count!==page.count
  const api=reasons(u||{},post,'',now)
  const all=cards.length>0&&cards.length===page?.count&&dated.length===cards.length
  const first=cards.find(a=>!a.pin)
  const reliable=page?.grid&&(all||first?.time&&cards.slice(0,cards.indexOf(first)+1).every(a=>a.time))
  if(hidden)details.push('作品受限')
  else if(conflict)details.push('作品数不一致，需复核')
  else if((page?.count===0&&page.empty||api.includes('无作品'))&&!cards.length&&!post?.items?.length&&!latest){
    tags.push('无作品')
  }else if(latest&&Math.max(latest,Number(u?.last)||0)*1000<=now-180*86400000&&
    (api.includes('180天未更新')||reliable&&page.count>0)){
    tags.push('180天未更新')
  }else if(latest*1000>now-180*86400000)details.push('180天内有更新')
  else if(hasPage)details.push(page.count===0?'未确认空作品提示':'缺少可靠的最新日期')
  return {tags,date:details.join(' · '),hasPage}
}
function reasons(u,post,banner='',now=Date.now()) {
  const tags=[]
  if(/已被禁言|已禁言|处于禁言|被永久禁言/.test(banner)) tags.push('禁言')
  if(/禁止被关注|禁止关注|无法被关注|不可被关注|限制被关注/.test(banner)) tags.push('禁止关注')
  if(![0,false].includes(u.private)) return tags
  const list=post?.items
  if(u.count===0 && list?.length===0 && [0,false].includes(post.more)) tags.push('无作品')
  if(u.count>0 && list?.length && list.every(a=>a.author===u.id && Number.isInteger(a.time) && a.time>1451606400)){
    const latest=Math.max(u.last || 0,...list.map(a=>a.time))
    const complete=([0,false].includes(post.more) && list.length===u.count)
    const regular=list.some(a=>a.pin===0 || a.pin===false)
    if((complete || regular) && latest*1000<=now-180*86400000)
      tags.push('180天未更新')
  }
  return tags
}
