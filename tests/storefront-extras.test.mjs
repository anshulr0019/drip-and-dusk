// Back-in-stock alerts, order lookup by number and phone, crawlable perfume pages with the sitemap, and bulk packing slips.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setup} from './support.mjs';
import {absolutise,perfumeHead,perfumeSummary} from '../backend/seo.mjs';
import {fillHome} from '../scripts/home-text.mjs';
import {packingSlips,slipReady,labelReady} from '../dist/owner-orders.mjs';
const soldOut='mehas-monarch-bottle';
const shellHTML=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
test('a sold-out perfume takes a back-in-stock request once per phone, and only the owner sees and clears them',async t=>{
 const s=setup(t),ask=(body,headers)=>s.request('/api/stock-alerts',{method:'POST',body:{productId:soldOut,phone:'98765 43210',consent:true,...body},headers});
 assert.equal((await s.DB.prepare('SELECT quantity FROM products WHERE id=?').bind(soldOut).first()).quantity,0);
 assert.equal((await ask()).status,200);assert.equal((await ask({phone:'+91 9876543210'})).status,200,'same number again is accepted');
 assert.equal(await s.count('SELECT COUNT(*) n FROM stock_alerts'),1,'but stored once');
 assert.equal((await ask({phone:'12345'})).status,400);assert.equal((await ask({consent:false})).status,400);
 assert.equal((await ask({productId:'khamrah-bottle'})).status,409,'in-stock perfumes do not take alerts');assert.equal((await ask({productId:'no-such-perfume'})).status,404);
 assert.equal((await s.request('/api/admin/stock-alerts')).status,401,'guests cannot read numbers');
 const list=await s.owner('/api/admin/stock-alerts',undefined,'GET');assert.equal(list.status,200);assert.deepEqual(list.data.alerts.map(a=>[a.productId,a.phone,a.notifiedAt]),[[soldOut,'919876543210',null]]);
 const mark=await s.owner('/api/admin/stock-alerts/notified',{ids:[list.data.alerts[0].id]});assert.equal(mark.data.marked,1);
 assert.ok((await s.owner('/api/admin/stock-alerts',undefined,'GET')).data.alerts[0].notifiedAt);
 assert.equal((await s.owner('/api/admin/stock-alerts/notified',{ids:['not-an-id']})).status,400);
});
test('customers find their order with its number and checkout phone; anything else gets one neutral message',async t=>{
 const s=setup(t,{mode:'live'}),o=(await s.order({phone:'9876501234'})).data,ref=(await s.row(o.id)).ref,find=body=>s.request('/api/orders/lookup',{method:'POST',body});
 const ok=await find({ref:ref.toLowerCase(),phone:'+91 98765 01234'});assert.equal(ok.status,200);assert.equal(ok.data.trackingPath,'#track/'+o.id+'/'+o.token);
 const wrongPhone=await find({ref,phone:'9876509999'}),wrongRef=await find({ref:'DD-AAAAAAAAAAAA',phone:'9876501234'});
 assert.equal(wrongPhone.status,404);assert.equal(wrongRef.status,404);assert.equal(wrongPhone.data.error,wrongRef.data.error);
 assert.equal((await find({ref:'hello',phone:'9876501234'})).status,400);
});
test('perfume pages carry their own title, description, share preview and product data, with every asset path absolute',async t=>{
 const s=setup(t,{fetchExternal:async url=>{assert.equal(url,'http://127.0.0.1:4190/');return new Response(shellHTML,{headers:{'content-type':'text/html'}})}});
 const page=await s.request('/perfume/khamrah-bottle');assert.equal(page.status,200);const html=page.data;
 assert.match(html,/<title>Lattafa Khamrah 100 ml Price in India \| Drip &amp; Dusk<\/title>/);assert.match(html,/<link rel="canonical" href="http:\/\/127\.0\.0\.1:4190\/perfume\/khamrah-bottle">/);
 assert.match(html,/property="og:image" content="http:\/\/127\.0\.0\.1:4190\/assets\//);assert.equal((html.match(/<meta name="description"/g)||[]).length,1);
 const ld=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);assert.equal(ld['@type'],'Product');assert.equal(ld.offers.priceCurrency,'INR');assert.match(ld.offers.availability,/InStock/);
 assert.match(html,/href="\/style\.css"/);assert.match(html,/src="\/app\.mjs"/);assert.doesNotMatch(html,/(?:src|href)="(?!\/|#|https?:|data:|mailto:)[a-z]/i,'no relative paths left');
 assert.match(page.headers.get('content-security-policy')||'',/default-src 'self'/);
 const missing=await s.request('/perfume/no-such-perfume');assert.equal(missing.status,404);assert.match(missing.data,/noindex/);
 const sold=await s.request('/perfume/'+soldOut);assert.match(sold.data,/OutOfStock/);
});
test('a perfume page states its facts in plain HTML and never inherits the homepage tags',async t=>{
 const s=setup(t,{fetchExternal:async()=>new Response(shellHTML,{headers:{'content-type':'text/html'}})}),html=(await s.request('/perfume/khamrah-bottle')).data;
 for(const tag of ['rel="canonical"','property="og:title"','property="og:image"'])assert.equal(html.split(tag).length,2,tag+' appears once');
 assert.doesNotMatch(html,/home-meta|"@type":"WebSite"/);
 assert.match(html,/<article class="perfume-summary"[\s\S]*<h1>Lattafa Khamrah 100 ml<\/h1>[\s\S]*Top notes[\s\S]*<\/article>/);assert.match(html,/More from Lattafa/);
 const [product,crumbs]=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
 assert.equal(crumbs['@type'],'BreadcrumbList');assert.equal(product.offers.shippingDetails.shippingRate.currency,'INR');assert.match(product.offers.hasMerchantReturnPolicy.returnPolicyCategory,/NotPermitted/);
});
test('shipping data follows the owner delivery charge, and summary text is escaped',()=>{
 const p={id:'x',brand:'A',name:'<img src=x>',price:100,size:50,format:'Full bottle',quantity:1,available:true};
 const rate=delivery=>JSON.parse(perfumeHead(p,'https://shop.test',{delivery}).head.match(/ld\+json">([\s\S]*?)<\/script>/)[1]).offers.shippingDetails.shippingRate.value;
 assert.equal(rate({feePaise:9900,freeAbovePaise:300000}),'99');assert.equal(rate({feePaise:9900,freeAbovePaise:10000}),'0');assert.equal(rate({feePaise:0}),'0');
 assert.doesNotMatch(perfumeSummary(p),/<img/);
});
test('the homepage ships its own tags, valid store data and readable answers without scripts',()=>{
 assert.match(shellHTML,/<link rel="canonical" href="https:\/\/www\.dripanddusk\.in\/">/);
 const graph=JSON.parse(shellHTML.match(/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];assert.deepEqual(graph.map(x=>x['@type']),['OnlineStore','WebSite']);
 assert.equal(fillHome(shellHTML),shellHTML,'run node scripts/home-text.mjs after editing the default text');assert.match(shellHTML,/What is a decant\?/);
});
test('product data cannot break out of the page head',()=>{
 const {head,title}=perfumeHead({id:'x',brand:'A"B',name:'</script><script>alert(1)</script>',description:'<b>bold</b>',price:100,size:50,format:'Full bottle',quantity:1,available:true,image:'assets/x.jpg'},'https://shop.test');
 assert.doesNotMatch(head,/<\/script><script>alert/);assert.match(head,/\\u003c\/script>/);assert.match(head,/content="A&quot;B/);assert.ok(title);
});
test('the sitemap lists the home page, policies and visible perfumes only',async t=>{
 const s=setup(t);await s.DB.prepare("UPDATE products SET data=json_set(data,'$.hidden',json('true')) WHERE id=?").bind('khamrah-bottle').run();
 const r=await s.request('/sitemap.xml');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/xml/);
 assert.match(r.data,/<loc>http:\/\/127\.0\.0\.1:4190\/<\/loc>/);assert.match(r.data,/\/privacy<\/loc>/);assert.match(r.data,/\/perfume\/hawas-bottle<\/loc>/);assert.doesNotMatch(r.data,/\/perfume\/khamrah-bottle</);
});
test('relative links become absolute; external, root, hash and data links stay as they are',()=>{
 assert.equal(absolutise('<img src="assets/a.jpg"><a href="#x"></a><a href="/y"></a><link href="https://f.test/c.css"><img srcset="assets/a.jpg 1x, assets/b.jpg 2x"><img src="data:image/png;base64,AA">'),'<img src="/assets/a.jpg"><a href="#x"></a><a href="/y"></a><link href="https://f.test/c.css"><img srcset="/assets/a.jpg 1x, /assets/b.jpg 2x"><img src="data:image/png;base64,AA">');
});
test('bulk printing picks paid, unshipped orders and puts each slip on its own page',()=>{
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const base={payment_status:'captured',status:'confirmed',customer:{name:'A'},lines:[{name:'Monarch',qty:1,size:100,format:'Full bottle'}],created_at:0};
 const orders=[{...base,ref:'DD-1'},{...base,ref:'DD-2',status:'packed',shipment_provider:'shipmozo',shipment_id:'123'},{...base,ref:'DD-3',status:'shipped'},{...base,ref:'DD-4',payment_status:'pending',status:'pending'}];
 assert.deepEqual(orders.filter(slipReady).map(o=>o.ref),['DD-1','DD-2']);assert.deepEqual(orders.filter(labelReady).map(o=>o.ref),['DD-2']);
 const html=packingSlips(orders.filter(slipReady),{},esc);assert.equal((html.match(/<section class="slip">/g)||[]).length,2);assert.match(html,/DD-1[\s\S]*DD-2/);assert.match(html,/break-after:page/);
});
