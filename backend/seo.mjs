// Crawlable perfume pages (/perfume/<id>) and the sitemap. The page is the storefront shell with this perfume's title, description,
// share preview (Open Graph) and Product data in <head>; app.mjs then opens the perfume as usual. Relative URLs in the shell are made
// absolute so they still load under /perfume/ (a <base> tag would need base-uri, which the CSP keeps at 'none').
import {sizeLabel,inStock} from '../dist/core.mjs';
const attr=s=>String(s??'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const visible=p=>p&&!p.hidden&&!p.archived;
let shell={until:0,html:''};
export async function storefrontShell(env,fetchExternal,now){
 if(shell.until>now&&shell.html)return shell.html;
 let html='';
 // The live storefront copy is current even when the Worker was deployed earlier; the Worker's own asset copy is the fallback.
 try{const r=await fetchExternal(env.PUBLIC_ORIGIN+'/',{signal:AbortSignal.timeout(8000),headers:{accept:'text/html'}});if(r.ok)html=await r.text()}catch{}
 if(!/<\/head>/i.test(html)&&env.ASSETS){try{const r=await env.ASSETS.fetch(new Request(env.PUBLIC_ORIGIN+'/index.html'));if(r.ok)html=await r.text()}catch{}}
 if(!/<\/head>/i.test(html))throw Object.assign(Error('The storefront page is unavailable.'),{status:503,expose:true});
 shell={until:now+60000,html};return html;
}
export function absolutise(html){
 return html.replace(/(\s(?:src|href|poster)=")(?![a-z][a-z0-9+.-]*:|\/|#)([^"]+)"/gi,'$1/$2"')
  .replace(/(\ssrcset=")([^"]+)"/gi,(_,a,set)=>a+set.split(',').map(part=>part.trim().replace(/^(?![a-z][a-z0-9+.-]*:|\/)/i,'/')).join(', ')+'"');
}
const imageFor=(origin,p)=>/^(assets\/[a-zA-Z0-9._-]+|media\/[a-f0-9]{64}\.(jpg|webp))$/.test(p.image||'')?origin+'/'+p.image:origin+'/assets/khamrah.jpg';
export function perfumeHead(p,origin){
 const url=origin+'/perfume/'+p.id,name=[p.brand,p.name].filter(Boolean).join(' '),size=p.size||p.packLabel?sizeLabel(p):'',title=`${name}${size?' '+size:''}${p.format&&p.format!=='Full bottle'?' '+p.format:''} | Drip & Dusk`;
 const price=!p.enquiryOnly&&Number.isFinite(p.price)&&p.price>0?p.price:null,stock=price!==null&&inStock(p);
 const description=(String(p.description||'').replace(/\s+/g,' ').trim()||`${name}${size?', '+size:''}. Shop at Drip & Dusk.`).slice(0,155);
 const image=imageFor(origin,p);
 const data={'@context':'https://schema.org','@type':'Product',name,image:[image],description,sku:p.id,brand:{'@type':'Brand',name:p.brand||'Drip & Dusk'},url,...(price?{offers:{'@type':'Offer',url,priceCurrency:'INR',price:String(price),availability:'https://schema.org/'+(stock?'InStock':'OutOfStock'),itemCondition:'https://schema.org/NewCondition'}}:{})};
 // Escape "<" so no value can close the data block early.
 const ld=JSON.stringify(data).replace(/</g,'\\u003c');
 return {title,head:`<link rel="canonical" href="${attr(url)}"><meta property="og:type" content="product"><meta property="og:site_name" content="Drip &amp; Dusk"><meta property="og:title" content="${attr(title)}"><meta property="og:description" content="${attr(description)}"><meta property="og:url" content="${attr(url)}"><meta property="og:image" content="${attr(image)}"><meta name="twitter:card" content="summary_large_image">${price?`<meta property="product:price:amount" content="${price}"><meta property="product:price:currency" content="INR">`:''}<script type="application/ld+json">${ld}</script>`,description};
}
export function perfumePage(shellHTML,p,origin){
 let html=absolutise(shellHTML);
 if(!visible(p))return {status:404,html:html.replace(/<\/head>/i,'<meta name="robots" content="noindex"></head>')};
 const {title,head,description}=perfumeHead(p,origin);
 html=html.replace(/<title>[\s\S]*?<\/title>/i,`<title>${attr(title)}</title>`).replace(/<meta name="description" content="[^"]*">/i,`<meta name="description" content="${attr(description)}">`).replace(/<\/head>/i,head+'</head>');
 return {status:200,html};
}
export function sitemap(products,origin){
 const urls=['/',...['privacy','terms','refunds','shipping','contact'].map(x=>'/'+x),...products.filter(visible).map(p=>'/perfume/'+p.id)];
 return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u=>`<url><loc>${attr(origin+u)}</loc></url>`).join('\n')}\n</urlset>\n`;
}
