import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
function load(path,imports={}){
  const code=ts.transpileModule(read(path),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const mod={exports:{}};
  new Function('require','module','exports',code)(id=>id in imports?imports[id]:require(id),mod,mod.exports);
  return mod.exports;
}
const venue=load('../lib/eventVenue.ts');
const api=load('../lib/getAdminEvents.ts',{'server-only':{},react:{cache:fn=>fn},'@/lib/eventVenue':venue});
const l=text=>({uz:text,ru:text,en:text});
function event(){return {id:'source-event',slug:'source-event',category:'kids',title:l('Event'),date:l('December 5'),time:l('16:00'),branch:l('Все филиалы GŌSHT'),
  image:'https://admin.gosht.uz/media/default.png',localizedImages:{uz:'https://admin.gosht.uz/media/uz.png'},description:[l('Description')],showOnHome:true,homePriority:1,
  eventDate:'2026-12-05',sortDate:'2026-12-05',updatedAt:'2026-11-29T12:00:00Z'};}

test('owned event parsing preserves variants, dates, venue links and deliberate empty states',()=>{
  const source=event();
  const result=api.parseAdminEventsSnapshot({events:[source]}).events[0];
  assert.equal(result.localizedImages.uz,source.localizedImages.uz);
  assert.equal(result.eventDate,'2026-12-05');
  assert.equal(result.allBranches,true);
  const specific=api.parseAdminEventsSnapshot({events:[{...source,branch:l('West'),branchSlug:'gosht-west',branchReferenceId:'west'}]}).events[0];
  assert.equal(specific.branchSlug,'gosht-west');assert.equal(specific.allBranches,false);
  assert.deepEqual(api.parseAdminEventsSnapshot({events:[]}).events,[]);
  const undated=api.parseAdminEventsSnapshot({events:[{...source,eventDate:undefined,sortDate:'2026-11-23T14:45:59Z'}]}).events[0];
  assert.equal('eventDate' in undated,false);assert.equal(undated.sortDate,'2026-11-23T14:45:59Z');
});

test('malformed payloads never become stale fallback content or broken destinations',()=>{
  for(const patch of [{image:'javascript:alert(1)'},{branchSlug:'../admin'},{eventDate:'2026-02-31'},{homePriority:-1},{title:{ru:'only one language'}}]){
    assert.throws(()=>api.parseAdminEventsSnapshot({events:[{...event(),...patch}]}));
  }
  assert.throws(()=>api.parseAdminEventsSnapshot({events:[event(),event()]}));
  assert.throws(()=>api.parseAdminEventsSnapshot({unexpected:[]}));
});

test('public events are requested without persistent cache and never fall back to Sanity',async()=>{
  const original=global.fetch;
  global.fetch=async(url,options)=>{
    assert.equal(url.pathname,'/api/public/uz-events');
    assert.equal(options.cache,'no-store');
    return new Response(JSON.stringify({events:[event()]}),{headers:{'content-type':'application/json'}});
  };
  try{assert.equal((await api.getAdminEventsSnapshot()).events.length,1)}finally{global.fetch=original}
  const loader=load('../lib/getEvents.ts',{'@/lib/getAdminEvents':{getAdminEventsSnapshot:async()=>{throw Error('API unavailable')}}});
  await assert.rejects(loader.getAllEvents(),/API unavailable/);
  for(const file of ['../lib/getEvents.ts','../lib/getAdminEvents.ts','../app/[lang]/events/[slug]/page.tsx'])assert.doesNotMatch(read(file),/client\.fetch|@\/lib\/sanity/);
});

test('home selection and related events use the same owned snapshot and keep home priority',async()=>{
  const snapshot=api.parseAdminEventsSnapshot({events:[event(),{...event(),id:'second',slug:'second',homePriority:0}],settings:{initialVisibleCount:8,home:{heading:{ru:'События'},featuredEventId:'second'}}});
  const loader=load('../lib/getEvents.ts',{'@/lib/getAdminEvents':{getAdminEventsSnapshot:async()=>snapshot}});
  assert.equal((await loader.getHomeEventsSectionData()).featuredEvent.id,'second');
  assert.equal((await loader.getEventsListingPageData()).initialVisibleCount,8);
  const detail=await loader.getEventDetailPageData('source-event');
  assert.equal(detail.event.id,'source-event');assert.equal(detail.relatedEvents[0].id,'second');
  assert.equal((await loader.getEventDetailPageData('not-published')).event,null);
});
