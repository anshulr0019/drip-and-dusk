import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {LocalD1} from '../backend/local-db.mjs';
import {seedSQL} from '../backend/seed.mjs';
import {createHandler} from '../backend/worker.mjs';
import {defaults} from '../dist/core.mjs';
import {processNotes} from '../dist/fragrance-notes.mjs';
import {paginate,rememberView,recentProducts,hotSellers,latestListings} from '../dist/discovery.mjs';
// Synthetic customer fixture only; secrets are generated per test run.
const schema=(await Promise.all((await readdir(new URL('../backend/migrations/',import.meta.url))).filter(n=>n.endsWith('.sql')).sort().map(n=>readFile(new URL('../backend/migrations/'+n,import.meta.url),'utf8')))).join('\n');
const origin='http://127.0.0.1:4175',owner=crypto.randomUUID()+crypto.randomUUID();
function setup(t){const DB=new LocalD1();DB.exec(schema);DB.exec(seedSQL());t.after(()=>DB.close());let now=1800000000000,external=0;
 const env={DB,COMMERCE_MODE:'manual_demo',PUBLIC_ORIGIN:origin,TRACKING_SECRET:crypto.randomUUID()+crypto.randomUUID(),ADMIN_SECRET:owner};
 const handler=createHandler({now:()=>now,fetchExternal:async()=>{external++;throw Error('No external calls expected');}});
 const request=async(path,{method='GET',body,token,asOwner=false,foreign=false}={})=>{const r=await handler(new Request(origin+path,{method,headers:{Origin:foreign?'https://wrong.example':origin,'Content-Type':'application/json',...(asOwner?{Authorization:'Bearer '+owner}:token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})}),env);return {status:r.status,data:await r.json()};};
 const order=async()=>{const basket=[{id:'khamrah-bottle',qty:1}],q=await request('/api/checkout/quote',{method:'POST',body:{basket,postcode:'411001'}});return (await request('/api/orders',{method:'POST',body:{basket,quoteId:q.data.quoteId,requestId:crypto.randomUUID(),whatsappConsent:true,address:{name:'Sample Buyer',phone:'9'.repeat(10),line1:'123 Example Street',city:'Pune',state:'Maharashtra',postcode:'411001'}}})).data;};
 const stock=()=>DB.prepare("SELECT * FROM products WHERE id='khamrah-bottle'").first();
 const approve=(o,patch={})=>request('/api/admin/orders/'+o.id+'/approve-payment',{method:'POST',asOwner:true,body:{bankReference:'BANK123456789',checkedBank:true,amountPaise:o.amount,...patch}});
 return {DB,env,request,order,stock,approve,advance:ms=>now+=ms,external:()=>external};
}
test('manual sample checkout creates a private pending order without gateway or messaging calls',async t=>{const s=setup(t),config=(await s.request('/api/config')).data;assert.equal(config.provider,'manual_upi');assert.equal(config.payment.sample,true);assert.equal(config.ready,true);const o=await s.order();assert.equal(o.provider,'manual_upi');assert.equal(o.status,'pending');assert.equal((await s.stock()).quantity,6);assert.equal((await s.stock()).held,1);assert.equal(s.external(),0);const tracked=(await s.request('/api/orders/'+o.id,{token:o.token})).data;assert.equal(tracked.paymentStatus,'pending');assert(!JSON.stringify(tracked).includes('Private'));const stored=await s.DB.prepare('SELECT customer FROM orders WHERE id=?').bind(o.id).first();assert(!stored.customer.includes('Sample Buyer')&&!stored.customer.includes('123 Example Street'));});
test('customer reference submission is not payment verification; only owner approval deducts stock once',async t=>{const s=setup(t),o=await s.order();assert.equal((await s.request('/api/admin/orders/'+o.id+'/approve-payment',{method:'POST',token:o.token,body:{checkedBank:true,amountPaise:o.amount,bankReference:'FAKE123456'}})).status,401);assert.equal((await s.request('/api/orders/'+o.id+'/payment-submission',{method:'POST',token:o.token,body:{reference:'CLAIM123456'}})).data.status,'awaiting_verification');assert.equal((await s.stock()).quantity,6);assert.equal((await s.stock()).held,1);assert.equal((await s.approve(o,{amountPaise:1})).status,400);assert.equal((await s.approve(o,{checkedBank:false})).status,400);assert.equal((await s.approve(o)).status,200);assert.equal((await s.approve(o)).status,200);assert.equal((await s.stock()).quantity,5);assert.equal((await s.stock()).held,0);assert.equal((await s.DB.prepare('SELECT COUNT(*) n FROM owner_audit').first()).n,1);assert.equal((await s.DB.prepare('SELECT COUNT(*) n FROM notifications').first()).n,0);for(const status of ['packed','shipped','delivered'])assert.equal((await s.request('/api/admin/orders/'+o.id+'/status',{method:'POST',asOwner:true,body:{status}})).status,200);assert.equal((await s.request('/api/admin/orders/'+o.id+'/status',{method:'POST',asOwner:true,body:{status:'packed'}})).status,409);});
test('a bank receipt cannot approve two orders and a customer cannot invoke gateway verification',async t=>{const s=setup(t),a=await s.order(),b=await s.order();await s.approve(a);assert.equal((await s.approve(b)).status,409);assert.equal((await s.stock()).quantity,5);assert.equal((await s.stock()).held,1);assert.equal((await s.request('/api/orders/'+b.id+'/preview-payment',{method:'POST',token:b.token,body:{outcome:'success'}})).status,403);assert.equal((await s.request('/api/orders/'+b.id+'/verify',{method:'POST',token:b.token,body:{}})).status,503);});
test('a sample order keeps its 30-minute hold even after a reference is submitted; expiry and cancellation release it without negative stock',async t=>{const s=setup(t),o=await s.order();await s.request('/api/orders/'+o.id+'/payment-submission',{method:'POST',token:o.token,body:{reference:'CLAIM123456'}});s.advance(31*60000);await s.request('/api/catalogue');assert.equal((await s.stock()).held,0);assert.equal((await s.approve(o)).status,409);assert.equal((await s.stock()).quantity,6);const other=await s.order();await s.request('/api/orders/'+other.id+'/payment-submission',{method:'POST',token:other.token,body:{reference:'OTHER123456'}});assert.equal((await s.request('/api/admin/orders/'+other.id+'/cancel',{method:'POST',asOwner:true,body:{}})).status,200);assert.equal((await s.stock()).held,0);});
test('owner catalogue updates persist structured notes and the server finder uses the saved data',async t=>{const s=setup(t),p={...defaults().products[0],id:'test-coffee',group:'test-coffee',name:'Coffee Test',quantity:3,price:1800,reference:null,hotSeller:true,finderVerified:true,family:'Coffee gourmand',notePyramid:{top:['Cardamom'],heart:['Coffee','Praline'],base:['Vanilla','Sandalwood']}};const put=()=>({method:'PUT',asOwner:true,body:{product:p,expectedRevision:null}});assert.equal((await s.request('/api/admin/products/'+p.id,{...put(),asOwner:false})).status,401);assert.equal((await s.request('/api/admin/products/'+p.id,put())).status,200);const publicProduct=(await s.request('/api/catalogue')).data.products.find(x=>x.id===p.id);assert.deepEqual(publicProduct.notePyramid.heart,['Coffee','Praline']);assert.equal(publicProduct.scentProfile.family,'Coffee & gourmand');const answers={occasion:'date',style:'coffee',format:'Full bottle',budget:'3000'};assert((await s.request('/api/scent-matches',{method:'POST',body:{answers}})).data.matches.some(m=>m.product.id===p.id));const hidden={...p,hidden:true};assert.equal((await s.request('/api/admin/products/'+p.id,{method:'PUT',asOwner:true,body:{product:hidden,expectedRevision:publicProduct.revision}})).status,200);assert(!(await s.request('/api/catalogue')).data.products.some(x=>x.id===p.id));assert(!(await s.request('/api/scent-matches',{method:'POST',body:{answers}})).data.matches.some(m=>m.product.id===p.id));});
test('catalogue edits reject stale revisions, invalid notes and stock below active reservations',async t=>{const s=setup(t),original=(await s.request('/api/admin/products',{asOwner:true})).data.products.find(p=>p.id==='khamrah-bottle'),o=await s.order();const update=(p,revision)=>s.request('/api/admin/products/'+p.id,{method:'PUT',asOwner:true,body:{product:p,expectedRevision:revision}});assert.equal((await update(original,original.revision)).status,409);let current=(await s.request('/api/admin/products',{asOwner:true})).data.products.find(p=>p.id===original.id);assert.equal((await update({...current,quantity:0,available:false},current.revision)).status,409);assert.equal((await update({...current,finderVerified:true,notePyramid:{top:['Bergamot'],heart:[],base:['Vanilla']}},current.revision)).status,400);await s.approve(o);assert.equal((await update(current,current.revision)).status,409);});
test('community settings are owner-only, shared and restricted to WhatsApp invite links',async t=>{const s=setup(t),settings={...defaults().settings,communityUrl:'https://chat.whatsapp.com/SampleInvite1234567890'};const put=body=>s.request('/api/admin/settings',{method:'PUT',asOwner:true,body});assert.equal((await put({settings:{...settings,communityUrl:'javascript:alert(1)'},expectedRevision:null})).status,400);const result=await put({settings,expectedRevision:null});assert.equal(result.status,200);assert.equal((await s.request('/api/catalogue')).data.settings.communityUrl,settings.communityUrl);assert.equal((await put({settings,expectedRevision:null})).status,409);assert.equal((await s.request('/api/admin/settings',{method:'PUT',asOwner:true,foreign:true,body:{settings}})).status,403);});
test('pagination clamps pages and recent history removes hidden fragrances and duplicate scents',()=>{const p=defaults().products;assert.deepEqual(paginate([1,2,3,4,5],2,2).items,[3,4]);assert.equal(paginate([],99).page,1);assert.equal(paginate([1],0).page,1);const ids=rememberView(['hawas-bottle','yara-bottle'],'hawas-bottle');assert.deepEqual(ids,['hawas-bottle','yara-bottle']);assert.equal(recentProducts(p,['hawas-bottle','hawas-10ml']).length,1);assert.equal(recentProducts(p.map(x=>({...x,hidden:true})),ids).length,0);assert.equal(hotSellers(p).length,4);});
test('note-derived directions distinguish a fresh profile, a floral profile and a rich gourmand',()=>{const p=defaults().products;for(const [group,family] of [['hawas','Fresh & bright'],['yara','Soft & floral'],['khamrah','Warm & spiced'],['qahwa','Coffee & gourmand']])assert.equal(processNotes(p.find(x=>x.group===group)).scentProfile.family,family);const oneCitrus=processNotes({notes:'Bergamot / Praline · Coffee / Vanilla · Amber'});assert(!oneCitrus.scentProfile.directions.includes('fresh'));});

