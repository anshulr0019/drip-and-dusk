// Supplier list prices for products that predated the list import: migration 0019 applies backend/list-prices.mjs, and owner edits survive it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {LocalD1} from '../backend/local-db.mjs';
import {seedSQL} from '../backend/seed.mjs';
import {defaults,inStock,validateProduct} from '../dist/core.mjs';
import {listPriceFixes,hiddenDemoDecants,applyListPrices} from '../backend/list-prices.mjs';
const folder=new URL('../backend/migrations/',import.meta.url),names=(await readdir(folder)).filter(n=>n.endsWith('.sql')).sort();
const sql=Object.fromEntries(await Promise.all(names.map(async n=>[n,await readFile(new URL(n,folder),'utf8')])));
// The live catalogue before the fix: placeholder prices, enquiry-only listings without price or size, community quotes and on-sale demo decants.
const before={'hawas-bottle':3450,'khamrah-bottle':2199,'asad-bottle':1699,'yara-bottle':1599,'qahwa-bottle':3000,'oud-for-glory-bottle':1999,'qaed-bottle':1299,'mykonos-conquer-bottle':2899,'mykonos-inception-bottle':2899,'mykonos-sorrento-bottle':2899};
function liveBefore(){
 const DB=new LocalD1();DB.exec(names.filter(n=>n<'0019').map(n=>sql[n]).join('\n'));DB.exec(seedSQL());
 for(const [id,f] of Object.entries(listPriceFixes)){const old=before[id]??null,enquiry=old===null||id.startsWith('mykonos');
  DB.sqlite.prepare("UPDATE products SET price_paise=?,quantity=0,enabled=?,data=json_set(data,'$.price',json(?),'$.enquiryOnly',json(?),'$.size',json(?),'$.available',json(?)) WHERE id=?").run(Math.round((old||0)*100),enquiry?0:1,JSON.stringify(old),String(enquiry),enquiry&&!id.startsWith('mykonos')?'null':'100',String(!enquiry),id);
  if(id==='mykonos-conquer-bottle')DB.sqlite.prepare("UPDATE products SET data=json_set(data,'$.communityOffer',json('{\"postedAt\":\"2026-10-28\"}'),'$.communitySource',json('true')) WHERE id=?").run(id);}
 for(const id of hiddenDemoDecants)DB.sqlite.prepare("UPDATE products SET data=json_set(data,'$.hidden',json('false')),enabled=1,quantity=5 WHERE id=?").run(id);
 return DB;
}
const row=(DB,id)=>{const r=DB.sqlite.prepare('SELECT * FROM products WHERE id=?').get(id);return {...JSON.parse(r.data),price:r.price_paise/100,quantity:r.quantity,enabled:r.enabled,revision:r.revision}};
test('every corrected product is a valid, correctly stocked listing',()=>{
 const products=new Map(applyListPrices(defaults().products).map(p=>[p.id,p]));
 for(const [id,f] of Object.entries(listPriceFixes)){const p=products.get(id);assert.ok(p,id);assert.equal(p.price,f.price,id);assert.equal(p.reference,null);assert.equal(validateProduct(p),'',id);assert.equal(inStock(p),f.available,id);}
 assert.equal(products.get('asad-bottle').price,2500);assert.equal(products.get('khamrah-bottle').price,2980);assert.equal(products.get('mykonos-sorrento-bottle').communityOffer,undefined);
 for(const id of hiddenDemoDecants)assert.equal(products.get(id).hidden,true,id);
});
test('migration 0019 moves the live placeholders to the list prices, once',t=>{
 const DB=liveBefore();t.after(()=>DB.close());DB.exec(sql['0019_list_prices.sql']);
 for(const [id,f] of Object.entries(listPriceFixes)){const p=row(DB,id);assert.equal(p.price,f.price,id);assert.equal(p.quantity,f.quantity,id);assert.equal(p.enabled,f.available?1:0,id);assert.equal(p.enquiryOnly??false,false,id);assert.equal(p.size>0,true,id);}
 assert.equal(row(DB,'mykonos-conquer-bottle').communityOffer,undefined);assert.equal(row(DB,'qahwa-bottle').available,false);
 for(const id of hiddenDemoDecants){const p=row(DB,id);assert.equal(p.hidden,true);assert.equal(p.enabled,0);}
 const rev=row(DB,'asad-bottle').revision;DB.exec(sql['0019_list_prices.sql']);assert.equal(row(DB,'asad-bottle').revision,rev,'running it again changes nothing');
});
test('a price the owner changed before the migration runs is left alone',t=>{
 const DB=liveBefore();t.after(()=>DB.close());DB.sqlite.prepare("UPDATE products SET price_paise=260000,data=json_set(data,'$.price',2600) WHERE id='asad-bottle'").run();
 DB.exec(sql['0019_list_prices.sql']);assert.equal(row(DB,'asad-bottle').price,2600);assert.equal(row(DB,'khamrah-bottle').price,2980);
});
