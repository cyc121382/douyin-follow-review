importScripts('list.js','page.js','progress.js','guard.js')
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const root='https://www.douyin.com/user/'
async function read(tabId,id) {
  const [r]=await chrome.scripting.executeScript({
    target:{tabId},world:'MAIN',args:[id],injectImmediately:true,
    func:key=>window.__dyReviewRead1?.(key) ?? null
  })
  if(!id)return r.result
  const [dom]=await chrome.scripting.executeScript({target:{tabId},world:'MAIN',args:[id],injectImmediately:true,func:readProfilePage})
  return {...r.result,page:dom.result}
}
const jobs=new Set()
const networkError=/net::ERR_(?:CONNECTION_|INTERNET_|NETWORK_|NAME_|DNS_|TIMED_OUT|EMPTY_RESPONSE|ADDRESS_|PROXY_CONNECTION_|TUNNEL_CONNECTION_|HTTP2_|QUIC_|CONTENT_LENGTH_|INCOMPLETE_CHUNKED_)|Frame with ID .* removed|error page|chrome-error:\/\//i
const profiles={urls:[root+'*'],types:['main_frame']}
function trackResponse(d){
  for(const job of jobs){
    if(job.type!=='check'||targetPath(d.url)!==root+job.id)continue
    const failure=networkError.test(d.error||'')||[502,503,504,408].includes(d.statusCode)
    if(job.tabId===undefined)job.early={tabId:d.tabId,failure}
    else if(job.tabId===d.tabId)job.network=failure
  }
}
chrome.webRequest?.onErrorOccurred.addListener(trackResponse,profiles)
chrome.webRequest?.onCompleted.addListener(trackResponse,profiles)
const targetPath=s=>s?.split(/[?#]/)[0].replace(/\/$/,'')
const skipped=note=>({retry:true,safe:false,tags:[],note})
async function navigationIssue(t){
  if(!t.url||!t.url.startsWith('https://www.douyin.com/'))return '主页转到其他站点或验证页，请检查后台标签页后继续'
  if(/\/(login|verify|captcha|passport|challenge|security)(?:[/?#]|$)/i.test(t.url))return '抖音要求登录或验证，请完成后继续'
  const [result]=await chrome.scripting.executeScript({target:{tabId:t.id},func:pageWarning})
  return result?.result||''
}
async function handle(m,s) {
  if(!s.tab || s.frameId!==0)throw Error('页面不可用')
  if(m.type==='preview' && /^MS4wLjAB[A-Za-z0-9_-]{8,150}$/.test(m.id)&&new URL(s.url).pathname==='/user/'+m.id)
    return await read(s.tab.id,m.id)
  if(new URL(s.url).pathname!='/user/self') throw Error('请回到我的主页')
  const owner=s.tab.id
  if(m.type==='resume'||m.type==='save')return progressRequest(m)
  if(m.type==='list'){
    const [page]=await chrome.scripting.executeScript({target:{tabId:owner},world:'MAIN',func:readFollowingRows,args:[m.scroll||false,m.offset||0,m.target||'',m.token||'',m.query||'']})
    return page.result
  }
  if(m.type==='stop'){
    for(const job of jobs)if(job.owner===owner)job.stop=true
    return true
  }
  if(jobs.size>=3||[...jobs].some(j=>j.owner!==owner||j.type!=='check'||m.type!=='check'||j.id===m.id))
    throw Error('另一个任务正在运行，请等待结束')
  if(!['check','run'].includes(m.type)||!/^MS4wLjAB[A-Za-z0-9_-]{8,150}$/.test(m.id)) throw Error('用户标识异常')
  const url=root+m.id
  const j={owner,stop:false,type:m.type,id:m.id}
  jobs.add(j)
  let tab,keep=false,refreshed=false,redirected=''
  try {
    tab=await chrome.tabs.create({url,active:false,windowId:s.tab.windowId})
    j.tabId=tab.id
    if(j.early?.tabId===tab.id)j.network=j.early.failure
    let retries=0
    for(let i=0;;i++){
      await sleep(800)
      if(j.stop) throw Error('已停止')
      const src=await chrome.tabs.get(owner)
      if(targetPath(src.url)!==root+'self') throw Error('原页面已切换')
      const t=await chrome.tabs.get(tab.id)
      try{
      if(m.type==='check'&&j.network&&t.status==='complete'&&(!t.url||targetPath(t.url)===url||t.url.startsWith('chrome-error://')))
        throw Error('net::ERR_CONNECTION_FAILED')
      if(i>=30){
        if(m.type!=='check')throw Error('主页加载超时，已暂停')
        if(t.status==='complete'&&targetPath(t.url)===url){
          const warning=await navigationIssue(t)
          if(warning){keep=true;throw Error(warning)}
        }
        throw Error('net::ERR_TIMED_OUT')
      }
      if(t.status!=='complete' && (m.type==='run'||targetPath(t.url)!==url)) continue
      if(targetPath(t.url)!==url){
        if(t.active||m.type!=='check')throw Error('主页已切换，本次操作已暂停')
        const issue=await navigationIssue(t)
        if(issue){keep=true;throw Error(issue)}
        if(j.stop)throw Error('已停止')
        redirected=t.url
        if(!refreshed){
          refreshed=true
          await sleep(1500)
          const current=await chrome.tabs.get(tab.id)
          if(j.stop)throw Error('已停止')
          if(current.active||current.url!==t.url)continue
          const lateIssue=await navigationIssue(current)
          if(lateIssue){keep=true;throw Error(lateIssue)}
          if(j.stop)throw Error('已停止')
          await chrome.tabs.update(tab.id,{url})
          i=-1
          continue
        }
        return skipped('重新打开后仍跳转，已跳过')
      }
      redirected=''
      let data
      try{data=await read(tab.id,m.id)}catch(e){
        if(t.status!=='complete'&&m.type==='check') continue
        throw e
      }
      const page=data?.page
      // The empty-state message can render before the profile relationship arrives.
      if(!data?.user&&page?.header&&i<16)continue
      const ready=page?.header&&page.value&&(page.hidden||page.empty||page.items.some(a=>a.time&&!a.pin)||data.post?.items?.length)
      if(m.type==='run'&&(!data?.user||!data?.post)&&i<12)continue
      if(!ready && i<12)continue
      if(!page?.value&&!data?.user&&i<24)continue
      if(j.stop) throw Error('已停止')
      let snapshot
      try{snapshot=await chrome.tabs.sendMessage(tab.id,{type:'inspect',data,id:m.id})}
      catch(e){
        if(m.type==='check'&&/Receiving end does not exist|message port closed/i.test(e.message))continue
        throw e
      }
      if(snapshot.block){keep=true;throw Error(snapshot.block)}
      if(data?.user?.id===m.id&&(snapshot.listOnly||m.searchPreview)){
        const handle=String(data.user.handle||'')
        snapshot.searchHandle=/^[a-zA-Z0-9._-]{2,80}$/.test(handle)?handle:''
        snapshot.searchName=data.user.name
      }
      if(m.type==='check'&&snapshot.retry&&!refreshed&&!t.active&&!j.stop){
        const current=await chrome.tabs.get(tab.id)
        if(current.active||targetPath(current.url)!==url)continue
        const issue=await navigationIssue(current)
        if(issue){keep=true;throw Error(issue)}
        if(j.stop)throw Error('已停止')
        refreshed=true
        await chrome.tabs.reload(tab.id)
        i=-1
        continue
      }
      if(m.type==='check' || !snapshot.safe || !snapshot.tags.some(x=>m.tags.includes(x))) return snapshot
      const fresh=await read(tab.id,m.id)
      if(j.stop) throw Error('已停止')
      return await chrome.tabs.sendMessage(tab.id,{type:'act',id:m.id,data:fresh,tags:m.tags})
      }catch(e){
        if(m.type!=='check'||keep||!networkError.test(e.message))throw e
        const eligible=c=>!c.active&&(targetPath(c.url)===url||c.url?.startsWith('chrome-error://')||(!c.url&&(j.network||c.status==='loading')))
        if(!eligible(t)){keep=true;throw Error('主页已切换，请检查后台标签页后继续')}
        if(retries>=3){
          j.failed=true
          return skipped('网络异常或超时，重试 3 次仍未成功，已跳过')
        }
        const delay=[2,4,8][retries++]
        chrome.tabs.sendMessage(owner,{type:'networkRetry',attempt:retries,delay}).catch(()=>{})
        for(let n=0;n<delay&&!j.stop;n++)await sleep(1000)
        const current=await chrome.tabs.get(tab.id)
        const parent=await chrome.tabs.get(owner)
        if(j.stop)throw Error('已停止')
        if(targetPath(parent.url)!==root+'self')throw Error('原页面已切换')
        if(current.active){keep=true;throw Error('后台主页已切到前台，请检查后继续')}
        if(!eligible(current)||current.url!==t.url){i=-1;continue}
        if(t.status!=='complete'&&current.status==='complete'){i=-1;continue}
        if(current.status==='complete'&&targetPath(current.url)===url){
          const warning=await navigationIssue(current).catch(err=>{
            if(!networkError.test(err.message)&&!j.network)throw err
          })
          if(warning){keep=true;throw Error(warning)}
        }
        if(j.stop)throw Error('已停止')
        j.network=false
        await chrome.tabs.update(tab.id,{url})
        i=-1
      }
    }
  } catch(e){
    if(m.type==='check'&&tab&&/No tab with id|tab was closed/i.test(e.message)){
      await chrome.tabs.get(owner)
      return {retry:true,safe:false,tags:[],note:'后台主页已关闭'}
    }
    throw e
  } finally {
    if(tab&&!keep) try {
      const current=await chrome.tabs.get(tab.id)
      if(!current.active && (targetPath(current.url)===url||redirected&&current.url===redirected||j.failed&&(!current.url||current.url.startsWith('chrome-error://')))) await chrome.tabs.remove(tab.id)
    } catch {}
    jobs.delete(j)
  }
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
  handle(m,s).then(value=>reply({value}),e=>reply({error:e.message}))
  return true
})
