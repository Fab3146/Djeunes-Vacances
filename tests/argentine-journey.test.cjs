const test=require('node:test'),assert=require('node:assert/strict');
const DATA=require('../data/argentine/catalog.json'),PHOTOS=require('../data/argentine/gallery.json');
const E=require('../src/argentine/engine.cjs')(DATA),J=require('../src/argentine/journey.js');
const routes=E.planner.suggestions(E.defaultState()).results;
test('presentation separates inter-stage transport from local excursions without changing totals or snapshots',()=>{
 for(const r of routes){const before=JSON.stringify(r),j=J.describe(r.assessment);assert.equal(j.transferMinutes+j.localMinutes,r.assessment.transportMinutes);assert.equal(j.stays.reduce((n,b)=>n+b.nights,0),r.assessment.hotelNights);assert.equal(j.days.length,r.assessment.days.length);assert.equal(JSON.stringify(r),before);}
});
test('a short stage transfer remains a transfer while a long excursion keeps the same base',()=>{
 assert.equal(J.scope({kind:'car',start:540,end:570,linkId:'short-stage'}),'transfer');
 const r=routes.find(r=>r.key==='nord_iguazu-flight'),j=J.describe(r.assessment),local=j.days.find(d=>d.localMinutes>=180&&!d.transfers.length);
 assert.ok(local);assert.equal(local.sameBase,true);assert.ok(local.local.every(e=>J.scope(e)==='local'));assert.ok(local.stay.nights>=2);
 const excursion=j.days.find(d=>d.day.activities.some(x=>x.excursion));assert.ok(excursion.sameBase);assert.equal(excursion.transfers.length,0);
});
test('stay numbering groups consecutive nights and treats returning to BA as a new stay',()=>{
 const j=J.describe(routes.find(r=>r.key==='nord_iguazu-flight').assessment),ba=j.stays.filter(b=>b.id==='ba');assert.equal(ba.length,2);assert.notEqual(ba[0].number,ba[1].number);
 for(const stay of j.stays){const nights=j.days.filter(d=>d.stay===stay);assert.deepEqual(nights.map(d=>d.nightNumber),Array.from({length:stay.nights},(_,i)=>i+1));assert.equal(nights[0].sameBase,false);assert.ok(nights.slice(1).every(d=>d.sameBase));}
});
test('overnight bus and international travel never become hotel nights or local excursions',()=>{
 const r=routes.find(r=>r.assessment.busNights),j=J.describe(r.assessment);assert.ok(r);assert.equal(j.days.filter(d=>d.day.night?.kind==='bus').length,r.assessment.busNights);
 for(const d of j.days.filter(d=>d.day.night?.kind==='bus')){assert.equal(d.stay,null);assert.ok(d.transfers.some(e=>e.kind==='bus'));}
 assert.ok(j.days.filter(d=>d.international).every(d=>!d.transfers.some(e=>e.kind==='international')));
});
test('gallery photos and map numbers come from actual overnight bases or scheduled visits',()=>{
 for(const r of routes){const deck=J.photoDeck(r,r.assessment,PHOTOS,E.byId);assert.ok(deck.length>3,r.key);const allowed=new Set([...r.stops.filter(s=>s.nights).map(s=>s.id),...r.assessment.visited]);assert.ok(deck.every(x=>allowed.has(x.id)&&x.photo.author&&x.photo.license));assert.equal(new Set(deck.map(x=>x.photo.data)).size,deck.length);
 const m=J.routePlaces(r,r.assessment,E.byId);assert.equal(m.bases.length,r.stops.filter(s=>s.nights).length);assert.ok(m.ids.every(id=>E.byId[id]));assert.deepEqual(m.bases.map(b=>b.number),m.bases.map((_,i)=>i+1));}
});
