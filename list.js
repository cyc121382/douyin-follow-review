// This function also runs independently in the page world.
function readFollowingRows(scroll=false,offset=0,target='',token='',query='') {
  const shown=e=>e.getClientRects().length>0 && getComputedStyle(e).visibility!=='hidden'
  const inputs=Array.from(document.querySelectorAll('input')).filter(e=>shown(e)&&/搜索.*抖音号/.test(e.placeholder))
  const search=inputs[0]
  if(inputs.length!==1||search.value!==(target?query:''))return {rows:[],error:'请打开关注弹窗并清空搜索框'}
  const relation=/已关注|互相关注|相互关注|互关|互粉/
  const state=globalThis.__dyReviewRows16
  const incremental=scroll&&scroll!=='recheck'&&state?.search===search&&state.box?.isConnected
  let list,box=incremental?state.box:null
  for(let p=search.parentElement;!box&&p&&p!==document.body;p=p.parentElement){
    if(!relation.test(p.innerText))continue
    list=p
    box=[p,...p.querySelectorAll('div,ul,section,main')].find(e=>
      e.clientHeight>100&&e.scrollHeight>e.clientHeight&&/auto|scroll/.test(getComputedStyle(e).overflowY)&&relation.test(e.innerText))
    break
  }
  if(!box&&!list)return {rows:[],error:'未找到关注列表中的账号行'}
  const rows=new Map(),valid=id=>/^MS4wLjAB[A-Za-z0-9_-]{8,150}$/.test(id)
  const scope=box||list
  const selector='button,span,div,[role=button]'
  let markers
  if(incremental){
    markers=new Set()
    for(const el of state.dirty){
      if(!scope.contains(el))continue
      if(el.matches(selector))markers.add(el)
      for(const child of el.querySelectorAll(selector))markers.add(child)
    }
    state.dirty.clear()
  }else{
    if(!target)state?.observer.disconnect()
    markers=scope.querySelectorAll(selector)
    if(!target&&box&&typeof MutationObserver!=='undefined'){
      const dirty=new Set()
      const observer=new MutationObserver(records=>{
        if(!box.isConnected){observer.disconnect();dirty.clear();return}
        for(const r of records){
          for(const n of r.addedNodes){
            if(n.nodeType===1)dirty.add(n)
            else if(r.target!==box)dirty.add(r.target)
          }
          if(r.type!=='childList'){
            const el=r.target.nodeType===1?r.target:r.target.parentElement
            if(!el)continue
            const row=el.closest('li,[role=listitem]')||el.parentElement
            if(row&&row!==box&&box.contains(row))dirty.add(row)
          }
        }
      })
      observer.observe(box,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['href']})
      globalThis.__dyReviewRows16={search,box,observer,dirty}
      const release=setInterval(()=>{
        if(globalThis.__dyReviewRows16?.observer!==observer||!box.isConnected){
          observer.disconnect()
          dirty.clear()
          clearInterval(release)
          if(globalThis.__dyReviewRows16?.observer===observer)globalThis.__dyReviewRows16=null
        }
      },3000)
    }
  }
  const hits=new Map()
  let unsafe=false
  for(const mark of markers){
    if(mark.childElementCount>1||! /^(已关注|互相关注|相互关注|互关|互粉)$/.test(mark.textContent.trim()))continue
    for(let row=mark.parentElement;row&&row!==scope;row=row.parentElement){
      if(!row.querySelector('img,a[href*="/user/"]')) continue
      const ids=new Set()
      let name='',fan=0,verified=false,conflict=false
      for(const a of row.querySelectorAll('a[href*="/user/"]')){
        try{
          const url=new URL(a.href,location.href), id=url.pathname.split('/')[2]
          if(url.origin===location.origin&&url.pathname.startsWith('/user/')&&valid(id)){
            ids.add(id)
            if(!name)name=a.innerText.trim().split('\n')[0]
          }
        }catch{}
      }
      // Some rows use a click handler instead of an anchor. Only inspect row-local user props.
      for(const el of [row,row.querySelector('img'),mark]){
        if(!el)continue
        let f=el[Object.keys(el).find(k=>k.startsWith('__reactFiber$'))]
        for(let n=0;f&&n<8;f=f.return,n++){
          if(f.stateNode===scope)break
          const p=f.memoizedProps
          for(const u of [p,p?.user,p?.userInfo,p?.item,p?.data,p?.data?.user]){
            const id=u?.sec_uid??u?.secUid
            if(!valid(id)||typeof u.nickname!=='string')continue
            ids.add(id);name=u.nickname
            if(u.follower_status===1||u.followerStatus===1||u.follow_status===2||u.followStatus===2)fan=1
            if(target&&id===target){
              const follow=u.follow_status??u.followStatus, follower=u.follower_status??u.followerStatus
              if(follow===1&&follower===0)verified=true
              if([u.follow_status,u.followStatus].some(v=>v!==undefined&&v!==1)||
                 [u.follower_status,u.followerStatus].some(v=>v!==undefined&&v!==0))conflict=true
            }
          }
          if(f.stateNode===row.parentElement)break
        }
      }
      if(ids.size!==1){if(target&&ids.has(target))unsafe=true;break}
      const [id]=ids
      name=name||row.innerText.trim().split('\n')[0]
      if(!name)break
      if(!row.innerText.includes(name))name=row.innerText.trim().split('\n')[0]||name
      const mutual=fan||/互关|互相关注|相互关注|互粉|关注了你|双向关注/.test(row.innerText)
      if(target&&target===id){
        if(mutual||conflict||mark.textContent.trim()!=='已关注')unsafe=true
        let button=mark.closest('button,[role=button]')
        if(!button){
          for(let e=mark;e&&e!==row;e=e.parentElement){
            if(e.innerText.trim()!=='已关注')break
            const props=e[Object.keys(e).find(k=>k.startsWith('__reactProps$'))]
            if(typeof props?.onClick==='function'&&e.matches('div,span')&&!e.closest('a')){
              button=e
              break
            }
          }
        }
        if(verified&&button&&row.contains(button)&&shown(button)&&button.innerText.trim()==='已关注')
          hits.set(button,{row,name})
      }
      rows.set(id,{id,name,fan:mutual?1:rows.get(id)?.fan})
      break
    }
  }
  const height=box?.scrollHeight||0,top=box?.scrollTop||0
  let tail=scope
  for(let i=0;i<10&&tail.lastElementChild;i++)tail=tail.lastElementChild
  const end=/暂时没有更多|没有更多了|已经到底|已展示全部/.test((tail.textContent||'').slice(-80))
  const blocked=Array.from(document.querySelectorAll?.('[role="alert"],[role="dialog"],iframe[src*="captcha"]')||[])
    .some(e=>shown(e)&&(e.tagName==='IFRAME'||(e.childElementCount<10&&/安全验证|完成验证|访问过于频繁|操作过于频繁|请先登录/.test(e.textContent?.slice(0,200)))))
  if(blocked)return {rows:[],block:'请在抖音完成登录或安全验证后继续'}
  if(target){
    if(unsafe)return {protected:true,note:'列表关系冲突或可能互关，已保护'}
    if(query&&box&&!rows.has(target)&&!end&&location.pathname==='/user/self')box.scrollTop=height
    if(location.pathname!=='/user/self'||!valid(target)||!token||hits.size!==1)
      return {found:rows.has(target),note:rows.has(target)?'无法唯一确认列表按钮及单向关系，已跳过':'未找到目标账号'}
    const [[button,{row,name}]]=hits
    // Only mark the verified elements. This page-world reader never clicks.
    row.dataset.dyReviewRow=token
    button.dataset.dyReviewButton=token
    return {target,name}
  }
  if(scroll&&scroll!=='sync'&&box){
    if(scroll==='back')box.scrollTop=Math.max(0,height-2*box.clientHeight)
    else if(scroll==='start')box.scrollTop=0
    else box.scrollTop=height
  }
  return {...globalThis.__dyReviewDelta?.(offset),rows:[...rows.values()],scrollable:!!box,top,height,end}
}
