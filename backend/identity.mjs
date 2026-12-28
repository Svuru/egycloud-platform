import {createRemoteJWKSet,jwtVerify} from 'jose'

const google = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))
export async function identity(request,env,key=google,identifyOnly=false) {
  if (!env.GOOGLE_CLIENT_ID || (!identifyOnly&&!env.OWNER_SUB)) return {status:503}
  const bearer = /^Bearer ([^ ]+)$/i.exec(request.headers.get('authorization') || '')
  if (!bearer) return {status:401}
  let user
  try {
    const {payload} = await jwtVerify(bearer[1],key,{
      algorithms:['RS256'], issuer:['accounts.google.com','https://accounts.google.com'],
      audience:env.GOOGLE_CLIENT_ID, requiredClaims:['sub','iat','exp'], maxTokenAge:'1h'
    })
    if (!payload.sub || typeof payload.sub!=='string' || payload.email_verified!==true ||
      (payload.azp && payload.azp!==env.GOOGLE_CLIENT_ID)) return {status:401}
    user=payload
  } catch {return {status:401}}
  if(identifyOnly)return {subject:user.sub}
  const member = list => (list||'').split(',').map(s=>s.trim()).includes(user.sub)
  const role = user.sub===env.OWNER_SUB?'owner':member(env.EDITOR_SUBS)?'editor':
    member(env.VIEWER_SUBS)?'viewer':null
  return role?{role,expiresAt:user.exp}:{status:403}
}
