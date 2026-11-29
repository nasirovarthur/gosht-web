import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const source=readFileSync(new URL('../lib/getAdminRestaurants.ts',import.meta.url),'utf8');
function load(fetcher=async()=>new Response(JSON.stringify(snapshot()),{headers:{'Content-Type':'application/json'}}),env={}){
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const result={exports:{}};
  new Function('require','module','exports','fetch','process',code)(id=>id==='server-only'?{}:id==='react'?{cache:fn=>fn}:require(id),result,result.exports,fetcher,{env});
  return result.exports;
}
const local=value=>({ru:value,uz:value,en:value});
const url=name=>'https://admin.gosht.uz/media/'+name;
const branch=(overrides={})=>({id:'west',source:'branch',slug:'gosht-west',city:'tashkent',updatedAt:'2026-11-30T00:00:00Z',
  branchName:local('West'),address:local('Existing address'),phone:'+998712345678',workingHours:local('08:00–02:00'),averageCheck:local('200 000'),
  hasBanquet:true,hasPlayground:true,hasVipRoom:false,hasKidsHaircut:false,
  gallery:[url('second.jpg'),url('first.jpg')],kidsGallery:[url('kids.jpg')],
  menuFiles:[{language:'ru',url:url('ru.pdf')},{language:'uz',url:url('uz.pdf')},{language:null,url:url('legacy.pdf')}],
  map:{coordinates:'69.2,41.3',zoom:16},project:{id:'brand',projectType:'restaurant',name:local('GŌSHT'),description:local('Original description')},...overrides});
const snapshot=()=>({branches:[branch()],settings:{title:local('Existing heading')}});

test('owned transport preserves all texts, ordered galleries, PDF variants and venue features',()=>{
 const data=load().parseAdminRestaurantsSnapshot(snapshot());
 assert.deepEqual(data.branches[0].gallery,branch().gallery);
 assert.deepEqual(data.branches[0].menuFiles,branch().menuFiles);
 assert.deepEqual(JSON.parse(JSON.stringify(data.branches[0].map)),branch().map);
 assert.equal(data.branches[0].hasBanquet,true);
 assert.deepEqual(data.settings.title,local('Existing heading'));
});
test('real detail and menu adapters select the requested language and retain untagged PDFs',async()=>{
 const api=load();
 for(const lang of ['ru','uz','en']){
   const item=await api.getBranchRestaurantBySlug('/gosht-west/',lang);
   assert.deepEqual(item.menuFiles,[...(lang==='en'?[]:[url(lang+'.pdf')]),url('legacy.pdf')]);
   assert.deepEqual(item.menuLanguages,['ru','uz',null]);
 }
 assert.equal(await api.getBranchRestaurantBySlug('not-found','ru'),null);
 assert.equal(await api.getLegacyRestaurantBySlug('gosht-west','ru'),null);
 const legacy=load(async()=>new Response(JSON.stringify({branches:[branch({source:'legacy',project:undefined,logo:url('legacy-logo.png')})],settings:{}}),{headers:{'Content-Type':'application/json'}}));
 assert.equal((await legacy.getLegacyRestaurantBySlug('gosht-west','ru')).logo,url('legacy-logo.png'));
});
test('empty collections are deliberate; malformed or unsafe payloads fail instead of becoming missing content',()=>{
 const parse=load().parseAdminRestaurantsSnapshot;
 assert.equal(parse({branches:[],settings:{}}).branches.length,0);
 for(const edit of [b=>b.gallery.push('https://cdn.sanity.io/old.jpg'),b=>delete b.project,b=>b.hasBanquet='true',b=>b.slug='../admin',b=>b.updatedAt='invalid',b=>b.menuFiles[0].url='javascript:alert(1)']){
   const value=snapshot();edit(value.branches[0]);assert.throws(()=>parse(value));
 }
 assert.throws(()=>parse({branches:[branch(),branch()],settings:{}}));
});
test('requests are server-only, uncached and never fall back to Sanity',async()=>{
 const calls=[];
 const api=load(async(url,options)=>{calls.push({url:String(url),options});return new Response(JSON.stringify(snapshot()),{headers:{'Content-Type':'application/json'}})});
 await api.getAdminRestaurantsSnapshot();
 assert.equal(calls[0].url,'https://admin.gosht.uz/api/public/uz-restaurants');
 assert.equal(calls[0].options.cache,'no-store');assert.ok(calls[0].options.signal);
 await assert.rejects(()=>load(async()=>new Response('Unavailable',{status:503})).getAdminRestaurantsSnapshot(),/HTTP 503/);
 await assert.rejects(()=>load(undefined,{GOSHT_ADMIN_API_URL:'https://user:password@example.com'}).getAdminRestaurantsSnapshot(),/Invalid owned/);
 for(const file of ['../lib/getAdminRestaurants.ts','../lib/getRestaurantBranches.ts','../lib/getRestaurantsPageSettings.ts','../app/[lang]/restaurants/[slug]/page.tsx','../app/[lang]/restaurants/[slug]/menu/page.tsx','../app/sitemap.ts']){
   assert.doesNotMatch(readFileSync(new URL(file,import.meta.url),'utf8'),/client\.fetch|@\/lib\/sanity/);
 }
});
