import {SignJWT,jwtVerify} from 'jose'

const secret=env=>new TextEncoder().encode(env.DOWNLOAD_SECRET||'')
export async function issue(env,path){
  const key=secret(env)
  if(key.length<32)return null
  return new SignJWT({path}).setProtectedHeader({alg:'HS256'})
    .setAudience('egy-file').setIssuedAt().setExpirationTime('60s').sign(key)
}
export async function valid(env,path,token){
  const key=secret(env)
  if(key.length<32||!token)return false
  try{
    const {payload}=await jwtVerify(token,key,{algorithms:['HS256'],audience:'egy-file',
      requiredClaims:['exp','iat'],maxTokenAge:'60s'})
    return payload.path===path
  }catch{return false}
}
