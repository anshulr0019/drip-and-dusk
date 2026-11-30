// One-tap owner approval: no typed bank reference or amount, but still once-only, stock-safe and refusing a reused UPI reference.
import test from 'node:test';
import assert from 'node:assert/strict';
import {setup} from './support.mjs';
const approve=(s,o)=>s.owner('/api/admin/orders/'+o.id+'/approve-payment',{approve:true}),deny=(s,o)=>s.owner('/api/admin/orders/'+o.id+'/cancel',{});
test('approve records the customer UPI reference, confirms once and takes stock once',async t=>{
 const s=setup(t,{mode:'live'}),o=(await s.order()).data,start=await s.stock();await s.submitUTR(o,'UTR987654321');
 assert.equal((await approve(s,o)).status,200);assert.equal((await approve(s,o)).status,200,'a double tap is harmless');
 const r=await s.row(o.id);assert.equal(r.status,'confirmed');assert.equal(r.payment_status,'captured');assert.equal(r.payment_id,'manual-UTR987654321');
 assert.deepEqual({...await s.stock()},{quantity:start.quantity-1,held:0});
 assert.equal(await s.count("SELECT COUNT(*) n FROM owner_audit WHERE order_id=? AND action='approve-payment'",o.id),1);
});
test('an order with no UPI reference yet can still be approved, using the order ref',async t=>{
 const s=setup(t),o=(await s.order()).data;assert.equal((await approve(s,o)).status,200);const r=await s.row(o.id);assert.equal(r.payment_id,'manual-'+r.ref.toUpperCase());
});
test('a UPI reference already used on another approved order is refused',async t=>{
 const s=setup(t,{mode:'live'}),a=(await s.order()).data,b=(await s.order()).data;await s.submitUTR(a,'UTR111122223333');await s.submitUTR(b,'UTR111122223333');
 assert.equal((await approve(s,a)).status,200);const second=await approve(s,b);assert.equal(second.status,409);assert.match(second.data.error,/already used/);assert.equal((await s.row(b.id)).payment_status,'pending');
});
test('deny cancels the unpaid order and returns its held bottles',async t=>{
 const s=setup(t,{mode:'live'}),o=(await s.order()).data;await s.submitUTR(o);assert.equal((await s.stock()).held,1);
 assert.equal((await deny(s,o)).status,200);assert.equal((await s.row(o.id)).status,'cancelled');assert.equal((await s.stock()).held,0);
 assert.equal((await approve(s,o)).status,409,'a denied order cannot then be approved');
});
test('approval without the approve flag still needs the full typed check',async t=>{
 const s=setup(t),o=(await s.order()).data;assert.equal((await s.owner('/api/admin/orders/'+o.id+'/approve-payment',{})).status,400);
 assert.equal((await s.request('/api/admin/orders/'+o.id+'/approve-payment',{method:'POST',body:{approve:true},token:o.token})).status,401,'customers cannot approve');
});
