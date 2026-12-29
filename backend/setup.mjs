import {workspaceClient} from './workspace-client.mjs'
// The Google client ID is public. Do not send the owner allowlist to this page.
export function setup(clientId) {
  const configured=/^[A-Za-z0-9._-]+\.apps\.googleusercontent\.com$/.test(clientId||'')
  const nonce=crypto.randomUUID()
  return new Response(`<!doctype html><html dir="rtl" lang="ar"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>Egy Cloud • Google</title>
  <style nonce="${nonce}">body{font:17px/1.9 system-ui;color:#12294e;background:#f2f7ff;margin:8vh auto;width:min(92%,560px)}main{background:white;border-radius:20px;padding:24px}output{overflow-wrap:anywhere;white-space:pre-wrap}h1{color:#1557bf}button,label{font:inherit;padding:10px;display:block}button[hidden]{display:none}section{border-top:1px solid #cadaed;margin-top:18px}button{background:#1557bf;color:white;border:0;border-radius:12px;margin:12px 0}label{overflow-wrap:anywhere}input{width:20px;height:20px;vertical-align:middle}</style>
  <main><h1>Egy Cloud</h1><p>التحقق من حساب Google لا يمنح صلاحية الإدارة تلقائيًا. رقم الحساب يظهر لك فقط. لا تشاركه في مستودع عام.</p>
  <div id="signin"></div><output id="result" aria-live="polite">${configured?'جارٍ تحميل تسجيل الدخول…':'لم يتم إعداد معرّف Google بعد.'}</output>
  <button id="logout" hidden>تسجيل الخروج</button>
  <div id="workspace" hidden><button id="refresh">تحديث</button><section id="family" hidden><h2>تقدّم بوبو</h2>
  <div id="pair58" hidden><label>اكتب الحروف والأرقام الثمانية الظاهرة في تطبيق بوبو على هاتفك فقط. لا توافق على رابط من شخص آخر. يسمح الربط بقراءة ودمج تقدّم العائلة لمدة ٣٠ يومًا. <input id="code58" maxlength="8" autocomplete="off" dir="ltr"></label><button id="approve58">ربط هاتفي</button></div>
  <button id="revoke58">فصل كل هواتف بوبو</button><output id="message58" aria-live="polite"></output>
  <p>نسخة خاصة بالمالك. احفظ ملف التقدّم من إعدادات الأهل في بوبو ثم اختاره هنا. لا تشمل النسخة التسجيلات أو الرسومات. استرجاعها على الهاتف يحتاج تأكيد الدمج داخل التطبيق.</p>
  <button id="getFamily">تنزيل النسخة المحفوظة</button>
  <label>ملف التقدّم <input type="file" id="familyFile" accept=".json,application/json"></label>
  <button id="saveFamily">رفع نسخة التقدّم</button><output id="familyMessage" role="status"></output></section>
  <div id="projects"></div></div></main>
  ${configured?`<script nonce="${nonce}">
  (${workspaceClient.toString()})(${JSON.stringify(clientId)})
  </script><script nonce="${nonce}" src="https://accounts.google.com/gsi/client" defer></script>`:''}</html>`,
  {headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Cross-Origin-Opener-Policy':'same-origin-allow-popups',
    'Content-Security-Policy':"default-src 'self'; frame-ancestors 'none'; script-src 'nonce-"+nonce+"' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; style-src 'nonce-"+nonce+"' https://accounts.google.com/gsi/style; object-src 'none'; base-uri 'none'"}})
}
