// Also injected independently when the profile tab changes address.
function pageWarning(){
  const displayed=e=>{
    const r=e.getBoundingClientRect()
    if(r.width<2||r.height<2||r.bottom<=0||r.right<=0||r.top>=innerHeight||r.left>=innerWidth)return false
    for(let p=e;p;p=p.parentElement){
      const s=getComputedStyle(p)
      if(s.visibility==='hidden'||s.display==='none'||s.opacity==='0')return false
    }
    return true
  }
  const challenge='iframe[src*="captcha"],#captcha_container'
  for(const e of document.querySelectorAll(challenge)){
    if(!displayed(e))continue
    if(e.tagName==='IFRAME'||e.innerText?.trim()||Array.from(e.querySelectorAll('iframe,canvas,img')).some(displayed))
      return '主页显示安全验证，请在保留的标签页完成验证后继续'
  }
  const message=text=>{
    if(/访问过于频繁|操作过于频繁|访问太频繁|操作太频繁/.test(text))return '抖音提示访问频繁，请稍后继续'
    if(/安全验证|完成验证|拖动滑块|请进行验证/.test(text))return '主页显示安全验证，请在保留的标签页完成验证后继续'
    if(/请先登录|登录后查看|验证码登录|登录已过期/.test(text))return '抖音提示需要登录，请登录后继续'
    return ''
  }
  for(const e of document.querySelectorAll('[role="alert"],[role="dialog"],[aria-modal="true"],[class*="toast"],[class*="captcha"]')){
    if(!displayed(e))continue
    const msg=message(e.innerText?.slice(0,400)||'')
    if(msg)return msg
  }
  const body=document.body?.innerText||''
  if(!/抖音号/.test(body))return message(body.slice(0,1500))
  return message(body.split('\n').filter(s=>/^\s*(?:安全验证|请完成验证|请先登录|访问过于频繁|操作过于频繁|请拖动滑块)/.test(s)&&s.length<80).join('\n'))
}