test('latest listings reflect first publication and survive price, stock and visibility edits',async t=>{
 const s=setup(t),base=defaults().products[0],catalogue=async()=>(await s.request('/api/catalogue')).data.products;
 const make=id=>({...base,id,group:id,name:id,reference:null});
 const save=async(product,expectedRevision=null)=>{
  const result=await s.request('/api/admin/products/'+product.id,{method:'PUT',asOwner:true,body:{product,expectedRevision}});
  assert.equal(result.status,200);
  return result.data.products.find(p=>p.id===product.id);
 };
 const old=(await catalogue()).find(p=>p.id===base.id);
 const oldEdit=await save({...old,price:3500,publishedAt:42},old.revision);
 assert.equal(oldEdit.publishedAt,undefined);
 const first=await save({...make('new-one'),publishedAt:42});
 assert.equal(first.publishedAt,1800000000000);
 s.advance(2000);
 const draft=await save({...make('new-two'),hidden:true});
 assert.equal(draft.publishedAt,null);
 assert.deepEqual(latestListings(await catalogue()).map(p=>p.id),[first.id]);
 s.advance(2000);
 const published=await save({...draft,hidden:false,available:false,quantity:0},draft.revision);
 assert.equal(published.publishedAt,1800000004000);
 s.advance(2000);
 const bulk=await s.request('/api/admin/products',{method:'PUT',asOwner:true,body:{changes:[{id:first.id,expectedRevision:first.revision,price:2900,reference:null,quantity:9,available:true}]}});
 assert.equal(bulk.status,200);
 assert.equal(bulk.data.products.find(p=>p.id===first.id).publishedAt,first.publishedAt);
 const hidden=await save({...published,hidden:true},published.revision);
 assert.deepEqual(latestListings(await catalogue()).map(p=>p.id),[first.id]);
 const restored=await save({...hidden,hidden:false},hidden.revision);
 assert.equal(restored.publishedAt,published.publishedAt);
 assert.deepEqual(latestListings(await catalogue()).map(p=>p.id),[published.id,first.id]);
});

