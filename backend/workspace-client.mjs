// Executed inside the same-origin, nonce-protected owner page.
export function workspaceClient(clientId){
 const el=id=>document.getElementById(id)
 const status=msg=>{el('result').textContent=msg}
 let generation=0,token='',role='',version='',timer,expiry,busy=false
 function reset(msg){
  generation++
  clearInterval(timer);clearTimeout(expiry)
  token=role=version='';busy=false
  el('projects').replaceChildren()
  el('workspace').hidden=true
  el('signin').hidden=false
  el('logout').hidden=true
  status(msg)
 }
 function request(path,options={}){
  return fetch('/api/v1/'+path,{...options,cache:'no-store',credentials:'omit',redirect:'error',
   headers:{...options.headers,Authorization:'Bearer '+token}})
 }
 function display(snapshot){
  const rows=[]
  for(const p of snapshot.projects){
   const section=document.createElement('section'),title=document.createElement('h2')
   title.textContent=p.name;section.append(title)
   for(const task of p.tasks){
    const label=document.createElement('label'),box=document.createElement('input')
    box.type='checkbox';box.checked=task.done
    box.disabled=role!=='owner'&&(role!=='editor'||p.visible)
    box.onchange=()=>{
     box.checked=task.done
     if(box.disabled||busy||!section.isConnected)return
     sync('projects/'+encodeURIComponent(p.id)+'/tasks/'+encodeURIComponent(task.id),{title:task.title,done:!task.done})
    }
    label.append(box,document.createTextNode(task.title));section.append(label)
   }
   rows.push(section)
  }
  el('projects').replaceChildren(...rows)
  el('workspace').hidden=false
  status('الصلاحية '+role+' · تمت المزامنة · النسخة '+snapshot.revision)
 }
 async function sync(path='sync',body){
  if(!token||!role||busy)return
  const current=generation
  busy=true
  try{
   const options=body?{method:'PUT',headers:{'Content-Type':'application/json','If-Match':version},body:JSON.stringify(body)}:
     {headers:version?{'If-None-Match':version}:{}}
   const r=await request(path,options)
   if(current!==generation)return
   if(r.status===401||r.status===403)return reset('سجّل الدخول من جديد.')
   if(r.status===304){status('الصلاحية '+role+' · البيانات محدّثة');return}
   if(r.status===412){
    version='';el('projects').replaceChildren()
    status('اتغيّرت البيانات على جهاز تاني. اضغط تحديث وراجع المهمة قبل المحاولة.')
    return
   }
   if(!r.ok)throw Error()
   const snapshot=await r.json()
   if(current!==generation)return
   const tag=r.headers.get('etag')
   if(!Number.isSafeInteger(snapshot.revision)||tag!=='"'+snapshot.revision+'"')throw Error()
   display(snapshot);version=tag
  }catch{if(current===generation)status('تعذّر تأكيد المزامنة. اضغط تحديث قبل إعادة المحاولة.')}
  finally{if(current===generation)busy=false}
 }
 async function check({credential}){
  reset('جارٍ التحقق…')
  const current=generation
  token=credential
  try{
   const r=await request('me')
   if(current!==generation)return
   if(r.status===403||r.status===503){
    const result=await request('identify')
    if(!result.ok)throw Error()
    const {subject}=await result.json()
    if(current===generation)reset('الحساب غير مفعّل للإدارة. رقم حسابك الخاص للإعداد فقط '+subject)
    return
   }
   if(!r.ok)throw Error()
   const user=await r.json()
   if(current!==generation)return
   const ttl=user.expiresAt*1000-Date.now()
   if(!Number.isFinite(ttl)||ttl<=0||!['viewer','editor','owner'].includes(user.role))throw Error()
   role=user.role
   el('signin').hidden=true;el('logout').hidden=false
   el('workspace').hidden=false
   expiry=setTimeout(()=>reset('انتهت الجلسة. سجّل الدخول من جديد.'),Math.min(ttl,3600000))
   timer=setInterval(()=>{if(!document.hidden)sync()},60000)
   await sync()
  }catch{if(current===generation)reset('تعذّر تسجيل الدخول. أعد المحاولة.')}
 }
 el('refresh').onclick=()=>sync()
 el('logout').onclick=()=>{reset('تم تسجيل الخروج.');window.google?.accounts.id.disableAutoSelect()}
 window.addEventListener('pagehide',()=>reset('سجّل الدخول من جديد.'))
 window.addEventListener('load',()=>{
  if(!window.google?.accounts?.id)return status('تعذّر تحميل تسجيل الدخول من Google. تحقق من الاتصال.')
  window.google.accounts.id.initialize({client_id:clientId,callback:check})
  window.google.accounts.id.renderButton(el('signin'),{theme:'outline',size:'large'})
  status('')
 })
}
