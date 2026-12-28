// Only retain the fields needed from responses already loaded by the page.
(() => {
  const users = new Map(), profiles = new Map(), posts = new Map(), changes=[]
  const clean = u => ({
    id:u.sec_uid ?? u.secUid, name:u.nickname, handle:u.unique_id||u.uniqueId||u.short_id||u.shortId,
    follow:u.follow_status ?? u.followStatus, fan:u.follower_status ?? u.followerStatus,
    count:u.aweme_count ?? u.awemeCount, private:u.secret ?? u.is_secret ?? u.isSecret,
    last:u.latest_aweme_time ?? u.last_aweme_time
  })
  function accept(url, data) {
    if (!data || data.status_code !== 0) return
    const path = url.pathname
    if (/\/following\/list\/?$/.test(path) && location.pathname==='/user/self') {
      for (const raw of data.followings || data.following_list || []) {
        const u = clean(raw)
        if (u.id && u.name) {
          const prev=users.get(u.id)
          if(!prev||prev.name!==u.name||prev.fan!==u.fan||prev.follow!==u.follow){
            users.set(u.id,u)
            changes.push({id:u.id,name:u.name,fan:u.fan,follow:u.follow})
          }
        }
      }
    } else if (/\/user\/profile\/other\/?$/.test(path) && data.user) {
      const u = clean(data.user)
      if (u.id) profiles.set(u.id,u)
    } else if (/\/aweme\/post\/?$/.test(path) && !Number(url.searchParams.get('max_cursor') || 0)) {
      const id = url.searchParams.get('sec_user_id')
      if (Number(url.searchParams.get('min_cursor')||0) || Number(url.searchParams.get('sort_type')||0)) return
      if (!id || !Array.isArray(data.aweme_list)) return
      const items=data.aweme_list.map(a=>({
        author:a.author?.sec_uid, time:a.create_time, pin:a.is_top
      }))
      posts.set(id,{items,more:data.has_more})
    }
  }
  function match(s) {
    try {
      const u = new URL(s,location.href)
      if(u.origin===location.origin && /\/(following\/list|user\/profile\/other|aweme\/post)\/?$/.test(u.pathname)) return u
    } catch {}
  }
  const open=XMLHttpRequest.prototype.open
  XMLHttpRequest.prototype.open=function(...args) {
    if(match(args[1])) this.addEventListener('load',function(){
      try {
        const u=match(this.responseURL)
        if(u) accept(u,this.responseType==='json'?this.response:JSON.parse(this.responseText))
      } catch {}
    },{once:true})
    return open.apply(this,args)
  }
  const original=window.fetch
  window.fetch=function(...args) {
    const p=original.apply(this,args)
    p.then(r=>{
      const url=match(r.url)
      if(url) return r.clone().json().then(d=>accept(url,d))
    }).catch(()=>{})
    return p
  }
  Object.defineProperty(window,'__dyReviewDelta',{value:offset=>({
    cached:changes.slice(offset>changes.length?0:offset),offset:changes.length
  })})
  Object.defineProperty(window,'__dyReviewRead1',{value:id=>id?
    {user:profiles.get(id),post:posts.get(id)}:Array.from(users.values())})
})()
