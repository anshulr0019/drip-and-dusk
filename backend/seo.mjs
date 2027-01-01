// Crawlable perfume pages (/perfume/<id>) and the sitemap. The page is the storefront shell with this perfume's title, description,
// share preview (Open Graph) and Product data in <head>; app.mjs then opens the perfume as usual. Relative URLs in the shell are made
// absolute so they still load under /perfume/ (a <base> tag would need base-uri, which the CSP keeps at 'none').
import {sizeLabel,inStock,priceLabel} from '../dist/core.mjs';
import {notePyramid} from '../dist/fragrance-notes.mjs';
import {verifiedForFinder} from '../dist/scent-matching.mjs';
import {defaultDelivery} from '../dist/store-settings.mjs';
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
const jsonLd=data=>`<script type="application/ld+json">${JSON.stringify(data).replace(/</g,'\\u003c')}</script>`; // "<" is escaped so no value can close the data block early.
const rupees=paise=>'₹'+new Intl.NumberFormat('en-IN',{maximumFractionDigits:2}).format(paise/100);
const nameOf=p=>[p.brand,p.name].filter(Boolean).join(' ');
const sizeOf=p=>p.size||p.packLabel?sizeLabel(p):'';
// Mirrors the published Shipping and Refund pages: dispatch in 1–3 working days, 3–7 in transit, no change-of-mind returns.
const day=(min,max)=>({'@type':'QuantitativeValue',minValue:min,maxValue:max,unitCode:'DAY'});
function offerTerms(price,delivery){
 const free=delivery.feePaise===0||Number.isInteger(delivery.freeAbovePaise)&&price*100>=delivery.freeAbovePaise;
 return {shippingDetails:{'@type':'OfferShippingDetails',shippingRate:{'@type':'MonetaryAmount',value:String(free?0:delivery.feePaise/100),currency:'INR'},shippingDestination:{'@type':'DefinedRegion',addressCountry:'IN'},deliveryTime:{'@type':'ShippingDeliveryTime',handlingTime:day(1,3),transitTime:day(3,7)}},
  hasMerchantReturnPolicy:{'@type':'MerchantReturnPolicy',applicableCountry:'IN',returnPolicyCategory:'https://schema.org/MerchantReturnNotPermitted'}};
}
export function perfumeHead(p,origin,{delivery=defaultDelivery}={}){
 const url=origin+'/perfume/'+p.id,name=nameOf(p),size=sizeOf(p),price=!p.enquiryOnly&&Number.isFinite(p.price)&&p.price>0?p.price:null,title=`${name}${size?' '+size:''}${p.format&&p.format!=='Full bottle'?' '+p.format:''}${price?' Price in India':''} | Drip & Dusk`;
 const stock=price!==null&&inStock(p);
 const about=(String(p.description||'').replace(/\s+/g,' ').trim()||`${name}${size?', '+size:''}. Shop at Drip & Dusk.`),description=((price?`Buy ${name}${size?' '+size:''} at ${rupees(price*100)}. `:'')+about).slice(0,155);
 const image=imageFor(origin,p);
 const data={'@context':'https://schema.org','@type':'Product',name,image:[image],description:about.slice(0,5000),sku:p.id,brand:{'@type':'Brand',name:p.brand||'Drip & Dusk'},url,category:'Perfume',...(size?{size}:{}),...(price?{offers:{'@type':'Offer',url,priceCurrency:'INR',price:String(price),availability:'https://schema.org/'+(stock?'InStock':'OutOfStock'),itemCondition:'https://schema.org/NewCondition',seller:{'@type':'OnlineStore','@id':origin+'/#store',name:'Drip & Dusk'},...offerTerms(price,delivery)}}:{})};
 const crumbs={'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:'Drip & Dusk',item:origin+'/'},{'@type':'ListItem',position:2,name:name+(size?' '+size:''),item:url}]};
 return {title,head:`<link rel="canonical" href="${attr(url)}"><meta property="og:type" content="product"><meta property="og:site_name" content="Drip &amp; Dusk"><meta property="og:title" content="${attr(title)}"><meta property="og:description" content="${attr(description)}"><meta property="og:url" content="${attr(url)}"><meta property="og:image" content="${attr(image)}"><meta name="twitter:card" content="summary_large_image">${price?`<meta property="product:price:amount" content="${price}"><meta property="product:price:currency" content="INR">`:''}${jsonLd(data)}${jsonLd(crumbs)}`,description};
}
/** The perfume's facts as plain HTML, so search engines and AI assistants that do not run scripts can read them. Visitors see it
 * for the moment before app.mjs opens the same perfume, which then removes it. */
export function perfumeSummary(p,products=[],{delivery=defaultDelivery}={}){
 const name=nameOf(p),size=sizeOf(p),priced=!p.enquiryOnly&&Number.isFinite(p.price)&&p.price>0,pyramid=verifiedForFinder(p)&&p.notePyramid?notePyramid(p):null;
 const row=(k,v)=>v?`<div><dt>${k}</dt><dd>${attr(v)}</dd></div>`:'',list=key=>pyramid?.[key]?.length?pyramid[key].join(', '):'';
 const link=x=>`<li><a href="/perfume/${attr(x.id)}">${attr([nameOf(x),sizeOf(x),x.format!=='Full bottle'?x.format:''].filter(Boolean).join(' '))}</a> ${attr(priceLabel(x))}</li>`;
 const shown=products.filter(x=>visible(x)&&x.id!==p.id),sizes=p.group?shown.filter(x=>x.group===p.group):[],more=shown.filter(x=>x.brand===p.brand&&!sizes.includes(x)).slice(0,8);
 const fee=delivery.feePaise===0?'Delivery is free across India.':`Delivery across India costs ${rupees(delivery.feePaise)}${Number.isInteger(delivery.freeAbovePaise)?`, free on orders of ${rupees(delivery.freeAbovePaise)} or more`:''}.`;
 return `<article class="perfume-summary" id="perfume-summary"><nav aria-label="Breadcrumb"><a href="/">Drip &amp; Dusk</a> / ${attr(name)}</nav><h1>${attr(name+(size?' '+size:''))}</h1>${p.description?`<p>${attr(p.description)}</p>`:''}<dl>${row('Price',priced?priceLabel(p):'Ask for the current price')}${row('Availability',priced?(inStock(p)?'In stock':'Sold out'):'Ask us to confirm')}${row('Format',p.format)}${row('Concentration',p.concentration)}${row('Top notes',list('top'))}${row('Heart notes',list('heart'))}${row('Base notes',list('base'))}${row('Suits',p.pairing)}</dl>${priced?`<p>${fee} Orders are usually dispatched within 1–3 working days and take 3–7 working days to arrive.</p>`:''}${sizes.length?`<h2>Other sizes of ${attr(name)}</h2><ul>${sizes.map(link).join('')}</ul>`:''}${more.length?`<h2>More from ${attr(p.brand)}</h2><ul>${more.map(link).join('')}</ul>`:''}</article>`;
}
export function perfumePage(shellHTML,p,origin,{settings,products=[]}={}){
 // The homepage's own canonical link, share preview and store data must not appear on a perfume's page.
 let html=absolutise(shellHTML.replace(/<!-- home-meta:start -->[\s\S]*?<!-- home-meta:end -->\n?/,''));
 if(!visible(p))return {status:404,html:html.replace(/<\/head>/i,'<meta name="robots" content="noindex"></head>')};
 const delivery=settings?.delivery||defaultDelivery,{title,head,description}=perfumeHead(p,origin,{delivery});
 html=html.replace(/<title>[\s\S]*?<\/title>/i,()=>`<title>${attr(title)}</title>`).replace(/<meta name="description" content="[^"]*">/i,()=>`<meta name="description" content="${attr(description)}">`)
  .replace(/<\/head>/i,()=>head+'</head>').replace(/<main id="storefront">/,m=>m+perfumeSummary(p,products,{delivery}));
 return {status:200,html};
}
export function sitemap(products,origin){
 const urls=['/',...['privacy','terms','refunds','shipping','contact'].map(x=>'/'+x),...products.filter(visible).map(p=>'/perfume/'+p.id)];
 return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u=>`<url><loc>${attr(origin+u)}</loc></url>`).join('\n')}\n</urlset>\n`;
}
