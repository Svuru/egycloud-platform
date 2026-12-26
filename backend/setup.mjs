// The Google client ID is public. Do not send the owner allowlist to this page.
export function setup(clientId) {
  const configured=/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(clientId||'')
  const nonce=crypto.randomUUID()
  return new Response(`<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>Egy Cloud • Google</title>
  <style nonce="${nonce}">body{font:17px/1.9 system-ui;color:#12294e;background:#f2f7ff;margin:8vh auto;width:min(92%,560px)}main{background:white;border-radius:20px;padding:24px}output{overflow-wrap:anywhere;white-space:pre-wrap}h1{color:#1557bf}</style>
  <main><h1>Egy Cloud</h1><p>التحقق من حساب Google لا يمنح صلاحية الإدارة تلقائيًا. رقم الحساب يظهر لك فقط. لا تشاركه في مستودع عام.</p>
  <div id="signin"></div><output id="result" aria-live="polite">${configured?'جارٍ تحميل تسجيل الدخول…':'لم يتم إعداد معرّف Google بعد.'}</output></main>
  ${configured?`<script nonce="${nonce}">
  const result=document.querySelector('output')
  async function check({credential}){
    result.textContent='جارٍ التحقق…'
    try {
      const headers={Authorization:'Bearer '+credential}
      const r=await fetch('/api/v1/identify',{headers})
      if(!r.ok)throw Error()
      const {subject}=await r.json()
      const me=await fetch('/api/v1/me',{headers})
      const status=me.ok?'الصلاحية الحالية '+(await me.json()).role:'لم تُمنح صلاحية لهذا الحساب بعد.'
      result.textContent=status+'\\nGoogle sub\\n'+subject
    }catch{result.textContent='تعذّر التحقق. أعد المحاولة.'}
  }
  window.addEventListener("load",function(){
    google.accounts.id.initialize({client_id:${JSON.stringify(clientId)},callback:check})
    google.accounts.id.renderButton(document.getElementById('signin'),{theme:'outline',size:'large'})
    result.textContent=''
  })
  </script><script nonce="${nonce}" src="https://accounts.google.com/gsi/client" defer></script>`:''}</html>`,
  {headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Cross-Origin-Opener-Policy':'same-origin-allow-popups',
    'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; script-src 'nonce-"+nonce+"' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; style-src 'nonce-"+nonce+"' https://accounts.google.com/gsi/style; object-src 'none'; base-uri 'none'"}})
}
