import {fetchNotices} from "../../apps/web/lib/data/official.ts"
import {writeFile} from "node:fs/promises"
const rows=await fetchNotices()
console.log(rows.map(n=>[n.language,n.category,n.date,n.title.slice(0,34),n.summary.slice(0,32)]))
if(!rows.some(n=>n.source==="MOI")||!rows.some(n=>n.source==="DMH"))throw Error("Incomplete source coverage")
await writeFile(new URL("../../apps/web/public/data/national/announcements.json",import.meta.url),JSON.stringify(rows,null,2))
