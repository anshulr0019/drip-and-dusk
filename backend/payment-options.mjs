// Provider availability is server-controlled. The only customer surcharge is the card fee on card_upi, set by the owner in settings.
// `live` accepts real money: rzp_live_ keys and the merchant's own UPI ID. Other modes are test-only.
export const isManualDemo=env=>env.COMMERCE_MODE==='manual_demo';
export const isLive=env=>env.COMMERCE_MODE==='live';
const upiPattern=/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;
export const samplePayment={sample:true,upiId:'dripanddusk@example',payeeName:'Drip & Dusk (sample)',whatsapp:''};
// Live UPI details come from deployment configuration, never from the browser.
export function merchantUPI(env){
 if(isManualDemo(env))return samplePayment;
 if(!isLive(env))return null;
 const upiId=String(env.MERCHANT_UPI_ID||'').trim(),payeeName=String(env.MERCHANT_PAYEE_NAME||'').trim();
 return upiPattern.test(upiId)&&payeeName&&payeeName.length<=80?{sample:false,upiId,payeeName}:null;
}
// Credit cards are paid through the card partner's static UPI QR (dist/assets/card-payment-qr.svg encodes exactly this payee).
export const cardPartner={upiId:'spaytechnologyprivatelimitedjyrln@topay',payeeName:'SPR61728',partner:'Spay Technology',qr:'assets/card-payment-qr.svg'};
export const sampleCardPayment={sample:true,upiId:'dripanddusk-card@example',payeeName:'Card payments (sample)',partner:'Sample card partner'};
export function cardPayment(env){if(isManualDemo(env))return sampleCardPayment;return isLive(env)?{sample:false,...cardPartner}:null;}
export function razorpayReady(env){
 const live=isLive(env);
 if(!live&&!['manual_demo','sandbox'].includes(env.COMMERCE_MODE||'sandbox'))return false;
 return env.TRACKING_SECRET?.length>=32&&(live?/^rzp_live_[A-Za-z0-9]+$/:/^rzp_test_[A-Za-z0-9]+$/).test(env.RAZORPAY_KEY_ID||'')&&!!env.RAZORPAY_KEY_SECRET&&env.RAZORPAY_WEBHOOK_SECRET?.length>=32;
}
export const razorpayTestReady=razorpayReady;
// Razorpay stays dark unless the owner opts in explicitly; anything but "true" (missing, blank, typo) disables it, so a misconfiguration can never expose it.
export const razorpayEnabled=env=>String(env.RAZORPAY_ENABLED??'').trim().toLowerCase()==='true';
export function paymentOptions(env){
 const live=isLive(env),upi=env.TRACKING_SECRET?.length>=32&&!!merchantUPI(env),razorpay=razorpayEnabled(env)&&razorpayReady(env);
 // Card payments ride on the same manual verification as Direct UPI, so they open only once the merchant UPI is configured too: checkout still fails closed.
 const card=upi&&!!cardPayment(env);
 const options=[{id:'manual_upi',available:upi,status:live?'live':'sample',customerFeePaise:0,reason:upi?'':'Direct UPI is not available right now.'},{id:'card_upi',available:card,status:live?'live':'sample',reason:card?'':'Card payments are not available right now.'}];
 if(razorpayEnabled(env))options.push({id:'razorpay',enabled:true,available:razorpay,status:live?'live':'test',customerFeePaise:0,reason:razorpay?'':live?'Razorpay is not available right now. You can pay by direct UPI.':'Razorpay test checkout is being set up. You can use the manual UPI sample.'});
 return options;
}
export function choosePaymentMethod(env,input){
 const options=paymentOptions(env),method=input??(options.find(p=>p.available)?.id||(razorpayEnabled(env)?'razorpay':'manual_upi'));
 if(!['manual_upi','card_upi','razorpay'].includes(method)||method==='razorpay'&&!razorpayEnabled(env))throw Object.assign(Error('Choose a supported payment method.'),{status:400});
 // The legacy local preview is intentionally simulated and never calls Razorpay.
 if(env.COMMERCE_MODE==='preview'&&method==='razorpay')return method;
 const option=options.find(p=>p.id===method);
 if(!option?.available)throw Object.assign(Error(option?.reason||'This payment method is unavailable.'),{status:503});
 return method;
}
