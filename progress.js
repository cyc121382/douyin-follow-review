// IndexedDB belongs to the extension, not to the visited site.
let progressConnection
function progressDB(){
  if(!progressConnection)progressConnection=new Promise((resolve,reject)=>{
    const req=indexedDB.open('douyin-review-progress',1)
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('meta')
      req.result.createObjectStore('rows')
    }
    req.onerror=()=>{progressConnection=null;reject(req.error)}
    req.onsuccess=()=>{
      const db=req.result
      db.onversionchange=()=>{db.close();progressConnection=null}
      db.onclose=()=>{progressConnection=null}
      resolve(db)
    }
  })
  return progressConnection
}
async function progressRequest(m){
  const key=m.account
  if(!/^[A-Za-z0-9._-]{1,80}$/.test(key||''))throw Error('未确认抖音号，无法访问进度')
  const db=await progressDB()
  const save=m.type==='save'
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(['meta','rows'],save?'readwrite':'readonly')
    const meta=tx.objectStore('meta'),rows=tx.objectStore('rows')
    const head=meta.get(key)
    let result,problem
    tx.onabort=()=>reject(problem||tx.error||Error('本地存档失败，请检查磁盘空间'))
    tx.oncomplete=()=>resolve(result)
    if(!save){
      const all=rows.getAll(IDBKeyRange.bound([key,''],[key,'\uffff']))
      all.onsuccess=()=>{result={...head.result,rows:all.result.sort((a,b)=>a.pos-b.pos)}}
      return
    }
    head.onsuccess=()=>{
      try{
        const rev=head.result?.rev||0
        if(m.rev!==rev)throw Error('其他标签页已更新进度，请刷新本页后继续')
        for(const row of m.rows){
          if(!/^MS4wLjAB[A-Za-z0-9_-]{8,150}$/.test(row.id))throw Error('存档账号标识异常')
          const out={}
          for(const k of ['pos','id','name','checked','scanned','protected','safe','retry','done','removed','listOnly','tags','date','note'])
            if(row[k]!==undefined)out[k]=row[k]
          rows.put(out,[key,row.id])
        }
        result={rev:rev+1,saved:Date.now(),total:m.total}
        meta.put(result,key)
      }catch(e){problem=e;tx.abort()}
    }
  })
}
