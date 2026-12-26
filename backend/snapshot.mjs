import {catalog} from './catalog.mjs'
import {writeFile,rename} from 'node:fs/promises'
const result = await catalog()
for (const item of result.items) console.log(item.id,item.releaseStatus,item.releases.length)
if (result.partial) throw Error('Incomplete response. Existing snapshot preserved.')
const path = new URL('./catalog.v1.json',import.meta.url)
const temp = new URL('./catalog.v1.json.tmp',import.meta.url)
await writeFile(temp,JSON.stringify(result,null,2)+'\n')
await rename(temp,path)
