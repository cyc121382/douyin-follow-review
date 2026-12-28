// Read the rendered profile and its work cards. Does not click or navigate.
function readProfilePage(id) {
  if(location.pathname.replace(/\/$/,'')!='/user/'+id||!document.body)return null
  const text=document.body.innerText
  const shown=e=>e.getClientRects().length && getComputedStyle(e).visibility==='visible'
  const header=/粉丝/.test(text)&&/获赞/.test(text)&&/抖音号/.test(text)
  const hidden=/私密账号|私密帐号|作品已隐藏|仅自己可见|仅朋友可见|无权查看|暂时无法查看/.test(text)
  const empty=/^(?:该(?:账号|帐号|用户))?(?:(?:还没有|还没|还未|尚未|暂未)发布过?作品|暂时?没有作品|暂无作品|还没有作品)(?:哦|噢|啦)?[~～。！!]*$/m.test(text.replace(/[ \t]/g,''))
  const match=header&&text.replace(/,/g,'').match(/作品\s*([0-9]+(?:\.[0-9]+)?[万亿]?\+?)\s*(?:推荐|喜欢|收藏|合集|作品|动态|关注)/)
  let value=match?.[1]
  if(header&&!value){
    for(const e of document.querySelectorAll('[role=tab],[data-e2e*="tab"],span,div')){
      if(e.childElementCount>4||e.textContent.length>20)continue
      const m=e.textContent.replace(/[\s,]/g,'').match(/^作品(\d+(?:\.\d+)?[万亿]?\+?)$/)
      if(m&&shown(e)&&!e.closest('a,li,aside')){value=m[1];break}
    }
  }
  const count=value&&/^\d+$/.test(value)?Number(value):null
  const grid=document.querySelector('[data-e2e="user-post-list"],[data-e2e="user-post-list-container"]')
  const cards=new Map()
  if(header&&value){
    const links=(grid||document).querySelectorAll('a[href*="/video/"],a[href*="/note/"],[data-e2e="user-post-list-item"]')
    for(const link of links){
      if(cards.size>=30)break
      if(!shown(link)||link.closest('aside,nav,[role=dialog]'))continue
      const card=link.closest('li,[data-e2e="user-post-list-item"]')||link
      const url=link.getAttribute('href')||card.querySelector('a[href]')?.getAttribute('href')||''
      const key=url.match(/\/(?:video|note)\/(\d{12,22})/)?.[1]
      if(!key||cards.has(key))continue
      let time=0,pin=/置顶/.test(card.innerText),source=''
      const stamp=card.querySelector('time[datetime],[data-create-time]')
      const raw=stamp?.getAttribute('datetime')||stamp?.getAttribute('data-create-time')
      if(raw){
        time=/^\d{10}$/.test(raw)?Number(raw):Math.floor(Date.parse(raw)/1000)
        source='网页日期'
      }
      // Cover cards often display only likes. Read the creation date bound to that exact work.
      for(const el of [link,card,card.querySelector('img')]){
        if(!el)continue
        let fiber=el[Object.keys(el).find(k=>k.startsWith('__reactFiber$'))]
        for(let n=0;fiber&&n<16;n++,fiber=fiber.return){
          const p=fiber.memoizedProps
          if(!p||(grid&&fiber.stateNode===grid))break
          for(const a of [p,p.aweme,p.awemeInfo,p.video,p.videoInfo,p.item,p.data,p.post,p.itemInfo,p.awemeDetail,p.data?.awemeInfo]){
            if(!a||String(a.aweme_id??a.awemeId??a.id)!==key)continue
            const author=a.author?.sec_uid??a.author?.secUid
            if(author&&author!==id)continue
            if(a.is_top||a.isTop)pin=true
            if(!time&&Number(a.createTime??a.create_time)){
              time=Number(a.createTime??a.create_time)
              if(time>1e12)time=Math.floor(time/1000)
              source='作品卡片'
            }
          }
        }
      }
      if(!Number.isInteger(time)||time<1451606400||time>Date.now()/1000+300)time=0
      cards.set(key,{time,pin,source,author:id})
    }
  }
  return {header,hidden,empty,value,count,grid:!!grid,items:[...cards.values()]}
}
