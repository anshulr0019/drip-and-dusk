export const storeDefaults={storeName:'Drip & Dusk',legalName:'',supportEmail:'',supportPhone:'',grievanceOfficer:'',businessAddress:'',instagramUrl:'',announcement:'',heroTitle:'Find your signature.',heroDescription:'From the first impression to the lasting memory. Discover fragrances worth making your own.',heroMedia:'film',lowStockThreshold:3,cardFeePercent:2,spotlight:{on:false,ids:['mehas-beast-mode-bottle','mehas-silverback-bottle','mehas-monarch-bottle']},updatesSelection:{on:false,ids:[]}};
export const defaultDelivery={feePaise:9900,freeAbovePaise:300000,label:'Standard delivery'};
export const storeUpdatesLimit=5;
export function parseStoreUpdates(value=''){
 if(typeof value!=='string')throw Error('Enter storefront updates as plain text.');
 const rows=value.trim().split(/\r?\n/).map(row=>row.trim()).filter(Boolean);
 if(rows.length>storeUpdatesLimit)throw Error('Add no more than five storefront updates.');
 return rows.map(row=>{
  const divider=row.indexOf('|');
  const title=divider<0?'':row.slice(0,divider).trim(),message=row.slice(divider+1).trim();
  if(!title||!message||title.length>80||message.length>240||/[\u0000-\u001f\u007f]/.test(title+message))throw Error('Use Title | Message for each update, up to 80 characters for the title and 240 for the message.');
  return {title,message};
 });
}
export function deliveryRules(settings={},preview=true){const d=settings.delivery||defaultDelivery;return {preview,zones:[{prefixes:[''],feePaise:d.feePaise,label:d.label}],freeAbovePaise:d.freeAbovePaise};}
// Card payments: the customer pays the order total grossed up so that, after the card partner keeps its percentage, the owner receives the
// same amount as a UPI payment. Rounded up to the whole rupee because the customer types the amount into their UPI app.
export function cardFeePaise(totalPaise,percent=storeDefaults.cardFeePercent){const bps=Math.round(Number(percent)*100);if(!Number.isInteger(totalPaise)||totalPaise<=0||!(bps>0&&bps<10000))return 0;return Math.ceil(totalPaise*10000/(10000-bps)/100)*100-totalPaise;}
function prepareSelection(selection,location){
 const {on,ids}=selection;
 if(typeof on!=='boolean'||!Array.isArray(ids)||ids.length>3||new Set(ids).size!==ids.length||
    !ids.every(id=>typeof id==='string'&&/^[a-z0-9-]{1,120}$/.test(id))){
  throw Error('Choose up to three different perfumes for '+location+'.');
 }
 return {on,ids:[...ids]};
}
export function prepareStoreFields(input={}){
 const out={};for(const [key,max] of Object.entries({storeName:80,legalName:120,supportEmail:160,supportPhone:20,grievanceOfficer:120,businessAddress:600,instagramUrl:250,announcement:180,heroTitle:100,heroDescription:300})){out[key]=String(input[key]??storeDefaults[key]).trim();if(out[key].length>max)throw Error(key+' is too long.');}
 if(!out.storeName||!out.heroTitle||!out.heroDescription)throw Error('Keep the store name, hero headline and description filled.');
 out.updates=parseStoreUpdates(input.updates??'').map(({title,message})=>title+' | '+message).join('\n');
 if(out.supportEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.supportEmail))throw Error('Enter a valid support email.');
 // Customer-care number shown on the contact and policy pages: country code and digits only.
 if(out.supportPhone&&!/^[1-9]\d{7,14}$/.test(out.supportPhone))throw Error('Enter the support phone with country code, digits only (e.g. 919876543210).');
 if(out.instagramUrl){let u;try{u=new URL(out.instagramUrl)}catch{}if(!u||u.protocol!=='https:'||!['instagram.com','www.instagram.com'].includes(u.hostname)||u.username||u.password)throw Error('Use an HTTPS Instagram profile link.');}
 out.heroMedia=input.heroMedia??storeDefaults.heroMedia;if(!['film','poster'].includes(out.heroMedia))throw Error('Choose film or still image.');
 out.cardFeePercent=input.cardFeePercent??storeDefaults.cardFeePercent;if(typeof out.cardFeePercent!=='number'||!Number.isFinite(out.cardFeePercent)||out.cardFeePercent<0||out.cardFeePercent>10||Math.abs(Math.round(out.cardFeePercent*100)-out.cardFeePercent*100)>1e-6)throw Error('Card fee must be a percentage from 0 to 10, with at most two decimals.');
 // Front-screen spotlight: off shows the regular homepage photo; on puts one to three chosen perfumes in the first screen.
 out.spotlight=prepareSelection(input.spotlight??storeDefaults.spotlight,'the front screen');
 out.updatesSelection=prepareSelection(input.updatesSelection??storeDefaults.updatesSelection,'Store updates');
 out.lowStockThreshold=input.lowStockThreshold??storeDefaults.lowStockThreshold;if(!Number.isInteger(out.lowStockThreshold)||out.lowStockThreshold<0||out.lowStockThreshold>100)throw Error('Low-stock threshold must be a whole number from 0 to 100.');
 if(input.delivery!==undefined){const d=input.delivery;if(!d||!Number.isInteger(d.feePaise)||d.feePaise<0||d.feePaise>100000||!(d.freeAbovePaise===null||Number.isInteger(d.freeAbovePaise)&&d.freeAbovePaise>=100&&d.freeAbovePaise<=100000000))throw Error('Check delivery charges and the free-delivery threshold.');const label=String(d.label||'').trim();if(!label||label.length>100)throw Error('Enter a delivery label of up to 100 characters.');if(/[<>"'`]|[\u0000-\u001f\u007f]/.test(label))throw Error('Use plain text for the delivery label, without < > " \' ` or line breaks.');out.delivery={feePaise:d.feePaise,freeAbovePaise:d.freeAbovePaise,label};}
 return out;
}
export function lowStockProducts(products,threshold=3){return products.filter(p=>!p.archived&&!p.hidden&&!p.enquiryOnly&&p.available&&p.quantity-(p.held||0)<=threshold).sort((a,b)=>(a.quantity-(a.held||0))-(b.quantity-(b.held||0)));}
