import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import ts from 'typescript';

const require=createRequire(import.meta.url);
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
function load(file,imports={}) {
  const mod={exports:{}};
  const code=ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
  new Function('require','module','exports',code)(id=>id in imports?imports[id]:require(id),mod,mod.exports);
  return mod.exports;
}
const i18n=load('../types/i18n.ts');
const site=load('../lib/seo/site.ts');
const schema=load('../lib/seo/schema.ts',{'@/lib/seo/site':site});
const data=load('../lib/eventsData.ts');
const own=restaurants=>load('../lib/seo/event.ts',{
  '@/lib/eventsData':data,'@/lib/getAdminRestaurants':restaurants,'@/types/i18n':i18n,
  '@/lib/seo/schema':schema,'@/lib/seo/site':site,
});
const api=own({});
const text=value=>({ru:value,uz:value,en:value});
const event={
  id:'kids',slug:'polar-expedition-december-5',category:'kids',branchSlug:'gosht-boulevard',
  eventDate:'2026-12-05',date:text('5 December 2026'),time:{ru:'17:00–20:00',uz:'17:00–20:00',en:'5:00 PM–8:00 PM'},
  title:{ru:'Полярная экспедиция',uz:'Qutb ekspeditsiyasi',en:'Polar Expedition'},branch:text('GŌSHT BOULEVARD'),
  image:'https://admin.gosht.uz/media/event.png',localizedImages:{en:'https://admin.gosht.uz/media/event-en.png'},
  description:[{ru:'Программа с аниматорами GŌSHT Kids.',uz:'GŌSHT Kids animatorlari bilan dastur.',en:'A program with GŌSHT Kids entertainers.'},{ru:'Участие: бесплатно',uz:'Ishtirok: bepul',en:'Admission: Free'}],
};
const venue={slug:'gosht-boulevard',city:'tashkent',address:{ru:'ул. Укчи, 3',uz:'O‘qchi ko‘chasi, 3',en:'3 Ukchi Street'}};

test('real kids events include start, end, free admission, confirmed host and exact branch address in all languages',()=>{
  for(const lang of ['ru','uz','en']) {
    const result=api.buildEventStructuredData(event,lang,venue);
    assert.equal(result['@type'],'Event');
    assert.equal(result.startDate,'2026-12-05T17:00:00+05:00');
    assert.equal(result.endDate,'2026-12-05T20:00:00+05:00');
    assert.equal(result.name,event.title[lang]);
    assert.equal(result.description,event.description.map(p=>p[lang]).join(' '));
    assert.equal(result.location.address.streetAddress,venue.address[lang]);
    assert.equal(result.location.address.addressCountry,'UZ');
    assert.equal(result.location.url,`https://gosht.uz/${lang}/restaurants/gosht-boulevard`);
    assert.equal(result.offers.url,`https://gosht.uz/${lang}/events/${event.slug}`);
    assert.equal(result.offers.price,0);assert.equal(result.offers.priceCurrency,'UZS');
    assert.equal(result.isAccessibleForFree,true);assert.equal(result.performer.name,'GŌSHT Kids');
    assert.ok(result.organizer.name&&result.organizer.url);
    assert.deepEqual(result.image,[data.getEventImage(event,lang)]);
    assert.equal(result.offers.availability,undefined,'Do not invent ticket inventory');
  }
});

test('promotions, undated records, recurring programs and ambiguous times never become Event rich results',()=>{
  for(const changes of [
    {allBranches:true,time:text('Ежедневно до 13:00')},
    {eventDate:undefined,time:text('22:00–03:00'),date:text('Каждый день')},
    {date:text('Every day')},{date:text('Har kuni')},
    {time:text('Time to be confirmed')},{time:text('25:00–26:00')},
    {time:text('17:60–20:00')},{time:text('17:00–17:00')},
    {time:text('5:00–8:00 PM')},{time:{...event.time,en:'6:00 PM–8:00 PM'}},
    {branchSlug:undefined},{eventDate:'2026-02-30'},{eventDate:'not-a-date'},
  ])assert.equal(api.buildEventStructuredData({...event,...changes},'ru',venue),null,JSON.stringify(changes));
});

test('midnight crossings preserve the correct next local date and never invent a midnight start',()=>{
  const result=api.getEventSchedule({...event,eventDate:'2026-12-31',time:text('22:00–03:00')});
  assert.deepEqual(result,{startDate:'2026-12-31T22:00:00+05:00',endDate:'2027-01-01T03:00:00+05:00'});
  assert.equal(api.getEventSchedule({...event,time:text('17:00')}),null);
});

test('unknown prices and unnamed performers are omitted, not silently treated as free or as GOSHT Kids',()=>{
  for(const description of [[text('Участие: уточняйте стоимость')],[text('Участие: бесплатно при заказе блюда')],[text('Мероприятие в GŌSHT Kids')]]) {
    const result=api.buildEventStructuredData({...event,description},'ru',venue);
    assert.ok(result);assert.equal(result.offers,undefined);assert.equal(result.isAccessibleForFree,undefined);assert.equal(result.performer,undefined);
  }
});

test('an unknown, foreign or mismatched branch cannot supply an invented event address',()=>{
  for(const value of [undefined,{...venue,city:'new_york'},{...venue,slug:'gosht-west'},{...venue,address:{}}])assert.equal(api.buildEventStructuredData(event,'ru',value),null);
});

test('metadata uses the owned live venue and gracefully omits only Event on a venue service failure',async()=>{
  const reader=own({getAdminRestaurantsSnapshot:async()=>({branches:[venue]})});
  assert.equal((await reader.getEventStructuredData(event,'en')).endDate,'2026-12-05T20:00:00+05:00');
  const original=console.error;console.error=()=>{};
  try{const failed=own({getAdminRestaurantsSnapshot:async()=>{throw Error('offline')}});assert.equal(await failed.getEventStructuredData(event,'ru'),null);}finally{console.error=original;}
});

test('the event route renders the original UI and breadcrumbs but uses the new factual metadata helper',()=>{
  const route=read('../app/[lang]/events/[slug]/page.tsx');
  assert.match(route,/await getEventStructuredData\(event, language\)/);
  assert.match(route,/<EventDetailPage/);assert.match(route,/eventSchema \? \[eventSchema, breadcrumbSchema\] : \[breadcrumbSchema\]/);
});
