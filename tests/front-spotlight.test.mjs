// The front-screen spotlight: off by default (regular homepage photo), the owner picks up to three perfumes, and the community invite is set by default.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setup} from './support.mjs';
import {defaults} from '../dist/core.mjs';
import {storeDefaults,prepareStoreFields} from '../dist/store-settings.mjs';
test('the regular homepage photo is the default and the Mehas three are ready for one click',()=>{
 assert.deepEqual(storeDefaults.spotlight,{on:false,ids:['mehas-beast-mode-bottle','mehas-silverback-bottle','mehas-monarch-bottle']});
 assert.equal(prepareStoreFields({}).spotlight.on,false);
 assert.match(defaults().settings.communityUrl,/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,100}$/);
});
test('the spotlight takes at most three different perfume ids',()=>{
 const sp=spotlight=>prepareStoreFields({spotlight}).spotlight;
 assert.deepEqual(sp({on:true,ids:['khamrah-bottle']}),{on:true,ids:['khamrah-bottle']});
 assert.deepEqual(sp({on:true,ids:[]}),{on:true,ids:[]},'on with nothing chosen falls back to the photo on the storefront');
 for(const bad of [{on:true,ids:['a','b','c','d']},{on:true,ids:['a','a']},{on:'yes',ids:[]},{on:true,ids:['<script>']},{on:true}])assert.throws(()=>sp(bad),/front screen/);
});
test('only the owner saves the spotlight, and every visitor gets it with the catalogue',async t=>{
 const s=setup(t),put=(spotlight,asOwner=true)=>s.request('/api/admin/settings',{method:'PUT',asOwner,body:{settings:{...defaults().settings,spotlight},expectedRevision:null}});
 assert.equal((await put({on:true,ids:['khamrah-bottle']},false)).status,401);
 assert.equal((await put({on:true,ids:['a','b','c','d']})).status,400);
 assert.equal((await put({on:true,ids:['khamrah-bottle','hawas-bottle']})).status,200);
 assert.deepEqual((await s.request('/api/catalogue')).data.settings.spotlight,{on:true,ids:['khamrah-bottle','hawas-bottle']});
});
test('the storefront ships the regular photo hero, with the spotlight block hidden until chosen',async()=>{
 const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
 assert.match(html,/<section class="hero" id="home"/);assert.match(html,/class="hero-image"/);
 assert.match(html,/<section class="mehas-spotlight" id="mehas-spotlight"[^>]*hidden>/);
 assert.match(html,/<button id="community-launcher"[^>]*data-action="community-preview"[^>]*aria-haspopup="dialog"/);
 const app=await readFile(new URL('../dist/app.mjs',import.meta.url),'utf8');
 assert.match(app,/Join the D&D circle for new arrivals, restocks and an extra 5% off\./);
});
