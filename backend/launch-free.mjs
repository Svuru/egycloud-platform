import {spawnSync} from 'node:child_process'
import {createInterface} from 'node:readline/promises'
import {setTimeout as delay} from 'node:timers/promises'

const cfg=' --config wrangler.free.jsonc'
const windows=process.platform==='win32'
const wrangler='npx --yes wrangler@4.92.0 '
function run(args){
  // Commands are fixed strings. Credentials are only entered at provider prompts.
  const result=spawnSync(wrangler+args,{shell:true,stdio:'inherit',
    env:{...process.env,WRANGLER_SEND_METRICS:'false'}})
  if(result.status!==0)throw Error('Wrangler stopped. Check Cloudflare before continuing.')
}
async function ask(question) {
  const ui=createInterface({input:process.stdin,output:process.stdout})
  try{return (await ui.question(question+' ')).trim()}finally{ui.close()}
}
function open(url){
  console.log(url)
  if(windows)spawnSync('rundll32.exe',['url.dll,FileProtocolHandler',url])
}
async function health(origin){
  for(let i=0;i<5;i++){
    try{
      const response=await fetch(origin+'/api/v1/health',{redirect:'error',signal:AbortSignal.timeout(6000)})
      const data=await response.json()
      if(response.ok&&data.backend==='egy-cloud'&&data.storage==='sqlite')return data
    }catch{}
    await delay(2500)
  }
  throw Error('Cannot verify the Worker. Check the address and restart with RESUME.')
}
async function start(){
  run('deploy --dry-run'+cfg)
  if(process.argv.includes('--check'))return
  run('login')
  run('whoami')
  console.log('Verify Workers Free on the intended account. Do not enter billing details.')
  const action=await ask('Type FREE for a NEW egycloud-api-free Worker or RESUME for your existing deployment. Anything else stops.')
  if(!['FREE','RESUME'].includes(action))return
  if(action==='FREE')run('deploy'+cfg)
  const origin=(await ask('Paste the https://egycloud-api-free.<your-subdomain>.workers.dev URL only:')).replace(/\/$/,'')
  if(!/^https:\/\/egycloud-api-free\.[a-z0-9-]+\.workers\.dev$/.test(origin))throw Error('Unexpected origin')
  const status=await health(origin)
  if(status.configured){open(origin+'/setup');return}
  console.log('Google Auth Platform: create a Web application client. Add this exact Authorized JavaScript origin:',origin)
  open('https://console.cloud.google.com/auth/clients')
  if(await ask('Type READY when you have the Web Client ID. Do NOT use the client secret.')!=='READY')return
  console.log('Enter Google Web Client ID at the Wrangler prompt.')
  run('secret put GOOGLE_CLIENT_ID'+cfg)
  open(origin+'/setup')
  if(await ask('Sign in with the owner Google account. Type OWNER if the displayed Google sub is yours.')!=='OWNER')return
  console.log('Enter that Google sub at the Wrangler prompt, never in chat.')
  run('secret put OWNER_SUB'+cfg)
  if(!(await health(origin)).configured)throw Error('Configuration not confirmed. Wait for rollout and check /api/v1/health.')
  console.log('Verify /setup displays owner for the intended Google account.')
  open(origin+'/setup')
}
start().catch(e=>{console.error(e.message);process.exitCode=1})
