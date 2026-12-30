import { readFile, readdir } from 'node:fs/promises';
import { parse } from 'yaml';

// Explicit correspondences for series created before the P-numbered roadmap.
// A match proves that a draft exists, not that every requirement is complete.
const alternate = {
 P032:['DB-MODEL'], P034:['DB-NORMALIZATION'], P035:['DB-INDEXES'],
 P037:['DB-TRANSACTIONS'], P038:['DB-CONCURRENCY'], P039:['DB-CACHE'],
 P040:['DB-STORAGE'], P041:['DB-MIGRATIONS'], P042:['DESIGN-REQUIREMENTS'],
 P049:['DIST-IDEMPOTENCY'], P052:['DIST-OUTBOX'],
 P121:['LLMOPS-TRACES','LLMOPS-COSTS'],
};
const root=new URL('../',import.meta.url);
const roadmap=await readFile(new URL('docs/roadmap-editorial-ingenieria-paysafe-ia.md',root),'utf8');
const entries=[...roadmap.matchAll(/^####\s+(P\d{3})\.\s+(.+)$/gm)].map(([,id,title])=>({id,title}));
if(entries.length!==175 || new Set(entries.map(e=>e.id)).size!==175)throw new Error('Review roadmap headings and expected count');
const directory=new URL('src/content/posts/es/',root);const files=(await readdir(directory)).filter(f=>/\.mdx?$/.test(f)).sort();
const posts=[];
for(const file of files){
 const text=await readFile(new URL(file,directory),'utf8');const match=text.match(/^---\s*\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
 if(!match)continue;
 let front;try{front=parse(match[1]);}catch(error){throw new Error(`Invalid frontmatter in ${file}: ${error.message}`);}
 if(typeof front?.id==='string')posts.push({id:front.id,file,draft:front.draft===true});
}
const rows=entries.map(({id,title})=>{
 const ids=alternate[id];
 const matches=ids ? ids.map(alias=>{const found=posts.filter(p=>p.id===alias);if(found.length!==1)throw new Error(`${id}: expected one ${alias}, found ${found.length}`);return found[0];})
  :posts.filter(post=>post.id===id||post.id.startsWith(`${id}-`));
 return {id,title,match:ids?'explicit-series-ids':'numbered-id',posts:matches};
});
const missing=rows.filter(row=>row.posts.length===0);
const summary={roadmap_items:rows.length,matched:rows.length-missing.length,missing:missing.map(row=>row.id),
 numbered:rows.filter(row=>row.match==='numbered-id'&&row.posts.length).length,explicit_mappings:Object.keys(alternate).length,
 note:'Existence only: does not assess editorial completeness, technical accuracy, labs, translations or publication.'};
if(process.argv.includes('--json'))console.log(JSON.stringify({summary,rows},null,2));
else {console.log(JSON.stringify(summary,null,2));for(const row of missing)console.log(`${row.id} ${row.title}`);}
if(missing.length)process.exitCode=1;
