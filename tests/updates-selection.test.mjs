import test from 'node:test';
import assert from 'node:assert/strict';
import {updateListings} from '../dist/discovery.mjs';
import {setup} from './support.mjs';

test('Updates shows the newest or chosen three visible fragrances in order',()=>{
 const products=[
  {id:'old',group:'old'},
  {id:'first',group:'first',publishedAt:10},
  {id:'other-size',group:'first',publishedAt:11},
  {id:'second',publishedAt:9},
  {id:'third',publishedAt:8,available:false,quantity:0},
  {id:'fourth',publishedAt:7},
  {id:'hidden',publishedAt:12,hidden:true},
  {id:'archived',publishedAt:13,archived:true}
 ];
 const show=selection=>updateListings(products,selection).map(p=>p.id);
 assert.deepEqual(show(),['other-size','second','third']);
 assert.deepEqual(show({on:false,ids:['old']}),['other-size','second','third']);
 assert.deepEqual(show({on:true,ids:['old','third','first']}),['old','third','first']);
 assert.deepEqual(show({on:true,ids:['other-size','first','hidden','archived','missing','fourth','old','second']}),['other-size','fourth','old']);
 assert.deepEqual(show({on:true,ids:[]}),[]);
});

test('only an owner can save Updates, with up to three IDs and an independent front screen setting',async t=>{
 const store=setup(t);
 const get=async()=>(await store.request('/api/catalogue')).data.settings;
 const save=(settings,revision,asOwner=true)=>store.request('/api/admin/settings',{
  method:'PUT',asOwner,body:{settings,expectedRevision:revision}
 });
 const before=await get(),updatesSelection={on:true,ids:['mehas-monarch-bottle','khamrah-bottle','hawas-bottle']};
 const change={...before,updatesSelection,updates:'Delivery | See the latest shipping information.'};
 assert.equal((await save(change,before.revision,false)).status,401);
 for(const ids of [['a','b','c','d'],['a','a'],['<script>']]){
  assert.equal((await save({...change,updatesSelection:{on:true,ids}},before.revision)).status,400);
 }
 assert.equal((await save(change,before.revision)).status,200);
 assert.equal((await save(change,before.revision)).status,409);
 const {updatesSelection:saved,...oldForm}=await get();
 assert.deepEqual(saved,updatesSelection);
 assert.equal(oldForm.updates,change.updates);
 const spotlight={on:true,ids:['mehas-beast-mode-bottle']};
 assert.equal((await save({...oldForm,spotlight},oldForm.revision)).status,200);
 assert.deepEqual((await get()).updatesSelection,updatesSelection);
 assert.deepEqual((await get()).spotlight,spotlight);
});
