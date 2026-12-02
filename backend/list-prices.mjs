// Supplier price list (8 November 2026) for products that were already in the catalogue when that list was imported, so the import skipped them
// and they kept placeholder prices. Every listed bottle is 100 ml unless noted; "N/A" items are out of stock; the rest hold the default stock of 9.
// Asad follows the owner's later correction (₹2,500; the list said ₹2,395). Migration 0019 applies these values to the live database (generated from this file);
// the demo seed in dist/core.mjs stays as the test fixture.
const bottle={size:100,quantity:9,available:true,enquiryOnly:false,condition:'Full retail bottle; packaging may vary.'};
export const listPriceFixes={
 'hawas-bottle':{price:2500,quantity:9,available:true},            // listed as "Rasasi Hawas Pour Homme"
 'khamrah-bottle':{price:2980,quantity:9,available:true},
 'asad-bottle':{price:2500,quantity:9,available:false},          // switched off in the studio before this fix; left off for the owner to decide
 'yara-bottle':{price:2355,quantity:9,available:true},
 'qahwa-bottle':{price:2980,quantity:0,available:false},           // N/A on the list
 'oud-for-glory-bottle':{price:2600,quantity:9,available:true},    // listed as "Lattafa Badee Al Oud"
 'qaed-bottle':{price:1800,quantity:9,available:true},             // listed as "Qaed Al Fursan Black (90ml)"
 'rayhaan-elixir-bottle':{...bottle,price:2200},
 'rayhaan-nocturno-elixir-bottle':{...bottle,price:2200},          // listed as "Rayhaan Nocturnal Elixir"
 'rasasi-hawas-nautilus-bottle':{...bottle,price:3300},
 'rasasi-hawas-malibu-bottle':{...bottle,price:2500},              // listed as "Hawas For Him Malibu"
 'rasasi-hawas-viper-bottle':{...bottle,price:3300},               // listed as "Hawas Viper For Him"
 'khadlaj-karus-gold-absolu-bottle':{...bottle,price:2300},
 'mykonos-conquer-bottle':{...bottle,price:2850,community:false},  // were community posts quoted at ₹2,899
 'mykonos-inception-bottle':{...bottle,price:2850,community:false},
 'mykonos-sorrento-bottle':{...bottle,price:2850,community:false}
};
// The first demo's 10 ml decants are not on the supplier list; they stay hidden until the owner confirms decant prices.
export const hiddenDemoDecants=['hawas-10ml','khamrah-10ml','asad-10ml','yara-10ml','qahwa-10ml','oud-for-glory-10ml','qaed-10ml'];
export function applyListPrices(products){
 return products.map(p=>{
  if(hiddenDemoDecants.includes(p.id))return {...p,hidden:true};
  const f=listPriceFixes[p.id];if(!f)return p;
  const {community,...fix}=f,next={...p,...fix,reference:null};
  if(community===false){delete next.communityOffer;delete next.communitySource;}
  return next;
 });
}
