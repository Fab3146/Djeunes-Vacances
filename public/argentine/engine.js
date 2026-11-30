/* Deterministic itinerary and decision engine. All prices are dated evidence or
 * explicitly labelled estimates; no reservation or live availability is implied. */
function createPlanner(DATA,E){
 'use strict';
 const copy=E.clone, places=E.byId, mobility=DATA.mobility||{links:[],sources:[]}, prices=DATA.pricing||{destinations:{},sources:[]};
 const MODES=['all','car','bus','flight','mix'];
 const defaults=()=>({threshold:4,minVotes:4,mode:'all',realico:'compare',realicoNights:2,freeFamily:0,lodging:'shared',vehicle:'cars',reserve:10,budgetCap:null,required:[],excluded:[],overrides:{}});
 const isObject=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
 const safeUrl=s=>typeof s==='string'&&/^https?:\/\//i.test(s);
 function parsePlanning(raw){
  if(raw==null)return defaults();if(!isObject(raw))throw Error('Contraintes invalides.');const p={...defaults(),...copy(raw)};
  if(!finite(p.threshold,0,5)||!Number.isInteger(p.minVotes)||p.minVotes<1||p.minVotes>9||!MODES.includes(p.mode)||!['compare','with','without'].includes(p.realico)||!Number.isInteger(p.realicoNights)||p.realicoNights<1||p.realicoNights>5||!Number.isInteger(p.freeFamily)||p.freeFamily<0||p.freeFamily>9||!['shared','hotel'].includes(p.lodging)||!['cars','minibus'].includes(p.vehicle)||!finite(p.reserve,0,40)||!(p.budgetCap===null||finite(p.budgetCap,1,100000)))throw Error('Contraintes hors limites.');
  for(const key of ['required','excluded'])if(!Array.isArray(p[key])||p[key].length>51||new Set(p[key]).size!==p[key].length||p[key].some(id=>!places[id]||places[id].hidden))throw Error('Destination imposée ou exclue invalide.');
  if(p.required.some(id=>p.excluded.includes(id)))throw Error('Un lieu ne peut pas être imposé et exclu à la fois.');
  if(!isObject(p.overrides)||Object.keys(p.overrides).length>300)throw Error('Trop de devis.');
  for(const [key,v]of Object.entries(p.overrides))if(!/^[a-zA-Z0-9_:|.-]{1,140}$/.test(key)||!isObject(v)||!finite(v.amount,0,1000000)||typeof v.label!=='string'||v.label.length>200||typeof v.url!=='string'||(v.url&&!safeUrl(v.url))||v.url.length>2000||!['quote','booked'].includes(v.status))throw Error('Un devis est invalide.');
  return Object.fromEntries(Object.keys(defaults()).map(k=>[k,p[k]]));
 }
 function priorities(state){const p=state.planning||defaults();return DATA.destinations.filter(d=>!d.hidden&&!d.transit).map(d=>({id:d.id,name:d.name,...E.votesFor(state,d.id)})).filter(d=>d.count>=p.minVotes&&d.average>p.threshold).sort((a,b)=>b.average-a.average||b.count-a.count||a.id.localeCompare(b.id));}
 const roadLinks=Object.entries(DATA.legs).map(([key,l])=>{const [from,to]=key.split('|');return {id:'road-'+from+'-'+to,from,to,mode:'car',minutes:l.minutes,km:l.km,departureTime:'09:00',arrivalDayOffset:0,overnight:false,accessMinutes:0,arrivalMinutes:0,checkinMinutes:0,scheduleStatus:'road',verifiedDates:[],sourceIds:[],sourceNote:l.source};});
 const links=[...roadLinks.filter(l=>!mobility.links.some(m=>m.from===l.from&&m.to===l.to&&m.mode==='car')),...mobility.links];
 const linkById=Object.fromEntries(links.map(l=>[l.id,l]));
 const parseTime=s=>/^\d\d:\d\d$/.test(s||'')?Number(s.slice(0,2))*60+Number(s.slice(3)):660;
 const clock=n=>`${String(Math.floor(n/60)%24).padStart(2,'0')}:${String(Math.round(n%60)).padStart(2,'0')}`;
 const door=l=>l.minutes+(l.accessMinutes||0)+(l.checkinMinutes||0)+(l.arrivalMinutes||0)+(l.mode==='car'?E.breaks(l.minutes):0);
 function path(from,to,modes,maxDrive){
  if(from===to)return [];
  const queue=[{id:from,cost:0,path:[],seen:[from]}],best=new Map();
  while(queue.length){queue.sort((a,b)=>a.cost-b.cost);const n=queue.shift();if(n.id===to)return n.path;if(n.path.length>=5||best.has(n.id)&&best.get(n.id)<=n.cost)continue;best.set(n.id,n.cost);
   for(const l of links.filter(l=>l.from===n.id&&modes.includes(l.mode)&&!n.seen.includes(l.to)&&places[l.to])){
    if(l.mode==='bus'&&(!l.overnight||l.minutes>720))continue;
    if(l.mode==='car'&&l.minutes>maxDrive*60)continue;
    queue.push({id:l.to,cost:n.cost+door(l)+(l.mode==='car'?0:90),path:[...n.path,l],seen:[...n.seen,l.to]});
   }
  }return null;
 }
 const stop=(id,nights)=>({id,nights});
 const blocks=[
  {id:'cuyo_favoris',title:'Merlo, San Rafael et la pampa',family:'Pampa & Cuyo',cover:'sanrafael',stops:[stop('areco',1),stop('junin',1),stop('riocuarto',1),stop('sanluis',1),stop('sanrafael',3),stop('sanluis',1),stop('merlo',2),stop('riocuarto',1),stop('junin',1)],excursions:[]},
  {id:'nord',title:'Les couleurs du Nord-Ouest',family:'Nord-Ouest',cover:'salinas',stops:[stop('salta',2),stop('cafayate',2),stop('salta',0),stop('purmamarca',3),stop('salta',0)],excursions:[{base:'purmamarca',id:'salinas'},{base:'purmamarca',id:'humahuaca'}]},
  {id:'nord_court',title:'Salinas Grandes et Humahuaca',family:'Nord-Ouest',cover:'humahuaca',stops:[stop('salta',1),stop('purmamarca',3),stop('salta',0)],excursions:[{base:'purmamarca',id:'salinas'},{base:'purmamarca',id:'humahuaca'}]},
  {id:'iguazu',title:'Iguazú, au rythme de la forêt',family:'Iguazú',cover:'iguazu',stops:[stop('iguazu',3)],excursions:[]},
  {id:'lacs',title:'Bariloche et la route des Sept Lacs',family:'Lacs de Patagonie',cover:'bariloche',stops:[stop('bariloche',3),stop('angostura',1),stop('sanmartin',2),stop('angostura',0),stop('bariloche',0)],excursions:[]},
  {id:'lacs_alerces',title:'Les lacs et les forêts de Los Alerces',family:'Lacs de Patagonie',cover:'alerces',stops:[stop('bariloche',3),stop('angostura',2),stop('bariloche',0),stop('alerces',3),stop('bariloche',0)],excursions:[]},
  {id:'parcs',title:'Talampaya et la vallée de la Lune',family:'Parcs de Cuyo',cover:'talampaya',stops:[stop('larioja',1),stop('villaunion',3),stop('larioja',0)],excursions:[{base:'villaunion',id:'talampaya'},{base:'villaunion',id:'ischigualasto'}]}
 ];
 const combinations=[['nord','iguazu'],['nord_court','iguazu'],['lacs','iguazu'],['parcs','nord_court'],['parcs','iguazu']];
 function recipes(){const available=blocks.filter(b=>b.stops.every(s=>places[s.id]));return [...available,...combinations.map(ids=>{const parts=ids.map(id=>available.find(b=>b.id===id));return parts.every(Boolean)?{id:ids.join('_'),title:parts.map(b=>b.family).join(' & '),family:parts.map(b=>b.family).join(' · '),cover:parts[0].cover,stops:parts.flatMap(b=>b.stops),excursions:parts.flatMap(b=>b.excursions)}:null;}).filter(Boolean)];}
 function build(state,recipe,profile,family){
  const p=state.planning||defaults(),modes=profile==='car'?['car']:profile==='bus'?['car','bus']:profile==='flight'?['car','flight']:['car','bus','flight'];
  let requested=[stop('ba',1),...copy(recipe.stops),stop('ba',1)];
  if(family){if(recipe.id==='cuyo_favoris')requested=profile==='bus'?[stop('ba',1),stop('realico',p.realicoNights),stop('sanrafael',3),stop('sanluis',1),stop('merlo',2),stop('riocuarto',1),stop('junin',1),stop('ba',1)]:[stop('ba',1),stop('areco',1),stop('junin',1),stop('realico',p.realicoNights),stop('sanrafael',3),stop('sanluis',1),stop('merlo',2),stop('riocuarto',1),stop('junin',1),stop('ba',1)];else requested.splice(1,0,stop('realico',p.realicoNights),stop('ba',0));}
  const result={kind:'multimodal',key:recipe.id+'-'+profile+(family?'-famille':''),title:recipe.title+(family?' · chez Oli':''),family:recipe.family,cover:recipe.cover,stops:[requested[0]],legIds:[],excursions:copy(recipe.excursions),minima:[requested[0].nights],familyVisit:family};
  let sameDay=0;
  for(let i=1;i<requested.length;i++){
   const from=result.stops.at(-1),target=requested[i];const nightLink=['bus','mix'].includes(profile)?links.find(l=>l.mode==='bus'&&l.from===from.id&&l.to===target.id&&l.minutes<=720):null;
   const route=nightLink?[nightLink]:path(from.id,target.id,modes,state.settings.maxDrive);
   if(!route)return {...result,buildError:`Liaison ${places[from.id]?.name} → ${places[target.id]?.name} non documentée dans ce mode.`};
   if(from.nights>0)sameDay=0;
   for(let j=0;j<route.length;j++){
    const l=route[j],last=j===route.length-1;
    if(l.mode==='car'&&sameDay+l.minutes>state.settings.maxDrive*60){const lastStop=result.stops.at(-1);if(lastStop.nights===0){lastStop.nights=1;result.minima[result.minima.length-1]=1;}sameDay=0;}
    result.legIds.push(l.id);const s={id:l.to,nights:last?target.nights:0};result.stops.push(s);result.minima.push(s.nights);sameDay+=l.mode==='car'?l.minutes:0;
    if(s.nights>0||l.overnight)sameDay=0;
   }
  }
  const used=result.legIds.map(id=>linkById[id].mode);
  if(profile==='flight'&&!used.includes('flight')||profile==='bus'&&!used.includes('bus')||profile==='mix'&&(!used.includes('flight')||!used.includes('bus')))return null;
  let left=E.nightsBetween(state.settings.arrival,state.settings.departure)-result.stops.reduce((s,n)=>s+n.nights,0)-result.legIds.filter(id=>linkById[id].overnight).length;
  const focus=result.stops.map((s,i)=>i).filter(i=>result.stops[i].nights>0&&!places[result.stops[i].id].transit&&result.stops[i].id!=='realico'&&i<result.stops.length-1);
  while(left>0&&focus.length){const ranked=[...focus].sort((a,b)=>{const rank=i=>{const s=result.stops[i],v=E.votesFor(state,s.id);return ((v.average||3)/5)/(s.nights+1)*(s.id==='ba'?.8:1);};return rank(b)-rank(a)||a-b;});result.stops[ranked[0]].nights++;left--;}
  return result;
 }
 function coverage(state,ids){
  const unique=new Set(ids),priority=priorities(state),included=priority.filter(d=>unique.has(d.id)),omitted=priority.filter(d=>!unique.has(d.id));
  const people=state.profiles.map(p=>{const wishes=Object.entries(p.votes).filter(([,n])=>n>=4).map(([id])=>id);return {id:p.id,name:p.name,answered:Object.keys(p.votes).length>0,total:wishes.length,covered:wishes.filter(id=>unique.has(id)).length};});
  const answered=people.filter(p=>p.total);return {included,omitted,people,score:included.length,fairness:answered.length?answered.reduce((s,p)=>s+p.covered/p.total,0)/answered.length:0};
 }
 function timetable(state,route){
  const errors=[],warnings=[],days=[],extraLodging=[],segments=[];const count=E.nightsBetween(state.settings.arrival,state.settings.departure);
  if(route.buildError)errors.push(route.buildError);
  const day=date=>{let d=days.find(d=>d.date===date);if(!d){d={date,id:'ba',events:[],activities:[],night:null,recovery:false,drive:0,pauses:0,travelMinutes:0};days.push(d);}return d;};
  let cursor=state.settings.arrival,time=1220,current=day(cursor);current.id='ba';current.events.push({kind:'international',start:0,end:1440,label:'Arrivée EZE à 20 h 20 · installation à Buenos Aires'});
  let nightBuses=0,flightCount=0,km=0,transport=0,lastBA=cursor;
  const hotel=(d,id)=>{if(d.night)errors.push(`Deux nuits superposées le ${d.date}.`);d.night={kind:'hotel',id};d.id=id;};
  for(let i=0;i<route.stops.length;i++){
   const s=route.stops[i];if(!places[s.id]){errors.push('Étape inconnue.');continue;}if(!Number.isInteger(s.nights)||s.nights<0||s.nights>14){errors.push('Nombre de nuits invalide.');continue;}if(s.nights<(route.minima?.[i]||0))errors.push(`${places[s.id].name} : séjour trop court.`);
   if(s.nights>0){for(let n=0;n<s.nights;n++){const d=day(cursor);hotel(d,s.id);cursor=E.plusDays(cursor,1);time=540;}}
   if(i===route.stops.length-1)break;
   const l=linkById[route.legIds[i]];
   if(!l||l.from!==s.id||l.to!==route.stops[i+1].id){errors.push('Liaison incohérente ou non documentée.');continue;}
   let start=time,departure,arrival;const d=day(cursor);d.id=s.id;
   if(l.mode==='car'){departure=start;arrival=departure+door(l);d.drive+=l.minutes;d.pauses+=E.breaks(l.minutes);km+=l.km||0;}
   else {
    if(l.mode==='bus'){nightBuses++;if(l.minutes>720)errors.push('Un trajet en bus dépasse douze heures.');}
    else flightCount++;
    const preparation=(l.accessMinutes||0)+(l.checkinMinutes||0);departure=parseTime(l.departureTime);start=departure-preparation;
    if(start<time){if(l.verifiedDates?.includes(cursor))errors.push(`Correspondance impossible le ${cursor} vers ${places[l.to].name}.`);else{start=time;departure=start+preparation;}}
    arrival=departure+l.minutes+(l.arrivalMinutes||0);
    if(!l.verifiedDates?.includes(cursor))warnings.push(`Horaire à confirmer : ${places[l.from].name} → ${places[l.to].name}, ${cursor}.`);
   }
   const seg={...copy(l),date:cursor,start,departure,arrival,doorMinutes:arrival-start};segments.push(seg);transport+=arrival-start;d.travelMinutes+=Math.min(1440,arrival)-start;
   d.events.push({kind:l.mode,start,end:Math.min(1440,arrival),label:`${places[l.from].name} → ${places[l.to].name}`,linkId:l.id});
   if(l.overnight){
    if(arrival<1440)arrival+=1440;
    d.night={kind:'bus',id:l.to};if(l.requiresArrivalNightLodging)extraLodging.push({id:l.to,date:cursor,reason:'Chambre prévue dès l’arrivée au milieu de la nuit.'});
    cursor=E.plusDays(cursor,1);const next=day(cursor);next.id=l.to;next.recovery=true;next.events.push({kind:'rest',start:0,end:720,label:'Arrivée et récupération après le bus'});time=Math.max(720,arrival-1440);
   }else{if(arrival>1440)errors.push(`Transfert trop tardif le ${cursor} ; ajouter une nuit de liaison.`);time=arrival;d.id=l.to;}
   if(l.to==='ba')lastBA=cursor;
  }
  const final=day(state.settings.departure);final.id='ba';final.events.push({kind:'international',start:1050,end:1440,label:'Transfert EZE · vol à 22 h 40'});
  if(cursor!==state.settings.departure)errors.push(`${Math.abs(E.nightsBetween(cursor,state.settings.departure))} nuit(s) ${cursor>state.settings.departure?'en trop':'à affecter'} : ajuster les étapes.`);
  if(route.stops[0]?.id!=='ba'||route.stops.at(-1)?.id!=='ba'||route.stops.at(-1)?.nights<1||lastBA>E.plusDays(state.settings.departure,-1))errors.push('Retour à Buenos Aires requis au plus tard la veille du départ.');
  if(nightBuses>4)errors.push('Plus de quatre trajets de nuit en bus.');
  const windows=(d,a,b)=>{let ranges=[[a,b]];for(const e of d.events.filter(e=>e.kind!=='activity'))ranges=ranges.flatMap(([x,y])=>e.end<=x||e.start>=y?[[x,y]]:[[x,Math.min(y,e.start)],[Math.max(x,e.end),y]].filter(([u,v])=>v>u));return ranges;};
  const free=(d,a,b)=>windows(d,a,b).reduce((n,[x,y])=>n+y-x,0);
  const visited=new Set();
  for(const x of route.excursions||[]){
   const outPath=path(x.base,x.id,['car'],state.settings.maxDrive),backPath=path(x.id,x.base,['car'],state.settings.maxDrive);
   const combine=list=>list?.length?{minutes:list.reduce((n,l)=>n+l.minutes,0),km:list.reduce((n,l)=>n+(l.km||0),0)}:null;const out=combine(outPath),back=combine(backPath);
   const activity=places[x.id]?.activities[0];if(!out||!back||!activity){warnings.push(`Excursion non documentée : ${places[x.id]?.name||x.id}.`);continue;}
   const drive=out.minutes+back.minutes,pauses=E.breaks(drive),hours=activity.hours||2;
   const d=days.find(d=>d.id===x.base&&d.night?.kind==='hotel'&&!d.recovery&&!d.activities.length&&d.events.length===0&&drive<=state.settings.maxDrive*60&&drive+pauses+hours*60<=570);
   if(!d){warnings.push(`Temps insuffisant pour l’excursion à ${places[x.id].name}.`);continue;}
   d.drive+=drive;d.pauses+=pauses;d.travelMinutes+=drive+pauses;km+=(out.km||0)+(back.km||0);transport+=drive+pauses;d.activities.push({id:x.id,index:0,name:activity.name,hours,excursion:true});
   d.events.push({kind:'car',start:540,end:540+out.minutes+E.breaks(out.minutes),label:`Excursion : ${places[x.id].name}`},{kind:'activity',start:540+out.minutes+E.breaks(out.minutes),end:540+out.minutes+E.breaks(out.minutes)+hours*60,label:activity.name},{kind:'car',start:540+out.minutes+E.breaks(out.minutes)+hours*60,end:540+drive+pauses+hours*60,label:'Retour à la base'});visited.add(x.id);
  }
  const used=new Set();
  for(const d of days.sort((a,b)=>a.date.localeCompare(b.date))){
   if(d.drive>state.settings.maxDrive*60)errors.push(`Le ${d.date} dépasse la limite de conduite cumulée.`);
   if(!d.activities.length&&d.date!==state.settings.arrival){const destination=places[d.id];const options=(destination?.activities||[]).map((a,index)=>({...a,index})).filter(a=>!used.has(d.id+':'+a.index)&&(a.driveMinutes||0)+d.drive<=state.settings.maxDrive*60);
    const ranges=a=>windows(d,/soir|tango|dîner/i.test(a.name)?1080:540,/soir|tango|dîner/i.test(a.name)?1320:1110),localTransfer=d.id==='iguazu'?90:0;const a=options.find(a=>ranges(a).some(([x,y])=>y-x>=a.hours*60+(a.driveMinutes||0)+E.breaks(a.driveMinutes||0)+localTransfer));
    if(a){const local=a.driveMinutes||0,pause=E.breaks(local),start=ranges(a).find(([x,y])=>y-x>=a.hours*60+local+pause+localTransfer)[0];d.activities.push({id:d.id,index:a.index,name:a.name,hours:a.hours});if(localTransfer){d.events.push({kind:'local',start,end:start+localTransfer,label:'Transfert local aller-retour estimé · navette / taxi'});d.travelMinutes+=localTransfer;transport+=localTransfer;}if(local)d.events.push({kind:'car',start,end:start+local+pause,label:'Déplacement local et pauses'});d.events.push({kind:'activity',start:start+local+pause+localTransfer,end:start+local+pause+localTransfer+a.hours*60,label:a.name});d.drive+=local;d.pauses+=pause;d.travelMinutes+=local+pause;transport+=local+pause;used.add(d.id+':'+a.index);}
   }
   d.morningHours=Math.max(0,free(d,540,720))/60;d.afternoonHours=Math.max(0,free(d,840,1080))/60;d.halfDays=Number(d.morningHours>=3)+Number(d.afternoonHours>=3);if(!places[d.id]?.transit&&route.stops.some(s=>s.id===d.id&&s.nights>0)&&(d.halfDays>0||d.activities.some(a=>a.id===d.id)))visited.add(d.id);
  }
  return {feasible:!errors.length,errors:[...new Set(errors)],warnings:[...new Set(warnings)],days,segments,extraLodging,nightBuses,flightCount,km,transportMinutes:transport,drive:days.reduce((s,d)=>s+d.drive,0),pauses:days.reduce((s,d)=>s+d.pauses,0),hotelNights:days.filter(d=>d.night?.kind==='hotel').length,busNights:days.filter(d=>d.night?.kind==='bus').length,totalNights:days.filter(d=>d.night).length,expectedNights:count,lastBA,fullDays:days.filter(d=>d.halfDays===2).length,halfDays:days.filter(d=>d.halfDays===1).length,longDriveDays:days.filter(d=>d.drive>=240).length,visited:[...visited]};
 }
 function unitPrice(raw){if(!raw)return null;const p=raw.price||raw;return {low:p.low,mid:p.mid,high:p.high,currency:p.currency||'EUR',status:p.status||'estimate',sourceIds:p.sourceIds||[],note:p.note||'',unit:p.unit,checkedAt:p.checkedAt||prices.checkedAt};}
 function budget(state,route,a){
  const p=state.planning||defaults(),rows=[],fx=prices.fx||{EUR:1};
  function add(key,label,category,quantity,raw,extra={}){const base=unitPrice(raw),override=p.overrides[key],rate=base&&fx[base.currency];const missing=!override&&(!base||!rate||![base.low,base.mid,base.high].every(n=>finite(n,0,10000000))||base.status==='missing');
   rows.push({key,label,category,quantity,unit:base?.unit||'',low:override?override.amount:missing?null:base.low*quantity/rate,mid:override?override.amount:missing?null:base.mid*quantity/rate,high:override?override.amount:missing?null:base.high*quantity/rate,status:override?override.status:missing?'missing':base.status,sourceIds:base?.sourceIds||[],sourceUrl:override?.url||'',note:override?override.label:base?.note||'Montant à vérifier.',checkedAt:override?override.checkedAt||null:base?.checkedAt||null,original:base,...extra});}
  const lodging=(id,date,extra=false)=>{const d=prices.destinations?.[id],family=id==='realico'?Math.max(0,9-p.freeFamily)/9:1;if(!family)return;add(`lodging:${id}:${date}${extra?':arrival':''}`,`${places[id]?.name} · nuit du ${date}${extra?' (arrivée nocturne)':''}`,'lodging',family,d?.lodging?.[p.lodging],family<1?{note:'Réduction proportionnelle supposée pour les personnes hébergées en famille ; à remplacer par le devis réel du logement restant.'}:{});};
  for(const d of a.days){if(d.night?.kind==='hotel')lodging(d.night.id,d.date);const food=prices.destinations?.[d.id]?.meals;add('meals:'+d.date,`Repas · ${d.date}`,'meals',9*(d.date===state.settings.arrival?1/3:1),food);
   const feeGroups=new Set();for(const activity of d.activities){const raw=prices.destinations?.[activity.id]?.activities?.find(x=>x.index===activity.index),key=`activity:${activity.id}:${activity.index}:${d.date}`;if(raw?.feeGroup&&feeGroups.has(raw.feeGroup))continue;if(raw?.feeGroup)feeGroups.add(raw.feeGroup);add(key,`${activity.name} · ${d.date}`,'activities',raw?.unit==='group'?1:9,raw);
    // A user quote replaces the complete activity line, including compulsory fees.
    if(!p.overrides[key])for(const [i,fee]of [...(raw?.knownComponents||[]),...(raw?.additionalFees||[])].entries()){if(fee.feeGroup&&feeGroups.has(fee.feeGroup))continue;if(fee.feeGroup)feeGroups.add(fee.feeGroup);add(key+':fee'+i,`Entrée obligatoire · ${activity.name} · ${d.date}`,'activities',fee.unit==='group'?1:9,fee);}
   }}
  for(const l of a.extraLodging)lodging(l.id,l.date,true);
  for(const l of a.segments.filter(l=>l.mode!=='car'))add(`${l.mode}:${l.id}:${l.date}`,`${l.mode==='flight'?'Vol':'Bus'} ${places[l.from].name} → ${places[l.to].name} · ${l.date}`,'transport',9,l.price,{scheduleStatus:l.verifiedDates?.includes(l.date)?'dated':'unverified',baggage:l.price?.note||l.baggageNote||'Franchise et neuf places à confirmer.'});
  const vehicle=prices.vehicles?.[p.vehicle],carDays=new Set(a.days.filter(d=>d.drive>0).map(d=>d.date));
  // A rental is retained between road days, but returned before flying or taking
  // a bus. Count the full rental block, including idle days, not only driving days.
  const rentalDates=new Set(),rentalBlocks=[];let block=[];const flush=()=>{if(block.length){const first=block[0],last=block.at(-1);for(let dt=first.date;dt<=last.date;dt=E.plusDays(dt,1))rentalDates.add(dt);rentalBlocks.push({from:first.from,to:last.to,start:first.date,end:last.date});}block=[];};
  for(const d of a.days){for(const event of [...d.events].sort((a,b)=>a.start-b.start)){if(['flight','bus'].includes(event.kind))flush();else if(event.kind==='car'){const l=linkById[event.linkId];block.push({date:d.date,from:l?.from||d.id,to:l?.to||d.id});}}}flush();
  const carCount=vehicle?.count||(p.vehicle==='cars'?2:1),localKm=a.days.reduce((n,d)=>n+d.activities.filter(x=>!x.excursion).reduce((sum,x)=>sum+(places[x.id].activities[x.index]?.driveMinutes||0)*.7,0),0),rentalDays=rentalDates.size;
  if(rentalDays){add('vehicle:rental',`${p.vehicle==='cars'?'Deux grandes voitures':'Minibus neuf places'} · ${rentalDays} jours de location`,'vehicle',rentalDays,vehicle?.daily);add('vehicle:insurance','Assurance complémentaire retenue','vehicle',rentalDays*carCount,prices.extras?.insuranceDaily);add('vehicle:fuel','Carburant · trajets et provision locale','vehicle',(a.km+localKm)*(vehicle?.litresPer100Km||10)*carCount/100,vehicle?.fuelPerLitre);add('vehicle:parking','Stationnement','vehicle',rentalDays,prices.extras?.parkingDaily);add('vehicle:tolls','Péages estimés','vehicle',a.km/100*carCount,prices.extras?.tollsPer100Km);
   const oneWays=rentalBlocks.filter(b=>b.from!==b.to);if(oneWays.length)add('vehicle:oneway','Restitution dans une autre ville · éventuels frais','vehicle',oneWays.length*carCount,prices.extras?.oneWayDropoff);add('vehicle:drivers','Conducteurs additionnels','vehicle',rentalDays*carCount,prices.extras?.additionalDriverDaily);
  }
  add('transfer:international','Transferts Ezeiza aller et retour','transport',2,prices.extras?.airportTransfer);
  const flights=a.segments.filter(l=>l.mode==='flight');for(const l of flights){for(const [side,id]of [['departure',l.from],['arrival',l.to]]){const pickup=side==='arrival'?rentalBlocks.some(b=>b.from===id&&b.start===l.date):rentalBlocks.some(b=>b.to===id&&b.end===l.date);if(pickup)continue;const rate=id==='ba'?prices.extras?.domesticAirportTransfer:null;add(`transfer:${l.id}:${l.date}:${side}`,`Transfert aéroport · ${places[id].name} · ${l.date}`,'transport',1,rate);}}
  if(a.days.some(d=>d.events.some(e=>e.kind==='local')))add('transfer:local','Transports locaux des visites (hors prestations déjà incluses)','transport',1,null);
  if(a.nightBuses)add('bus:baggage','Bus : supplément éventuel pour neuf valises de 20–23 kg','transport',1,null);
  const subtotal={low:0,mid:0,high:0};for(const r of rows)for(const k of ['low','mid','high'])subtotal[k]+=r[k]??0;
  const margin=Object.fromEntries(Object.entries(subtotal).map(([k,v])=>[k,v*p.reserve/100])),total=Object.fromEntries(Object.entries(subtotal).map(([k,v])=>[k,v+margin[k]]));
  return {rows,subtotal,margin,total,perPerson:Object.fromEntries(Object.entries(total).map(([k,v])=>[k,v/9])),missing:rows.filter(r=>r.status==='missing').length,estimates:rows.filter(r=>r.status==='estimate').length,rentalDays,localKmEstimate:localKm,fx:copy(fx),checkedAt:prices.checkedAt||null,vehicle:p.vehicle,rentalBlocks,complete:rows.every(r=>r.status!=='missing')};
 }
 function assess(state,route){const a=timetable(state,route),p=state.planning||defaults();a.coverage=coverage(state,a.visited);for(const id of p.required)if(!a.visited.includes(id))a.errors.push(`Destination imposée absente : ${places[id].name}.`);for(const id of p.excluded)if(a.visited.includes(id))a.errors.push(`Destination exclue présente : ${places[id].name}.`);a.feasible=!a.errors.length;a.budget=budget(state,route,a);a.overBudget=p.budgetCap!==null&&a.budget.perPerson.high>p.budgetCap;a.toCheck=[...a.segments.filter(l=>l.mode!=='car').map((l,i)=>({id:'transport-'+i,label:`${l.mode==='flight'?'Vol':'Bus'} ${places[l.from].name} → ${places[l.to].name} : horaires, neuf places et bagages`,url:sourceUrl(l.sourceIds?.[0]),required:true})),...a.budget.rows.filter(r=>r.status==='missing').map((r,i)=>({id:'price-'+i,label:r.label,url:r.sourceUrl||sourceUrl(r.sourceIds[0]),required:true})),{id:'lodging',label:'Logements : disponibilités pour neuf et frais compris',url:'https://www.booking.com/',required:true}];if(route.stops.some(s=>s.id==='realico')&&a.budget.rentalBlocks.some(b=>b.from==='realico'))a.toCheck.push({id:'realico-rental',label:'Location à Realicó : confirmer la présence du loueur et la remise des véhicules',url:'',required:true});if(a.budget.rentalDays)a.toCheck.push({id:'vehicle',label:'Véhicules : neuf personnes, neuf valises, assurance et restitution',url:'https://www.hertz.com.ar/',required:true});return a;}
 function sourceUrl(id){return [...(mobility.sources||[]),...(prices.sources||[])].find(s=>s.id===id)?.url||'';}
 function suggestions(state){
  const p=state.planning||defaults(),results=[],rejected=[],seen=new Set();
  const profiles=p.mode==='all'?['car','bus','flight','mix']:p.mode==='mix'?['car','bus','flight','mix']:[p.mode];
  const families=p.realico==='compare'?[false,true]:[p.realico==='with'];
  for(const recipe of recipes())for(const profile of profiles)for(const family of families){const route=build(state,recipe,profile,family);if(!route)continue;const signature=JSON.stringify([route.stops,route.legIds]);if(seen.has(signature))continue;seen.add(signature);const a=assess(state,route);const r={...route,assessment:a};(a.feasible?results:rejected).push(r);}
  results.sort((a,b)=>b.assessment.coverage.score-a.assessment.coverage.score||b.assessment.coverage.fairness-a.assessment.coverage.fairness||a.assessment.transportMinutes-b.assessment.transportMinutes||a.key.localeCompare(b.key));
  return {results,rejected,priorities:priorities(state)};
 }
 function legacy(state,r){return {kind:'multimodal',key:'classic-'+r.templateId,title:DATA.templates.find(t=>t.id===r.templateId).title,family:'Circuit classique',cover:DATA.templates.find(t=>t.id===r.templateId).cover,stops:copy(r.stops),minima:DATA.templates.find(t=>t.id===r.templateId).stops.map(s=>s.min),legIds:r.stops.slice(1).map((s,i)=>links.find(l=>l.from===r.stops[i].id&&l.to===s.id&&l.mode==='car')?.id||''),excursions:[],familyVisit:false};}
 function freeze(state,route,id,revision=1){const cleaned=copy(route);delete cleaned.assessment;return {id,revision,capturedAt:new Date().toISOString(),route:cleaned,settings:copy(state.settings),planning:copy(state.planning||defaults()),assessment:assess(state,cleaned)};}
 function decision(state,id){const f=state.finalists[id];if(!f)return null;const people=state.profiles.map(p=>{const ballot=state.ballots[p.id],answer=ballot?.opinions?.[id],fresh=answer?.revision===f.revision;return {id:p.id,name:p.name,answer:fresh?answer.answer:null,reason:answer?.reason||'',stale:!!answer&&!fresh,favorite:ballot?.favorite?.id===id&&ballot.favorite.revision===f.revision};});return {people,acceptable:people.filter(p=>p.answer==='yes').length,blocked:people.filter(p=>p.answer==='no').length,preferred:people.filter(p=>p.favorite).length,answered:people.filter(p=>p.answer).length};}
 function validateRoute(r){if(!isObject(r)||r.kind!=='multimodal'||typeof r.key!=='string'||r.key.length>160||typeof r.title!=='string'||r.title.length>200||!places[r.cover]||!Array.isArray(r.stops)||r.stops.length<2||r.stops.length>35||!Array.isArray(r.legIds)||r.legIds.length!==r.stops.length-1)throw Error('Programme invalide.');for(const s of r.stops)if(!places[s.id]||!Number.isInteger(s.nights)||s.nights<0||s.nights>14)throw Error('Étape invalide.');for(let i=0;i<r.legIds.length;i++){const l=linkById[r.legIds[i]];if(!l||l.from!==r.stops[i].id||l.to!==r.stops[i+1].id)throw Error('Liaison invalide.');}if(!Array.isArray(r.excursions)||r.excursions.length>15||r.excursions.some(x=>!places[x.id]||!places[x.base]))throw Error('Excursion invalide.');return copy(r);}
 function validateSnapshot(f,id){if(!isObject(f)||!/^f[1-3]$/.test(id)||f.id!==id||!Number.isSafeInteger(f.revision)||f.revision<1||typeof f.capturedAt!=='string'||!Number.isFinite(Date.parse(f.capturedAt))||E.settingsErrors(f.settings).length)throw Error('Finaliste invalide.');validateRoute(f.route);parsePlanning(f.planning);const a=f.assessment;if(!isObject(a)||!isObject(a.coverage)||!Array.isArray(a.coverage.included)||!Array.isArray(a.coverage.omitted)||!Array.isArray(a.coverage.people)||!Array.isArray(a.errors)||!Array.isArray(a.warnings)||!Array.isArray(a.segments)||!Array.isArray(a.extraLodging)||!Array.isArray(a.days)||a.days.length>30||!Array.isArray(a.budget?.rows)||a.budget.rows.length>300||!Array.isArray(a.toCheck)||a.toCheck.length>100)throw Error('Comparaison invalide.');for(const key of ['totalNights','hotelNights','busNights','expectedNights','flightCount','nightBuses','fullDays','halfDays','longDriveDays','transportMinutes','drive','pauses','km'])if(!finite(a[key],0,1e7))throw Error('Indicateurs invalides.');for(const list of [a.coverage.included,a.coverage.omitted])if(list.some(x=>!places[x.id]||typeof x.name!=='string'))throw Error('Couverture invalide.');if(a.coverage.people.some(x=>!/^p[1-9]$/.test(x.id)||typeof x.name!=='string'||!finite(x.total,0,100)||!finite(x.covered,0,100)))throw Error('Réponses invalides.');for(const key of ['total','subtotal','margin','perPerson'])if(!isObject(a.budget[key])||!['low','mid','high'].every(k=>finite(a.budget[key][k],0,1e9)))throw Error('Totaux invalides.');for(const d of a.days)if(!/^2027-02-\d{2}$/.test(d.date)||!places[d.id]||!Array.isArray(d.events)||!Array.isArray(d.activities)||d.events.some(e=>!finite(e.start,0,1440)||!finite(e.end,e.start,1440)||typeof e.label!=='string'))throw Error('Calendrier invalide.');for(const c of a.toCheck)if(typeof c.id!=='string'||typeof c.label!=='string'||typeof c.url!=='string'||c.url&&!safeUrl(c.url))throw Error('Vérification invalide.');for(const row of a.budget.rows){if(typeof row.key!=='string'||typeof row.label!=='string'||!['low','mid','high'].every(k=>row[k]===null||finite(row[k],0,1e9)))throw Error('Budget invalide.');}return copy(f);}
 function parseExtras(raw){
  const out={planning:parsePlanning(raw.planning),finalists:{},ballots:{},checks:{},chosen:null};
  if(raw.finalists!=null&&!isObject(raw.finalists))throw Error('Finalistes invalides.');for(const [id,f]of Object.entries(raw.finalists||{})){if(!/^f[1-3]$/.test(id))throw Error('Trois finalistes maximum.');if(f)out.finalists[id]=validateSnapshot(f,id);}
  for(const [id,b]of Object.entries(raw.ballots||{})){if(!/^p[1-9]$/.test(id)||!isObject(b)||!isObject(b.opinions)||Object.keys(b.opinions).length>3)throw Error('Avis de voyage invalide.');if(b.favorite&&(!/^f[1-3]$/.test(b.favorite.id)||!Number.isSafeInteger(b.favorite.revision)||b.favorite.revision<1))throw Error('Préférence invalide.');for(const [fid,o]of Object.entries(b.opinions)){if(!/^f[1-3]$/.test(fid)||!Number.isSafeInteger(o.revision)||o.revision<1||!['yes','no'].includes(o.answer)||typeof o.reason!=='string'||o.reason.length>500)throw Error('Avis invalide.');}if(b.favorite){const o=b.opinions[b.favorite.id];if(!o||o.answer!=='yes'||o.revision!==b.favorite.revision)throw Error('Le voyage préféré doit être accepté.');}out.ballots[id]=copy(b);}
  for(const [id,c]of Object.entries(raw.checks||{})){if(!/^f[1-3]$/.test(id)||!isObject(c)||Object.keys(c).length>100)throw Error('Vérifications invalides.');for(const [key,v]of Object.entries(c))if(!/^[a-z0-9-]{1,80}$/.test(key)||!isObject(v)||!Number.isSafeInteger(v.revision)||v.revision<1||typeof v.done!=='boolean'||typeof v.date!=='string'||!Number.isFinite(Date.parse(v.date)))throw Error('Vérification invalide.');out.checks[id]=copy(c);}
  if(raw.chosen)out.chosen=validateSnapshot(raw.chosen,raw.chosen.id);return out;
 }
 return {defaults,parsePlanning,parseExtras,priorities,suggestions,assess,timetable,budget,coverage,freeze,decision,legacy,links,linkById,sourceUrl,clock,door,validateSnapshot,validateRoute,recipes};
}

