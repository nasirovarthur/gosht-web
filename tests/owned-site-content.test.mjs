import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
function load(file,imports={}){const mod={exports:{}};new Function('require','module','exports',ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(id=>id in imports?imports[id]:require(id),mod,mod.exports);return mod.exports;}
const transport=load('../lib/getAdminSiteContent.ts',{'server-only':{},react:{cache:fn=>fn}});
const empty=()=>Object.fromEntries(['navigation','footer','feedback','about','partners','projectsPage','companyProjects','jobsSettings','jobProfessions','jobVacancies','homeHero','homeRunningLine','homeGroupStory','homeEvents'].map(k=>[k,['companyProjects','jobProfessions','jobVacancies'].includes(k)?[]:null]));
test('owned site snapshot preserves translations and deliberate empty collections, and refuses incomplete or old cloud media',()=>{
 const source=empty();source.homeHero={slides:[{title:{ru:'Оригинал',uz:'Asl',en:'Original'},customImage:'https://admin.gosht.uz/media/sanity/photo.jpg'}]};assert.deepEqual(transport.parseAdminSiteContent(source),source);
 for(const value of [{}, {...empty(),companyProjects:null}, {...source,homeHero:{image:'https://cdn.sanity.io/image.jpg'}}])assert.throws(()=>transport.parseAdminSiteContent(value));
});
test('every remaining site reader uses the owned snapshot without a Sanity runtime import',async()=>{
 for(const file of ['getNavigation','getFooterSettings','getFeedbackSettings','getAboutPage','getPartnersPage','getProjects','getJobsPage','getHomePageSettings'])assert.doesNotMatch(read('../lib/'+file+'.ts'),/client\.fetch|from ['"].*sanity/);
 const original=global.fetch;global.fetch=async(url,options)=>{assert.equal(url.pathname,'/api/public/uz-site-content');assert.equal(options.cache,'no-store');return new Response(JSON.stringify(empty()),{headers:{'content-type':'application/json'}})};
 try{assert.deepEqual(await transport.getAdminSitePart('jobVacancies'),[])}finally{global.fetch=original}
});
test('hidden projects and vacancies never become fictional fallback records',async()=>{
 const own={'@/lib/getAdminSiteContent':{getAdminSitePart:async key=>['companyProjects','jobProfessions','jobVacancies'].includes(key)?[]:null}};
 assert.deepEqual((await load('../lib/getProjects.ts',own).getProjectsPageData()).projects,[]);
 const jobs=load('../lib/getJobsPage.ts',{...own,'@/lib/jobsData':load('../lib/jobsData.ts')});
 assert.deepEqual((await jobs.getJobsPageData()).vacancies,[]);
});
test('opening banner remains managed, with the approved focus, gradient and no code fallback',async()=>{
 assert.doesNotMatch(read('../components/HeroSlider.tsx'),/muqimiyOpeningSlide/);
 const source=read('../lib/getAdminHomepageBanner.ts');assert.match(source,/banner.imageFocus/);assert.match(source,/transparent 40%/);assert.match(source,/rgb\(13 13 13 \/ 98%\)/);
 const original=global.fetch;const previous=process.env.GOSHT_ADMIN_API_URL;process.env.GOSHT_ADMIN_API_URL='https://admin.gosht.uz/api';global.fetch=async()=>Response.json({banner:null});
 try{assert.equal(await load('../lib/getAdminHomepageBanner.ts',{'server-only':{}}).getAdminHomepageBanner('ru'),null)}finally{global.fetch=original;if(previous===undefined)delete process.env.GOSHT_ADMIN_API_URL;else process.env.GOSHT_ADMIN_API_URL=previous}
});
