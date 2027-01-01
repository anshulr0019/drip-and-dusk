// Writes the store's default About, ordering and FAQ text into dist/index.html, so search engines and AI assistants that do not
// run scripts can read it. app.mjs replaces it with the owner's saved text. Usage: node scripts/home-text.mjs (rerun after editing defaults in core.mjs).
import {readFileSync,writeFileSync} from 'node:fs';
import {defaults} from '../dist/core.mjs';
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
export function fillHome(html,settings=defaults().settings){
 for(const key of ['about','ordering','shipping','payment'])html=html.replace(new RegExp(`(<p[^>]*id="${key}-text"[^>]*>)[^<]*(</p>)`),(_,a,b)=>a+esc(settings[key])+b);
 const faq=settings.faq.split('\n').filter(Boolean).map(line=>{const [q,...a]=line.split('|');return `<details><summary>${esc(q)}</summary><p>${esc(a.join('|'))}</p></details>`}).join('');
 return html.replace(/(<div id="faq-list" class="faq-list">)[\s\S]*?(<\/div>)/,(_,a,b)=>a+faq+b);
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){const file=new URL('../dist/index.html',import.meta.url);writeFileSync(file,fillHome(readFileSync(file,'utf8')));}
