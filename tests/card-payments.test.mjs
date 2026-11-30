// Credit-card payments through the card partner's UPI QR: a grossed-up card fee, the partner's QR on the order, and the same owner verification as Direct UPI.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setup} from './support.mjs';
import {defaults} from '../dist/core.mjs';
import {cardFeePaise,prepareStoreFields} from '../dist/store-settings.mjs';
import {cardPartner} from '../backend/payment-options.mjs';
test('the card fee covers only the card deduction, rounded up to the rupee',()=>{
 assert.equal(cardFeePaise(350000),7200,'₹3,500 at 2% → ₹3,572');assert.equal(cardFeePaise(98000),2000,'₹980 at 2% → exactly ₹1,000');
 assert.equal(cardFeePaise(350000,0),0);assert.equal(cardFeePaise(0),0);
 for(const total of [49900,129900,219900,350000,1234500])for(const pct of [1,1.5,1.8,2,2.36,3]){
  const fee=cardFeePaise(total,pct),kept=r=>Math.floor(r*(1-pct/100));
  assert.ok(kept(total+fee)>=total,`owner keeps at least the UPI price (${total} @ ${pct}%)`);assert.ok(kept(total+fee-100)<total,'and not a rupee more than needed');assert.equal(fee%100,0);
 }
});
test('the owner sets the card fee between 0 and 10%',()=>{
 assert.equal(prepareStoreFields({}).cardFeePercent,2);assert.equal(prepareStoreFields({cardFeePercent:1.75}).cardFeePercent,1.75);
 for(const bad of [-1,11,1.234,'2',NaN])assert.throws(()=>prepareStoreFields({cardFeePercent:bad}),/Card fee/);
});
test('a live card order adds the fee, shows the partner QR and is verified like Direct UPI',async t=>{
 const s=setup(t,{mode:'live'}),q=await s.quote();assert.equal(q.cardFeePaise,cardFeePaise(q.totalPaise));
 const upi=(await s.order()).data,card=(await s.order({paymentMethod:'card_upi'})).data;
 assert.equal(card.provider,'manual_upi');assert.equal(card.amount,q.totalPaise+q.cardFeePaise);assert.equal(upi.amount,q.totalPaise,'UPI pays the normal price');
 assert.deepEqual(card.payment,{sample:false,...cardPartner});assert.equal(upi.payment.upiId,'dripdusk.store@okaxis');
 const row=await s.row(card.id);assert.equal(row.payment_method,'manual_upi');assert.equal(row.pay_channel,'card');assert.equal(row.card_fee_paise,q.cardFeePaise);
 const tracked=(await s.request('/api/orders/'+card.id,{token:card.token})).data;assert.equal(tracked.payChannel,'card');assert.equal(tracked.cardFeePaise,q.cardFeePaise);assert.equal(tracked.payment.qr,'assets/card-payment-qr.svg');
 assert.equal((await s.submitUTR(card)).status,200);assert.equal((await s.owner('/api/admin/orders/'+card.id+'/approve-payment',{approve:true})).status,200);
 assert.equal((await s.row(card.id)).payment_status,'captured');
});
test('with the fee set to 0 a card order costs the same; demo card orders only show sample details',async t=>{
 const s=setup(t,{mode:'live'});assert.equal((await s.request('/api/admin/settings',{method:'PUT',asOwner:true,body:{settings:{...defaults().settings,cardFeePercent:0},expectedRevision:null}})).status,200);
 const q=await s.quote(),card=(await s.order({paymentMethod:'card_upi'})).data;assert.equal(q.cardFeePaise,0);assert.equal(card.amount,q.totalPaise);
 const demo=setup(t),sample=(await demo.order({paymentMethod:'card_upi'})).data;assert.equal(sample.payment.sample,true);assert.equal(sample.payment.qr,undefined);assert.match(sample.ref,/^DD-DEMO-/);
});
test('the card QR asset is a crisp vector and checkout links it',async()=>{
 const svg=await readFile(new URL('../dist/assets/card-payment-qr.svg',import.meta.url),'utf8');
 assert.match(svg,/^<svg [^>]*shape-rendering="crispEdges"/);assert.match(svg,/aria-label="Card payment UPI QR code"/);assert.doesNotMatch(svg,/<script|href=/i);
 assert.match(await readFile(new URL('../dist/checkout.mjs',import.meta.url),'utf8'),/class="card-qr"/);
});
