import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {SEASON_END,inSeason,dressFavicon,initSeason,makeFlakes,stepFlake} from '../dist/season.mjs';
test('the New Year dressing ends by itself and then touches nothing',()=>{
 assert.equal(inSeason(SEASON_END-1),true);assert.equal(inSeason(SEASON_END),false);
 const doc={querySelector(){throw Error('must not touch the page after the season')}};
 assert.equal(initSeason({document:doc,window:{},now:SEASON_END}),false);
});
test('the tab icon is swapped on both relative and absolute paths, and the file exists',async()=>{
 for(const [from,to] of [['assets/favicon.svg','assets/favicon-festive.svg'],['/assets/favicon.svg','/assets/favicon-festive.svg']]){
  let href=from;dressFavicon({querySelector:()=>({getAttribute:()=>href,setAttribute:(_,v)=>{href=v}})});assert.equal(href,to);
 }
 assert.match(await readFile(new URL('../dist/assets/favicon-festive.svg',import.meta.url),'utf8'),/^<svg/);
});
test('snow stays light on the page and flakes wrap back to the top',()=>{
 assert.ok(makeFlakes(390,844).length<=60);assert.equal(makeFlakes(4000,2000).length,150);
 const f=stepFlake({x:10,y:805,r:2,speed:30,sway:5,phase:0},.05,400,800);assert.equal(f.y,-6);assert.ok(f.x>=0&&f.x<=400);
});
