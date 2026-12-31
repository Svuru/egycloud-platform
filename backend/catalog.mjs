// Explicit publication list. No discovery of account repositories or client-provided URLs.
export const projects = [
  ['msryyn','msryyn-fy-lswyd'], ['fitness','fitness-sport'],
  ['khutwa','khutwa-freelance'], ['bobo','bobo-kids']
]
const root = 'https://api.github.com/repos/Svuru/'
async function read(path, request) {
  const res = await request(root + path, {
    headers: {Accept:'application/vnd.github+json','User-Agent':'EgyCloud-Catalog/1'},
    redirect:'error', signal:AbortSignal.timeout(15000)
  })
  if (!res.ok) throw Error('GitHub HTTP ' + res.status)
  return res.json()
}
export async function inspect([id, slug], request = fetch) {
  const repo = await read(slug, request)
  const full = 'Svuru/' + slug
  if (repo.full_name !== full || repo.private !== false || repo.visibility !== 'public')
    throw Error('Not a confirmed public repository')
  const repository = 'https://github.com/' + full
  const base = {id,repository,updatedAt:repo.pushed_at ?? null,
    releasesUrl:repository + '/releases', releases:[], latest:null, releaseStatus:'unavailable'}
  try {
    const rows = await read(slug + '/releases?per_page=30', request)
    if (!Array.isArray(rows)) throw Error('Unexpected release response')
    const releases = rows.filter(r => r.draft === false && r.prerelease === false &&
      typeof r.tag_name === 'string' && r.tag_name && Number.isFinite(Date.parse(r.published_at)))
      .sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at))
      .map(r=>({
        tag:r.tag_name, publishedAt:r.published_at,
        url:repository + '/releases/tag/' + encodeURIComponent(r.tag_name),
        assets:(r.assets || []).filter(a=>a.state==='uploaded' && Number.isSafeInteger(a.size) &&
          a.size>0 && /^[\w.-]+\.(apk|zip)$/i.test(a.name) && !/debug/i.test(a.name) &&
          a.browser_download_url===repository+'/releases/download/'+encodeURIComponent(r.tag_name)+'/'+a.name)
          .map(a=>({name:a.name,bytes:a.size,url:a.browser_download_url}))
      }))
    return {...base,releases,latest:releases[0]??null,releaseStatus:releases.length?'available':'empty'}
  } catch { return base }
}
export async function catalog(request = fetch) {
  const results = await Promise.allSettled(projects.map(p=>inspect(p,request)))
  const items = results.filter(r=>r.status==='fulfilled').map(r=>r.value)
  if (!items.length) throw Error('No verified public sources')
  return {schemaVersion:1,generatedAt:new Date().toISOString(),
    partial:items.length!==projects.length || items.some(i=>i.releaseStatus==='unavailable'),items}
}
