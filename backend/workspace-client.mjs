// Executed inside the same-origin, nonce-protected owner page.
export function workspaceClient(clientId){
 const el=id=>document.getElementById(id)
 const status=msg=>{el('result').textContent=msg}
 let generation=0,token='',role='',version='',timer,expiry,busy=false
 let familyTag=null,familyBusy=false,sessionEnd=0
 function expired(){
  if(!sessionEnd||Date.now()<sessionEnd)return false
  reset('انتهت الجلسة. سجّل الدخول من جديد.')
  return true
 }
 const pairing=/^#bobo=([a-f0-9]{64})$/.exec(window.location?.hash||'')?.[1]
 if(pairing)window.history.replaceState(null,'','/setup')
 async function deviceAction(action){
  if(role!=='owner'||expired())return
  const headers={},gen=generation
  if(action==='approve'){
   const code=el('code58').value.trim().toLowerCase()
   if(!pairing||code!==pairing.slice(-8)){el('message58').textContent='رمز الهاتف غير مطابق.';return}
   headers['X-Bobo-Device']=pairing;headers['X-Bobo-Confirm']=code
  }else if(!window.confirm('فصل كل الهواتف مع الاحتفاظ بالتقدم؟'))return
  try{
   const r=await request('bobo-device/'+action,{method:'POST',headers})
   if(gen!==generation)return
   if(!r.ok)throw Error()
   el('pair58').hidden=true
   el('code58').value=''
   el('message58').textContent=action==='approve'?'تم الربط. ارجع إلى بوبو.':'تم فصل الهواتف.'
  }catch{if(gen===generation)el('message58').textContent='تعذّر تنفيذ الطلب. راجع الاتصال والحساب.'}
 }
 el('approve58').onclick=()=>deviceAction('approve')
 el('revoke58').onclick=()=>deviceAction('revoke')
 function clearFamily(){
  el('pair58').hidden=true;el('message58').textContent='';el('code58').value=''
  familyTag=null;familyBusy=false
  el('family').hidden=true
  el('familyFile').value=''
  el('familyMessage').textContent=''
 }
 async function familyTransfer(upload){
  if(expired()||role!=='owner'||!token||familyBusy)return
  const current=generation,show=msg=>{if(generation===current)el('familyMessage').textContent=msg}
  familyBusy=true
  try{
   let options={}
   if(upload){
    const file=el('familyFile').files?.[0]
    if(!file||!file.size||file.size>500000)return show('اختر ملف تقدّم بوبو بحجم لا يتجاوز ٥٠٠ كيلوبايت.')
    const body=await file.text()
    if(current!==generation||expired())return
    if(JSON.parse(body)?.format!=='bobo-family-35')return show('الملف ليس نسخة تقدّم من بوبو.')
    if(!window.confirm(familyTag?'استبدال النسخة المحفوظة بالملف المختار؟':'رفع التقدّم إلى مساحة حساب المالك؟'))return
    options={method:'PUT',body,headers:{'Content-Type':'application/json',...(familyTag?{'If-Match':familyTag}:{'If-None-Match':'*'})}}
   }
   show('جارٍ نقل النسخة…')
   if(current!==generation||expired())return
   const response=await request('bobo-progress',options)
   if(current!==generation)return
   if([401,403].includes(response.status))return reset('سجّل الدخول من جديد.')
   if(response.status===412){familyTag=null;return show('توجد نسخة أخرى. نزّلها وراجعها أولًا ثم أعد المحاولة.')}
   if(response.status===404){familyTag=null;return show('لا توجد نسخة محفوظة بعد.')}
   if(!response.ok||!response.headers.get('etag'))throw Error()
   if(!upload){
    const file=await response.blob()
    if(current!==generation)return
    const a=document.createElement('a'),url=URL.createObjectURL(file)
    a.href=url;a.download='BOBO-progress.json'
    try{a.click()}finally{setTimeout(()=>URL.revokeObjectURL(url),20000)}
   }
   familyTag=response.headers.get('etag')
   if(upload)el('familyFile').value=''
   show(upload?'تم حفظ النسخة.':'بدأ التنزيل. افتح الملف من إعدادات الأهل في بوبو.')
  }catch{
   if(current===generation)familyTag=null
   show('تعذّر تأكيد نقل النسخة. راجع الملف والاتصال ونزّل النسخة الحالية قبل الاستبدال.')
  }
  finally{if(current===generation)familyBusy=false}
 }
 el('getFamily').onclick=()=>familyTransfer(false)
 el('saveFamily').onclick=()=>familyTransfer(true)
 function reset(msg){
  clearFamily()
  generation++;sessionEnd=0
  clearInterval(timer);clearTimeout(expiry)
  token=role=version='';busy=false
  el('projects').replaceChildren()
  el('workspace').hidden=true
  el('signin').hidden=false
  el('logout').hidden=true
  status(msg)
 }
 function request(path,options={}){
  return fetch('/api/v1/'+path,{...options,signal:window.AbortSignal?.timeout?.(15000),cache:'no-store',credentials:'omit',redirect:'error',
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
  if(expired()||!token||!role||busy)return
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
  }catch{if(current===generation){
   if(body){version='';el('projects').replaceChildren()}
   status('تعذّر تأكيد المزامنة. اضغط تحديث قبل إعادة المحاولة.')
  }}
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
   el('family').hidden=role!=='owner'
   el('pair58').hidden=role!=='owner'||!pairing
   el('signin').hidden=true;el('logout').hidden=false
   el('workspace').hidden=false
   sessionEnd=Math.min(user.expiresAt*1000,Date.now()+3600000)
   expiry=setTimeout(()=>{if(current===generation)reset('انتهت الجلسة. سجّل الدخول من جديد.')},Math.min(ttl,3600000))
   timer=setInterval(()=>{if(current===generation)resume()},60000)
   await sync()
  }catch{if(current===generation)reset('تعذّر تسجيل الدخول. أعد المحاولة.')}
 }
 function resume(){
  if(!document.hidden&&window.navigator?.onLine!==false)sync()
 }
 window.addEventListener('online',resume)
 document.addEventListener?.('visibilitychange',resume)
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