test('the updates panel shows up to three distinct visible fragrances',()=>{
 const listings=[
  {id:'variant',group:'a',publishedAt:7}, {id:'bottle',group:'a',publishedAt:6},
  {id:'archived',publishedAt:5,archived:true}, {id:'second',publishedAt:4},
  {id:'third',publishedAt:3}, {id:'fourth',publishedAt:2}, {id:'old'}
 ];
 assert.deepEqual(latestListings(listings).map(p=>p.id),['variant','second','third']);
});

test('a burst of 150 catalogue reads shares one short-lived public snapshot and retries after expiry',async t=>{
 const s=setup(t),prepare=s.DB.prepare.bind(s.DB);let reads=0,expiryWrites=0;
 s.DB.prepare=sql=>{if(sql==='SELECT * FROM products')reads++;if(sql.startsWith("UPDATE orders SET status='expired'"))expiryWrites++;return prepare(sql);};
 const responses=await Promise.all(Array.from({length:150},()=>s.request('/api/catalogue')));
 assert(responses.every(r=>r.status===200&&r.data.products.length===defaults().products.length));assert.equal(reads,1);assert.equal(expiryWrites,1);
 s.advance(5001);await s.request('/api/catalogue');assert.equal(reads,2);
});

test('owner-saved reference notes and custom notes immediately reach the finder',async t=>{
 const s=setup(t);
 const p={...defaults().products[0],id:'test-expanded-notes',group:'test-expanded-notes',name:'Note Finder Test',
  quantity:3,price:1800,reference:null,finderVerified:true,family:'',notes:'',
  notePyramid:{top:['Yuzu'],heart:['Hojicha','Handmade paper accord'],base:['Beer/Ale','Benzoin']}};
 const saved=await s.request('/api/admin/products/'+p.id,{method:'PUT',asOwner:true,body:{product:p,expectedRevision:null}});
 assert.equal(saved.status,200);
 const publicProduct=(await s.request('/api/catalogue')).data.products.find(row=>row.id===p.id);
 assert.deepEqual(publicProduct.notePyramid,p.notePyramid);
 const base={occasion:'daily',format:'Full bottle',budget:'3000'};
 for(const preference of [{style:'tea'},{style:'boozy'},{style:'note',note:'handmade paper accord'}]){
  const result=await s.request('/api/scent-matches',{method:'POST',body:{answers:{...base,...preference}}});
  assert.ok(result.data.matches.some(match=>match.product.id===p.id),preference.style);
 }
});