/* Pure planning engine. No network calls, storage or DOM access. */
function createEngine(DATA) {
 const byId=Object.fromEntries(DATA.destinations.map(d=>[d.id,d]));
 const DAY=86400000;
 const clone=x=>JSON.parse(JSON.stringify(x));
 const dateNumber=s=>Date.parse(s+'T12:00:00Z');
 const plusDays=(s,n)=>new Date(dateNumber(s)+n*DAY).toISOString().slice(0,10);
 const nightsBetween=(a,b)=>Math.round((dateNumber(b)-dateNumber(a))/DAY);
 const validDate=s=>typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(dateNumber(s)) && new Date(dateNumber(s)).toISOString().slice(0,10)===s;
 function defaultState(){return {version:1,active:'p1',profiles:Array.from({length:9},(_,i)=>({id:'p'+(i+1),name:'Voyageur '+(i+1),themes:{},votes:{}})),settings:{arrival:'2027-02-04',departure:'2027-02-16',maxDrive:5,confirmed:false},selected:null,notes:''};}
 const hasAnswered=p=>Object.keys(p.themes).length>0 || Object.keys(p.votes).length>0;
 function placeScore(p,id){
  if(Object.hasOwn(p.votes,id)) return (p.votes[id]-1)/4;
  const tags=byId[id].tags.filter(t=>Object.hasOwn(p.themes,t));
  return tags.length ? tags.reduce((s,t)=>s+p.themes[t]/3,0)/tags.length : .5;
 }
 function votesFor(state,id){const votes=state.profiles.filter(p=>Object.hasOwn(p.votes,id)).map(p=>({name:p.name,score:p.votes[id],id:p.id}));return {votes,count:votes.length,average:votes.length?votes.reduce((s,v)=>s+v.score,0)/votes.length:null,spread:votes.length>1?Math.max(...votes.map(v=>v.score))-Math.min(...votes.map(v=>v.score)):0};}
 function affinity(state,stops){
  const stays=stops.filter(s=>!byId[s.id].transit);
  const responses=state.profiles.filter(hasAnswered).map(p=>({id:p.id,name:p.name,value:stays.reduce((sum,s)=>sum+placeScore(p,s.id)*s.nights,0)/Math.max(1,stays.reduce((s,t)=>s+t.nights,0))}));
  return {score:responses.length?responses.reduce((s,p)=>s+p.value,0)/responses.length:null,responses};
 }
 const leg=(a,b)=>a===b?{km:0,minutes:0,baseMinutes:0,source:'Même lieu'}:DATA.legs[a+'|'+b]||null;
 const breaks=minutes=>minutes>=120?Math.floor(minutes/120)*20:0;
 function settingsErrors(settings){
  const errors=[];
  if(!validDate(settings.arrival)||!validDate(settings.departure)) errors.push('Renseigner des dates valides.');
  else {
   if(settings.arrival<'2027-02-03'||settings.departure>'2027-02-17') errors.push('Les dates sur place doivent rester entre le 3 et le 17 février 2027.');
   if(nightsBetween(settings.arrival,settings.departure)<2) errors.push('Prévoir au moins deux nuits sur place.');
  }
  if(!Number.isFinite(settings.maxDrive)||settings.maxDrive<1||settings.maxDrive>8) errors.push('La limite de conduite doit être comprise entre 1 et 8 heures.');
  return errors;
 }
 function allocate(state,t,ids){
  const stops=t.stops.map((slot,i)=>({id:ids?ids[i]:slot.id,nights:slot.min}));
  let left=nightsBetween(state.settings.arrival,state.settings.departure)-stops.reduce((s,x)=>s+x.nights,0);
  const candidates=stops.map((s,i)=>i).filter(i=>t.focus.includes(stops[i].id)&&i!==stops.length-1);
  while(left>0&&candidates.length){
   const respondents=state.profiles.filter(hasAnswered);
   const rank=i=>((respondents.length?respondents.reduce((s,p)=>s+placeScore(p,stops[i].id),0)/respondents.length:.5)+.3)/(stops[i].nights+.5);
   const best=[...candidates].sort((a,b)=>rank(b)-rank(a)||a-b)[0];
   stops[best].nights++;left--;
  }
  return {templateId:t.id,stops};
 }
 function schedule(state,route){
  const days=[];let cursor=state.settings.arrival;
  for(let i=0;i<route.stops.length;i++){
   const stop=route.stops[i],d=byId[stop.id],incoming=i?leg(route.stops[i-1].id,stop.id):null;
   const used=new Set();
   for(let n=0;n<stop.nights;n++){
    const transfer=n===0?incoming:null,drive=transfer?.minutes||0,pause=breaks(drive);
    const arrival=i===0&&n===0;
    const options=d.activities.map((a,index)=>({...a,index})).filter(a=>!used.has(a.index) && (a.driveMinutes||0)+drive<=state.settings.maxDrive*60 && a.hours*60+drive+pause<=420);
    let activity=null;
    if(!arrival&&drive+pause<240&&options.length){activity=n===0&&drive>0?[...options].sort((a,b)=>a.hours-b.hours)[0]:options[0];used.add(activity.index);}
    const local=activity?.driveMinutes||0;
    days.push({date:cursor,stopIndex:i,id:d.id,night:d.name,transfer,from:i?route.stops[i-1].id:null,drive:drive+local,transferDrive:drive,localDrive:local,pauses:pause+(local?breaks(local):0),activity,title:arrival?'Arrivée & installation':drive+pause>=240?'Route & installation':activity?activity.name:'Du temps pour profiter',tip:arrival?'Récupération du vol, installation et balade légère selon l’heure d’arrivée.':activity?activity.tip:drive+pause>=240?'Garder la fin de journée libre après le trajet.':'Journée libre, activités à choisir selon la météo et les envies.'});
    cursor=plusDays(cursor,1);
   }
  }
  return days;
 }
 function evaluate(state,route){
  const errors=settingsErrors(state.settings),t=DATA.templates.find(t=>t.id===route.templateId);
  if(!t)return {feasible:false,errors:['Circuit inconnu.'],warnings:[],days:[],stops:[],km:0,drive:0};
  if(route.stops.length!==t.stops.length)errors.push('Le nombre d’étapes ne correspond pas au circuit.');
  route.stops.forEach((s,i)=>{
   const slot=t.stops[i];
   if(!byId[s.id]||!slot||![slot.id,...slot.alternatives].includes(s.id))errors.push('Une étape ne fait pas partie de ce circuit.');
   if(!Number.isInteger(s.nights)||s.nights<1||s.nights>14)errors.push('Chaque étape doit avoir entre 1 et 14 nuits.');
   else if(slot&&s.nights<slot.min)errors.push(byId[s.id].name+' : prévoir au moins '+slot.min+' nuit'+(slot.min>1?'s':'')+'.');
  });
  if(errors.some(e=>e.includes('étape ne')||e.includes('14 nuits')||e.includes('nombre d’étapes')))return {feasible:false,errors,warnings:[],days:[],stops:[],km:0,drive:0};
  const expected=nightsBetween(state.settings.arrival,state.settings.departure),total=route.stops.reduce((sum,s)=>sum+s.nights,0);
  if(total!==expected)errors.push(total>expected?`${total-expected} nuit(s) en trop : retirer des nuits ou changer les dates.`:`${expected-total} nuit(s) à affecter : ajouter des nuits ou rééquilibrer.`);
  let km=0,drive=0,transfers=0;const segments=[];
  for(let i=1;i<route.stops.length;i++){
   const a=route.stops[i-1].id,b=route.stops[i].id,l=leg(a,b);
   if(!l){errors.push('Trajet non documenté : '+byId[a].name+' → '+byId[b].name+'.');continue;}
   km+=l.km;drive+=l.minutes;if(l.minutes>0)transfers++;
   segments.push({...l,from:a,to:b});
   if(l.minutes>state.settings.maxDrive*60)errors.push(byId[a].name+' → '+byId[b].name+' : '+formatTime(l.minutes)+' de conduite, au-delà de la limite.');
  }
  const days=validDate(state.settings.arrival)?schedule(state,route):[];
  const lastArrival=days.find(d=>d.stopIndex===route.stops.length-1)?.date;
  if(lastArrival&&lastArrival>plusDays(state.settings.departure,-1))errors.push('Le retour à Buenos Aires doit avoir lieu au moins la veille du vol.');
  const warnings=[];
  if(transfers>=7)warnings.push(`${transfers} journées avec transfert : ce circuit laisse moins de temps aux visites.`);
  if(route.stops.some(s=>s.id==='ibera'))warnings.push('Iberá : accès sur piste via Mercedes, à confirmer selon pluie et conditions de location.');
  if(!state.settings.confirmed)warnings.push('Dates sur place provisoires, à ajuster aux vols réservés.');
  return {feasible:errors.length===0,errors:[...new Set(errors)],warnings,days,segments,km,drive,localDrive:days.reduce((s,d)=>s+d.localDrive,0),pauses:days.reduce((s,d)=>s+d.pauses,0),transfers,totalNights:total,expectedNights:expected,lastArrival,affinity:affinity(state,route.stops)};
 }
 function variants(t,index=0,ids=[]){
  if(index===t.stops.length)return [ids];
  const slot=t.stops[index];return [slot.id,...slot.alternatives].flatMap(id=>variants(t,index+1,[...ids,id]));
 }
 function suggestions(state){
  if(settingsErrors(state.settings).length)return {valid:[],all:[],catalog:[],rejected:[]};
  const valid=[],rejected=[],incompatible=[];
  for(const t of DATA.templates){
   const candidates=variants(t).map(ids=>{const route=allocate(state,t,ids);return {...route,assessment:evaluate(state,route)};});
   const good=candidates.filter(c=>c.assessment.feasible).sort(compare);
   if(good.length)valid.push(good[0]);else {const representative=candidates[0];incompatible.push(representative);rejected.push({templateId:t.id,reasons:[...new Set(representative.assessment.errors)]});}
  }
  valid.sort(compare);return {valid:valid.slice(0,3),all:valid,catalog:[...valid,...incompatible],rejected};
 }
 function compare(a,b){const sa=a.assessment.affinity?.score??0,sb=b.assessment.affinity?.score??0;return sb-sa || (a.assessment.drive+a.assessment.localDrive)-(b.assessment.drive+b.assessment.localDrive) || a.templateId.localeCompare(b.templateId);}
 function formatTime(minutes){const min=Math.round(minutes),h=Math.floor(min/60),m=min%60;return h?`${h} h${m?' '+String(m).padStart(2,'0'):''}`:`${m} min`;}
 function parseBackup(input){
  if(!input||input.format!=='argentine-a9'||input.version!==1||!input.state)throw new Error('Ce fichier n’est pas une sauvegarde Argentine à 9 compatible.');
  const raw=input.state,state=defaultState();
  if(!Array.isArray(raw.profiles)||raw.profiles.length!==9)throw new Error('La sauvegarde doit contenir les neuf profils.');
  state.profiles=raw.profiles.map((p,i)=>{
   if(!p||typeof p.name!=='string'||!p.name.trim()||p.name.length>40)throw new Error('Un prénom est invalide.');
   const out={id:'p'+(i+1),name:p.name.trim(),themes:{},votes:{}};
   if(!p.themes||typeof p.themes!=='object'||Array.isArray(p.themes)||!p.votes||typeof p.votes!=='object'||Array.isArray(p.votes))throw new Error('Préférences invalides.');
   for(const [k,v] of Object.entries(p.themes)){if(!DATA.themes.some(t=>t.id===k)||!Number.isInteger(v)||v<0||v>3)throw new Error('Une préférence est invalide.');out.themes[k]=v;}
   for(const [k,v] of Object.entries(p.votes)){if(!byId[k]||byId[k].hidden||!Number.isInteger(v)||v<1||v>5)throw new Error('Un vote est invalide.');out.votes[k]=v;}
   return out;
  });
  if(!raw.settings||settingsErrors(raw.settings).length)throw new Error('Les paramètres du voyage sont invalides.');
  state.settings={arrival:raw.settings.arrival,departure:raw.settings.departure,maxDrive:raw.settings.maxDrive,confirmed:raw.settings.confirmed===true};
  state.active=state.profiles.some(p=>p.id===raw.active)?raw.active:'p1';
  if(raw.notes!==undefined&&(typeof raw.notes!=='string'||raw.notes.length>10000))throw new Error('Les notes sont invalides ou trop longues.');
  state.notes=raw.notes||'';
  if(raw.selected){
   const t=DATA.templates.find(t=>t.id===raw.selected.templateId);
   if(!t||!Array.isArray(raw.selected.stops)||raw.selected.stops.length!==t.stops.length)throw new Error('Circuit sauvegardé invalide.');
   state.selected={templateId:t.id,stops:raw.selected.stops.map((s,i)=>{
    if(!s||![t.stops[i].id,...t.stops[i].alternatives].includes(s.id)||!Number.isInteger(s.nights)||s.nights<1||s.nights>14)throw new Error('Une étape sauvegardée est invalide.');
    return {id:s.id,nights:s.nights};
   })};
  }
  return state;
 }
 const api={byId,clone,defaultState,hasAnswered,placeScore,votesFor,affinity,leg,breaks,settingsErrors,allocate,schedule,evaluate,suggestions,formatTime,parseBackup,plusDays,nightsBetween};
 const planner=createPlanner(DATA,api);
 api.planner=planner;
 api.defaultState=()=>({...defaultState(),version:2,settings:{arrival:'2027-02-03',departure:'2027-02-17',maxDrive:6.5,confirmed:true},...planner.parseExtras({})});
 api.parseBackup=input=>{
  if(!input||![1,2].includes(input.version)||input.format!=='argentine-a9'||!input.state)throw Error('Sauvegarde incompatible. Utiliser une sauvegarde Argentine à 9 version 1 ou 2.');
  const base=parseBackup({...input,version:1});
  return {...base,version:2,...planner.parseExtras(input.version===2?input.state:{})};
 };
 return api;
}

const TripEngine=createEngine(DATA);
