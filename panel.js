const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const visible=e=>e.getClientRects().length && getComputedStyle(e).visibility==='visible'
const labels=()=>Array.from(document.querySelectorAll('button,[role=button],[data-e2e*="follow"],[class*="followBtn"],[class*="follow-button"]')).filter(visible)
const txt=e=>e.innerText?.trim().replace(/\s/g,'')||''
function inspect(m){
  const u=m.data?.user, post=m.data?.post
  const text=document.body.innerText
  const warning=pageWarning()
  if(warning)return {block:warning}
  if(location.pathname.replace(/\/$/,'')!='/user/'+m.id)return {block:'主页地址已变化，无法确认目标账号，已暂停'}
  const banner=Array.from(document.querySelectorAll('[role=alert],[class*="banNotice"],[class*="punish"],[class*="ban-tip"],[class*="warning"],[class*="notice"],[class*="Notice"],[data-e2e*="ban"]'))
    .filter(e=>visible(e)&&txt(e).length<160 && !e.closest('a,[data-e2e*="signature"]'))
    .map(txt).filter(v=>/账号|用户|帐号|违规/.test(v)).join(' ')
  const {tags,date,hasPage}=pageResult(m.id,m.data,banner)
  if(!u&&!hasPage&&!/抖音号|互关|互粉|关注了你|双向关注|相互关注/.test(text)&&
      /^\s*(?:该)?(?:用户|账号|帐号)(?:不存在|已注销|已被注销)[。！!]?\s*$/m.test(text))
    return {tags:['用户不存在'],date:'',safe:false,listOnly:true,note:'仅可通过关注列表复核，无法确认单向关系时跳过'}
  if(!u && !tags.length&&!hasPage) return {retry:true,safe:false,tags:[],note:'网页未显示作品栏，资料也未返回'}
  if(!u||u.id!==m.id)return {tags,date,safe:false,retry:true,note:'未获取目标账号关系，已保护'}
  if(u.follow===0&&!labels().some(e=>txt(e)==='已关注'))
    return {tags:[],date:'',safe:false,removed:true,note:'复核时已不再关注'}
  if(u.fan===1||u.follow===2)return {tags,date,safe:false,protected:true,note:'互关或对方关注了你，已保护'}
  if(!single(u))return {tags,date,safe:false,note:'未确认单向关注，已保护'}
  if(/互相关注|相互关注|互关|关注了你|双向关注|互粉/.test(text))return {tags,date,safe:false,note:'网页含互关提示，已保护'}
  const candidates=labels().filter(e=>txt(e)==='已关注' && !e.closest('a,li,aside,nav'))
    .filter(e=>{
      for(let p=e.parentElement;p && p!==document.body;p=p.parentElement){
        if(txt(p).length>1800) break
        if(p.innerText.includes(u.name) && /抖音号|获赞/.test(p.innerText) && p.innerText.includes('粉丝')) return true
      }
      return false
    })
  const buttons=candidates.filter(b=>!candidates.some(other=>other!==b&&b.contains(other)))
  const listOnly=!buttons.length&&tags.length>0
  return {tags,date,safe:buttons.length===1,button:buttons[0],listOnly,
    note:listOnly?'主页无按钮，需在关注列表复核':buttons.length!==1?'未确认主页按钮':tags.length||date?'':'证据不足'}
}
async function profile(m){
  const {button,...state}=inspect(m)
  if(m.type!=='act'||!state.safe||!state.tags.some(t=>m.tags.includes(t))) return state
  if(document.querySelector('[role=dialog]') || !button.isConnected || button.disabled) return {...state,safe:false,note:'页面有弹窗或按钮不可用'}
  const parent=button.parentElement
  button.click()
  for(let i=0;i<12;i++){
    await sleep(400)
    if(/取消关注后|确定取消关注|是否取消关注|互相关注|操作频繁|安全验证/.test(document.body.innerText)) break
    if(parent.isConnected && labels().some(b=>parent.contains(b)&&/^\+?关注$/.test(txt(b)))){
      await sleep(600)
      if(parent.isConnected && labels().some(b=>parent.contains(b)&&/^\+?关注$/.test(txt(b))))
        return {done:true,tags:state.tags,safe:false,note:'页面已显示关注'}
    }
  }
  return {block:'已点击，结果未确认。请手动核对该主页，任务已停止'}
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
  if(s.id!==chrome.runtime.id || !['inspect','act'].includes(m.type)) return
  profile(m).then(reply,e=>reply({block:e.message}))
  return true
})
async function ask(type,extra={}){
  const r=await chrome.runtime.sendMessage({type,...extra})
  if(r.error) throw Error(r.error)
  return r.value
}
function mount(){
  const host=document.createElement('div')
  document.documentElement.append(host)
  const ui=host.attachShadow({mode:'closed'})
  ui.innerHTML=`<style>
  :host{all:initial;position:fixed;right:12px;bottom:28px;z-index:2147483647;font:14px/1.6 "Microsoft YaHei",sans-serif;color:#f6f7ff}
  [hidden]{display:none!important}
  section{background:#1c2030;width:min(360px,90vw);padding:16px;border:1px solid #565c71;border-radius:16px;box-shadow:0 8px 35px #0006;max-height:calc(100vh - 72px);overflow:auto}
  button,input{font:inherit}button{cursor:pointer;border:0;border-radius:8px;padding:6px 10px;margin:3px;background:#384059;color:white}
  button:disabled{opacity:.4}#open,#scan{background:#097e74}#run{background:#b62b4a}
  small,#status{display:block;color:#b8c7db;margin:7px 0}a{color:#86e2d9}#rows{overflow:auto;max-height:36vh}
  article{border-top:1px solid #414758;padding:7px 0;overflow-wrap:anywhere}label{display:inline-block;margin-right:6px}#status{white-space:pre-line}input[type=number]{width:50px}
  </style><button id="open">关注筛查</button><section hidden>
  <button id="fold" style="float:right">收起</button><b>关注筛查 1.8.1 · 互关保护</b>
  <button id="preview" hidden>只读核对本页</button><div id="result"></div>
  <small id="saved">打开面板后自动恢复本机进度</small>
  <small>有存档时直接继续筛查，无需打开关注列表。恢复时不会勾选或取关。</small>
  <button id="more">读取全部列表</button><button id="load">同步当前列表</button>
  <label>并发 <select id="parallel"><option>1</option><option selected>2</option><option>3</option></select></label>
  <button id="scan">继续筛查（不会取关）</button><button id="retry">重试失败</button><button id="stop">停止</button>
  <button id="review">复核候选（只读）</button>
  <div id="status"></div><b>筛选条件</b>（仅控制显示）<div id="filters"></div>
  <label><input type="checkbox" id="other">显示未命中和跳过的账号</label>
  <small>打开关注弹窗并留空搜索框。主页无按钮时会自动搜抖音号或昵称并核对 ID。试搜会只读访问主页。</small>
  <button id="all">全选本页可操作项</button><button id="none">清空勾选</button>
  <div id="pages"><button id="prev">上一页</button><span id="pageNum"></span><button id="next">下一页</button></div>
  <div id="rows"></div><button id="run">取关所选</button>
  <small>仅操作已确认的单向关注。日期为可见作品最新日期。停止无法撤销已发出的点击。</small></section>`
  const $=s=>ui.querySelector(s), on=(id,fn)=>$('#'+id).onclick=e=>{if(e.isTrusted) fn()}
  const users=new Map(), selected=new Set(), filters=new Map()
  let busy=false,stop=false,info='请先读取列表',total=0,pageIndex=0,pageRows=[]
  chrome.runtime.onMessage.addListener((m,s)=>{
    if(s.id===chrome.runtime.id&&m.type==='networkRetry'&&busy&&!stop){
      info='主页网络异常，'+m.delay+' 秒后重试（'+m.attempt+'/3），仍失败将跳过'
      status()
    }
  })
  const self=()=>location.pathname==='/user/self'
  let account='',rev=0,restoring=null,saving=Promise.resolve(),saveError='',identityNode=null
  function currentAccount(){
    if(!self())return ''
    const parse=s=>s?.match(/抖音号\s*[:：]\s*([A-Za-z0-9._-]{1,80}?)(?=\s|$|IP属地)/)?.[1]||''
    if(identityNode?.isConnected){
      const found=parse(identityNode.innerText)
      if(found)return found
    }
    const header=document.querySelector?.('[data-e2e="user-info"],[data-e2e="user-detail"],h1')
    for(let e=header;e&&e!==document.body;e=e.parentElement){
      if(e.textContent.length>4000)break
      const found=parse(e.innerText)
      if(found){identityNode=e;return found}
    }
    const top=document.body.innerText.slice(0,1800)
    const found=parse(top)
    if(found&&/粉丝/.test(top)&&/获赞/.test(top)){
      const nodes=document.querySelectorAll?.('span,p')||[]
      for(const e of nodes){
        if(e.textContent.length<160&&e.textContent.includes('抖音号')&&parse(e.innerText)===found){identityNode=e;break}
      }
      return found
    }
    return ''
  }
  function assertAccount(){
    if(!account||currentAccount()!==account)throw Error('抖音号变化或主页尚未加载，请回到原账号并刷新')
    if(saveError)throw Error(saveError)
  }
  function savedLabel(time){
    $('#saved').textContent=time?'已保存至本机 · '+new Date(time).toLocaleString():'当前账号暂无存档，读取列表后自动保存'
  }
  async function restore(){
    if(restoring)return restoring
    if(account){assertAccount();return}
    restoring=(async()=>{
      $('#saved').textContent='正在确认抖音号并读取存档…'
      let key=currentAccount()
      for(let n=0;!key&&self()&&n<12;n++){await sleep(400);key=currentAccount()}
      if(!key)throw Error('未识别到抖音号，请等我的主页加载后再打开面板')
      const data=await ask('resume',{account:key})
      if(key!==currentAccount())throw Error('账号已切换，请重新打开面板')
      selected.clear()
      total=data.total||0
      rev=data.rev||0
      for(const row of data.rows){
        if(row.listOnly&&row.retry&&!row.done&&!row.protected&&!row.removed&&
           row.note?.startsWith('未取关，请先在关注弹窗加载到该账号'))
          Object.assign(row,{retry:false,note:'上次未加载到，重新勾选确认后将自动搜索'})
        if(!row.done&&!row.protected&&row.note==='互关或关系不明，已保护'&&row.tags?.includes('无作品')){
          Object.assign(row,{safe:false,retry:true})
        }
        if(!row.done&&!row.protected&&row.note==='已跳过，条件变化或无法确认'&&row.date?.includes('未确认空作品提示')){
          Object.assign(row,{safe:false,retry:true,note:'上次未取关，可点重试失败重新筛查'})
        }
        users.set(row.id,row)
      }
      account=key
      savedLabel(data.saved)
      info=users.size?'已恢复上次进度，点击继续筛查即可':'请先读取列表'
      draw()
    })()
    try{await restoring}finally{restoring=null}
  }
  function persist(rows){
    if(!rows.length)return saving
    const items=rows.map(u=>({...u}))
    $('#saved').textContent='正在保存至本机…'
    saving=saving.then(async()=>{
      const data=await ask('save',{account,rev,total,rows:items})
      rev=data.rev
      savedLabel(data.saved)
    }).catch(e=>{
      saveError=saveError||'进度未保存，已暂停。'+e.message
      $('#saved').textContent=saveError
      throw e
    })
    return saving
  }
  const sync=()=>{
    const other=/^\/user\/MS4wLjAB[A-Za-z0-9_-]+$/.test(location.pathname)
    host.hidden=!self()&&!other
    $('#preview').hidden=!other
    $('#open').textContent=other?'核对主页':'关注筛查'
    if(other!==ui.wasOther){
      ui.wasOther=other
      for(const el of ui.querySelectorAll('section > :not(#fold):not(b):not(#preview):not(#result)'))el.hidden=other
      $('#result').textContent=''
      $('#result').hidden=!other
    }
    if(!self()&&busy)cancel()
    if(self()&&account&&!$('section').hidden){
      const key=currentAccount()
      if(key&&key!==account){
        if(busy)cancel()
        selected.clear()
        $('section').hidden=true
        $('#open').hidden=false
        $('#open').textContent='账号已切换，请刷新'
      }
    }
  }
  on('preview',async()=>{
    const id=location.pathname.split('/')[2]
    try{
      const data=await ask('preview',{id})
      const r=inspect({id,data})
      $('#result').textContent=r.block||[r.date,...r.tags,r.note,'识别卡片 '+(data.page?.items.length||0)].filter(Boolean).join(' · ')
    }catch(e){$('#result').textContent=e.message}
  })
  sync();setInterval(sync,1000)
  on('open',()=>{
    if(self()&&account&&currentAccount()!==account){
      $('#open').textContent='账号已切换，请刷新'
      return
    }
    $('section').hidden=false;$('#open').hidden=true
    if(self())restore().catch(e=>{$('#saved').textContent=e.message})
  })
  on('fold',()=>{$('section').hidden=true;$('#open').hidden=false})
  for(const t of ['180天未更新','无作品','禁言','禁止关注','用户不存在']){
    const l=document.createElement('label'),c=document.createElement('input')
    c.type='checkbox';c.checked=true;c.onchange=()=>{selected.clear();draw()}
    filters.set(t,c);l.append(c,t);$('#filters').append(l)
  }
  const matches=u=>u.tags?.filter(t=>filters.get(t)?.checked)||[]
  const can=u=>(u.safe||u.listOnly)&&matches(u).length&&!u.done&&!u.removed&&!u.retry&&!u.protected
  const counts={scanned:0,protected:0,pending:0,available:0,done:0,removed:0,failed:0}
  function countUser(u,sign){
    if(u.scanned)counts.scanned+=sign
    if(u.protected)counts.protected+=sign
    if(!u.checked)counts.pending+=sign
    if(can(u))counts.available+=sign
    if(u.done)counts.done+=sign
    if(u.removed)counts.removed+=sign
    if(u.retry&&!u.protected)counts.failed+=sign
  }
  let offset=0
  function status(){
    $('#status').textContent='已读取 '+users.size+'/'+(total||'?')+' · 已查主页 '+counts.scanned+' · 互关保护 '+counts.protected+'\n待查 '+counts.pending+' · 可选 '+counts.available+' · 已勾选 '+selected.size+' · 已取关 '+counts.done+'\n'+info
    $('#status').textContent+='\n复核已不再关注 '+counts.removed
    $('#review').disabled=busy
    const failed=counts.failed
    $('#retry').textContent='重试失败 ('+failed+')'
    $('#retry').disabled=busy||!failed
    $('#run').textContent='取关已勾选账号（'+selected.size+'）'
    $('#run').disabled=busy||!selected.size
  }
  function draw(){
    for(const k in counts)counts[k]=0
    for(const u of users.values())countUser(u,1)
    $('#rows').replaceChildren()
    const filtered=[...users.values()].filter(u=>u.checked&&((!u.done&&!u.removed&&matches(u).length)||$('#other').checked))
    const pages=Math.max(1,Math.ceil(filtered.length/50))
    pageIndex=Math.min(pageIndex,pages-1)
    $('#pages').hidden=pages===1
    $('#prev').disabled=pageIndex===0
    $('#next').disabled=pageIndex===pages-1
    $('#pageNum').textContent=(pageIndex+1)+' / '+pages
    pageRows=filtered.slice(pageIndex*50,pageIndex*50+50)
    for(const u of pageRows){
      const row=document.createElement('article'),c=document.createElement('input'),a=document.createElement('a')
      c.type='checkbox';c.disabled=busy||!can(u);c.checked=selected.has(u.id)
      c.onchange=()=>{if(c.checked)selected.add(u.id);else selected.delete(u.id);status()}
      a.href='https://www.douyin.com/user/'+encodeURIComponent(u.id);a.target='_blank';a.rel='noopener';a.textContent=u.name
      row.append(c,a,document.createElement('br'),[...(u.tags||[]),u.date,u.note].filter(Boolean).join(' · '))
      if(u.listOnly&&!u.done&&!u.removed&&!u.protected){
        const preview=document.createElement('button')
        preview.textContent='试搜（只读）'
        preview.disabled=busy
        preview.onclick=async e=>{
          if(!e.isTrusted||busy)return
          busy=true;stop=false;draw()
          try{const result=await fromList(u,true);info=result.block||result.note}
          catch(err){info=err.message}
          finally{busy=false;draw()}
        }
        row.append(preview)
      }
      $('#rows').append(row)
    }
    for(const el of ui.querySelectorAll('#load,#more,#scan,#all,#none,#parallel,#filters input')) el.disabled=busy
    status()
  }
  $('#other').onchange=draw
  on('prev',()=>{pageIndex=Math.max(0,pageIndex-1);draw();$('#rows').scrollTop=0})
  on('next',()=>{pageIndex++;draw();$('#rows').scrollTop=0})
  on('all',()=>{for(const u of pageRows)if(can(u))selected.add(u.id);draw()})
  on('none',()=>{selected.clear();draw()})
  async function load(allowEmpty=false,scroll=false){
    assertAccount()
    if(!scroll||!total){
      const body=document.body.innerText
      const count=body.match(/关注\s*[(（]\s*([\d,]+)\s*[)）]/)
      if(!count)throw Error('请打开个人主页的关注弹窗')
      total=Number(count[1].replace(/,/g,''))
      if(/安全验证|完成验证|访问过于频繁|操作过于频繁|请先登录/.test(body))throw Error('需要登录或验证，请在抖音页面检查后继续')
    }
    let result
    try{result=await ask('list',{scroll,offset})}catch(e){
      if(!chrome.runtime?.id)throw Error('扩展已更新，请刷新抖音网页')
    }
    const cached=result?.cached||[]
    const page=result?.rows?result:readFollowingRows(scroll)
    if(page.block)throw Error(page.block)
    assertAccount()
    const changed=new Map()
    const list=[...cached,...page.rows]
    for(const u of list){
      if(!/^MS4wLjAB[A-Za-z0-9_-]{8,150}$/.test(u.id)) continue
      if(!users.has(u.id)){
        const fresh={id:u.id,name:u.name,pos:users.size}
        users.set(u.id,fresh)
        changed.set(u.id,fresh)
        countUser(fresh,1)
      }
      if((u.fan===1||u.follow===2)&&!users.get(u.id).protected){
        countUser(users.get(u.id),-1)
        Object.assign(users.get(u.id),{checked:true,protected:true,safe:false,note:'互关保护'})
        countUser(users.get(u.id),1)
        selected.delete(u.id)
        changed.set(u.id,users.get(u.id))
      }
    }
    await persist([...changed.values()])
    if(Number.isInteger(page.offset))offset=page.offset
    info='网页数据 '+cached.length+' 条 · 弹窗识别 '+page.rows.length+' 条（已去重）'
    if(!users.size&&!allowEmpty)throw Error((page.error||'当前页未识别到账号标识')+'。请点「读取全部列表」。')
    return page
  }
  function cancel(){stop=true;ask('stop').catch(()=>{});info='正在停止';status()}
  on('stop',cancel)
  async function fromList(u,preview=false,profile={}){
    assertAccount()
    const lookup=query=>ask('list',{target:u.id,token,query})
    let token=crypto.randomUUID()
    if(!preview){
      const hit=await lookup('')
      if(hit.block||hit.protected||hit.target)return verifyList(u,hit,token,false)
    }
    const inputs=Array.from(document.querySelectorAll('input')).filter(e=>visible(e)&&/搜索.*抖音号/.test(e.placeholder))
    const input=inputs[0]
    if(inputs.length!==1||input.value||input.disabled||input.readOnly||!/关注\s*[(（][\d,]+[)）]/.test(document.body.innerText))
      return {block:'请打开关注弹窗并留空搜索框，已停止'}
    if(preview){
      info='只读查询最新抖音号和昵称…';status()
      profile=await ask('check',{id:u.id,tags:[],searchPreview:true})
      if(profile.block||profile.protected||profile.removed)return profile
    }
    const queries=[...new Set([profile.searchHandle,profile.searchName?.trim(),u.name?.trim()].filter(Boolean))]
    if(!queries.length)return {note:'没有可搜索的昵称'}
    for(const query of queries){
      const result=await searchList(query)
      if(!result.miss)return result
    }
    return {note:'未匹配到原账号 ID，可能已改名、不再关注或搜索结果不完整'}
    async function searchList(query){
      if(!input.isConnected||input.value||!visible(input))return {block:'搜索框已改变，已停止'}
      const set=value=>{
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value)
        input.dispatchEvent(new Event('input',{bubbles:true}))
      }
      const unchanged=()=>input.isConnected&&input.value===query&&visible(input)
      const interrupted={block:'搜索框已变化或任务已停止，未点击'}
      assertAccount()
      if(stop||pageWarning())return {block:pageWarning()||'已停止'}
      info='正在关注弹窗搜索 '+query+'，按账号 ID 核对';status()
      let preserve=false,found=false
      try{
        set(query)
        for(let i=0;i<10;i++){
          await sleep(i?450:750)
          assertAccount()
          if(stop||!unchanged())return interrupted
          const warning=pageWarning()
          if(warning)return {block:warning}
          token=crypto.randomUUID()
          const hit=await lookup(query)
          if(stop||!unchanged())return interrupted
          if(hit.block||hit.protected||hit.target===u.id){
            preserve=!preview&&hit.target===u.id
            const result=await verifyList(u,hit,token,preview)
            preserve=!!result.block&&!preview
            return result
          }
          found=found||hit.found
        }
        return found?{note:'搜索到账号，但无法确认单向关系或唯一按钮'}:{miss:true}
      }finally{
        if(!preserve&&unchanged()&&currentAccount()===account)set('')
      }
    }
  }
  async function verifyList(u,hit,token,preview){
    if(hit.block||hit.protected||hit.target!==u.id)return {block:hit.block,protected:!!hit.protected,note:hit.note||hit.error||'列表未确认'}
    const rows=document.querySelectorAll('[data-dy-review-row="'+token+'"]')
    const buttons=document.querySelectorAll('[data-dy-review-button="'+token+'"]')
    const row=rows[0],button=buttons[0]
    const valid=()=>row?.isConnected&&button?.isConnected&&row.contains(button)&&visible(button)&&
      row.innerText.includes(hit.name)&&!/(互关|互粉|相互关注|双向关注|关注了你)/.test(row.innerText)
    assertAccount()
    const warning=pageWarning()
    if(warning)return {block:warning}
    if(stop||(!preview&&(!selected.has(u.id)||!can(u)))||rows.length!==1||buttons.length!==1||!valid()||
       !button.matches('button,[role=button],div,span')||button.closest('a,:disabled,[aria-disabled=true]')||
       txt(button)!=='已关注'||!/关注\s*[(（][\d,]+[)）]/.test(document.body.innerText))
      return {note:'列表已变化或按钮不可用'}
    if(preview)return {note:'试搜成功，已核对 '+hit.name+' 的 ID、单向关系和列表按钮，未点击'}
    button.click()
    let seen=false
    for(let i=0;i<10;i++){
      await sleep(500)
      if(stop||!valid()||pageWarning()||/确定取消关注|是否取消关注|取消关注后|操作频繁/.test(document.body.innerText))break
      const changed=/^\+?关注$/.test(txt(button))
      if(changed&&seen)return {done:true,listOnly:false,note:'关注列表按钮已变为关注'}
      seen=changed
    }
    return {block:'已点击列表按钮，结果待核对。请检查关注弹窗，未计为成功'}
  }
  async function work(mode){
    if(busy||!self())return
    try{await restore();assertAccount()}catch(e){$('#saved').textContent=e.message;return}
    if(busy)return
    const approved=new Set()
    if(mode==='run'){
      const chosen=[...users.values()].filter(u=>selected.has(u.id)&&can(u))
      if(!chosen.length)return
      const names=chosen.slice(0,10).map(u=>u.name).join('、')+(chosen.length>10?' 等':'')
      if(!confirm('确认取关你勾选的 '+chosen.length+' 个账号？\n'+names+'\n主页无按钮或用户不存在时会尝试关注列表。互关或关系不明的账号会跳过。取消不会改变关注关系。'))return
      for(const u of chosen)approved.add(u.id)
    }
    busy=true;stop=false;draw()
    try{
      const initial=mode==='more'||mode==='load'||!users.size||mode==='run'
        ?await load(mode==='more'):null
      if(mode==='load')return
      if(mode==='more'){
        // A restored account count does not mean the live dialog has loaded those rows.
        const refill=users.size>=total
        let stale=0,lastHeight=initial.height,reason=''
        let reached=initial.end
        while(!stop&&self()&&(refill?!reached:users.size<total)){
          const before=users.size
          const page=await load(true,stale===3||stale===7?'back':stale===10?'recheck':true)
          if(page.error?.includes('搜索框'))throw Error(page.error)
          stale=before===users.size&&page.height===lastHeight?stale+1:0
          lastHeight=page.height
          info=(refill?'正在重新加载关注弹窗':'读取中，还差 '+Math.max(0,total-users.size)+' 个')+(stale>1?'，等待网页加载（'+stale+'/12）':'')
          status()
          if(!refill&&users.size>=total)break
          if(page.end&&stale>=3){
            reached=true
            await load(true,'recheck')
            reason='网页已显示到底'
            break
          }
          if(stale>=12){reason=page.error||'网页没有继续返回新账号';break}
          await sleep(stale<2?340:Math.min(4500,stale*600))
        }
        info=stop?'已停止，点击读取全部列表可继续':refill?(reached?'关注弹窗已到底，历史记录保留':reason+'，可继续加载'):users.size===total?'已读齐 '+total+' 个账号，可以开始筛查':users.size>total?'关注总数有变化，请核对列表':reason+'，仍差 '+(total-users.size)+' 个。可继续读取或先筛查已读取账号。'
        return
      }
      const batch=[...users.values()].filter(u=>!u.done&&!u.removed&&!u.protected&&(
        mode==='run'?approved.has(u.id)&&selected.has(u.id)&&can(u):
        mode==='review'?u.checked&&(u.tags?.length||/主页按钮|用户不存在|已注销/.test(u.note)):
        mode==='retry'?u.retry:!u.checked))
      if(mode!=='run'){
        const lanes=Math.min(batch.length,Math.max(1,Math.min(3,Number($('#parallel').value)||2)))
        let cursor=0,finished=0,failed=0,streak=0,pause=null,fatal=''
        async function cooldown(){
          for(let left=30;left>0&&!stop&&!fatal;left--){
            info='连续读取失败，'+left+' 秒后自动继续（'+finished+'/'+batch.length+'）'
            status()
            await sleep(1000)
          }
        }
        async function lane(k){
          if(k)await sleep(k*650)
          while(!stop&&!fatal&&self()&&cursor<batch.length){
            if(pause){await pause;continue}
            const u=batch[cursor++]
            info='筛查进度 '+finished+'/'+batch.length+' · 同时检查 '+(cursor-finished)+' 个'
            status()
            try{
              assertAccount()
              const res=await ask('check',{id:u.id,tags:matches(u)})
              if(res.block)throw Error(res.block)
              const retry=!!res.retry
              countUser(u,-1)
              const previous=u.tags
              Object.assign(u,{listOnly:false,removed:false,safe:false,date:'',tags:[]},res,{checked:true,scanned:!retry,retry,done:false})
              if(retry&&previous?.length)u.tags=previous
              selected.delete(u.id)
              finished++
              if(retry){failed++;streak++;u.safe=false;u.note+='，可重试'}
              else streak=0
              countUser(u,1)
              await persist([u])
              if(streak>=3&&!pause&&cursor<batch.length){
                streak=0
                pause=cooldown().finally(()=>{pause=null})
              }
              if(!pause)info='筛查进度 '+finished+'/'+batch.length+' · 失败 '+failed
              if(matches(u).length||pageRows.includes(u)||$('#other').checked&&finished%10===0)draw()
              else status()
            }catch(e){
              if(!fatal&&!stop){fatal=e.message;await ask('stop').catch(()=>{})}
              return
            }
            if(cursor<batch.length&&!stop&&!fatal)await sleep(1200)
          }
        }
        await Promise.all(Array.from({length:lanes},(_,k)=>lane(k)))
        if(pause)await pause
        info=fatal|| (stop?'已停止，保留当前进度':batch.length?'本次完成 '+finished+' 个，跳过 '+failed+' 个读取失败项。未执行取关。':'暂无待筛查账号')
        return
      }
      let i=0,completed=0
      for(const u of batch){
        if(stop||!self())break
        assertAccount()
        info='复核取关 '+(++i)+'/'+batch.length+' '+u.name;status()
        const old=u.tags
        await persist([{...u,safe:false,retry:true,note:'上次操作结果待核对，请重试筛查'}])
        if(stop||!self())break
        assertAccount()
        let res=await ask('run',{id:u.id,tags:matches(u)})
        if(res.listOnly&&!res.safe&&!res.block&&!res.retry&&!res.protected&&!res.done&&
           res.tags.some(t=>matches(u).includes(t))&&selected.has(u.id)&&!stop){
          res={...res,...await fromList(u,false,res)}
        }
        selected.delete(u.id)
        if(res.block){Object.assign(u,{safe:false,listOnly:false,retry:true,note:res.block});await persist([u]);throw Error(res.block)}
        Object.assign(u,{listOnly:false},res,{checked:true,scanned:true,retry:false})
        if(res.done)completed++
        else if(!res.removed){
          u.tags=old
          u.safe=false
          u.retry=!u.protected&&!res.listOnly
          u.note='未取关，'+(res.note||'未再次确认筛选条件')+'。可重新筛查'
        }
        await persist([u])
        draw()
        if(i<batch.length&&!stop)await sleep(1500)
      }
      info=stop?'已停止':'本次已取关 '+completed+' 个，跳过 '+(i-completed)+' 个。重试失败只重新筛查'
    }catch(e){info=stop?'已停止':e.message}
    finally{busy=false;draw()}
  }
  for(const id of ['load','more','scan','retry','review','run'])on(id,()=>work(id==='scan'?'check':id))
  draw()
}
mount()
