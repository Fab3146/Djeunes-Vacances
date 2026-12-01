/* Presentation only: reads both current assessments and previously frozen finalists. */
const JourneyPresentation = (() => {
  function scope(event) {
    if (event.kind === 'international') return 'international';
    if (event.kind === 'flight' || event.kind === 'bus' || event.kind === 'car' && event.linkId) return 'transfer';
    if (event.kind === 'car' || event.kind === 'local') return 'local';
    return event.kind === 'rest' ? 'rest' : 'activity';
  }
  function describe(assessment) {
    const stays = [], days = assessment.days.map((day, index, all) => {
      const previous = all[index - 1], events = [...day.events].sort((a,b) => a.start-b.start);
      const transfers = events.filter(e => scope(e) === 'transfer'), local = events.filter(e => scope(e) === 'local');
      const sameBase = day.night?.kind === 'hotel' && previous?.night?.kind === 'hotel' && day.night.id === previous.night.id;
      let stay = null;
      if (day.night?.kind === 'hotel') {
        stay = sameBase ? stays.at(-1) : null;
        if (!stay) {stay = {id:day.night.id, start:day.date, end:day.date, nights:0, number:stays.length+1};stays.push(stay);}
        stay.nights++;stay.end=day.date;
      }
      return {day,events,transfers,local,sameBase,stay,nightNumber:stay?.nights||0,
        localMinutes:Math.max(0,(day.travelMinutes||0)-transfers.reduce((n,e)=>n+e.end-e.start,0)),
        international:events.some(e=>scope(e)==='international')};
    });
    const transferMinutes=(assessment.segments||[]).reduce((n,s)=>n+s.doorMinutes,0);
    return {days,stays,transferMinutes,localMinutes:Math.max(0,assessment.transportMinutes-transferMinutes),
      transferDays:days.filter(d=>d.transfers.length).length,
      settledDays:days.filter(d=>d.sameBase&&!d.transfers.length&&!d.international).length,
      localDays:days.filter(d=>d.local.length).length};
  }
  function routePlaces(route,assessment,byId) {
    const bases=[];
    for (const stop of route.stops) if (stop.nights>0) bases.push({...stop,number:bases.length+1});
    const ids=[...new Set([...route.stops.map(s=>s.id),...(assessment.visited||[])])].filter(id=>byId[id]);
    return {ids,bases};
  }
  function photoDeck(route,assessment,photos,byId) {
    const scheduled=new Set([...route.stops.filter(s=>s.nights>0).map(s=>s.id),...(assessment.visited||[])]);
    const ids=[...new Set([route.cover,...scheduled])].filter(id=>scheduled.has(id)&&photos[id]&&!byId[id]?.hidden);
    const deck=[];
    for(let i=0;i<4;i++) for(const id of ids){const photo=photos[id].images?.[i];if(photo?.data&&!deck.some(x=>x.photo.data===photo.data))deck.push({id,photo});}
    return deck;
  }
  function createGalleries({photos,byId,esc,credit,ui}) {
    const decks=new Map();let observer=null;
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    ui.tripPhotos ||= {};ui.tripPhotosPaused ||= {};
    function current(key){const deck=decks.get(key)||[];return {deck,index:Math.min(ui.tripPhotos[key]||0,Math.max(0,deck.length-1))};}
    function content(key){const {deck,index}=current(key),item=deck[index];if(!item)return '';
      const paused=ui.tripPhotosPaused[key]??motion.matches;
      return `<button class="trip-photo-open" data-action="detail" data-id="${item.id}" aria-label="Découvrir ${esc(byId[item.id].name)}"><img src="${item.photo.data}" alt="${esc(item.photo.title||byId[item.id].name)}" loading="lazy" decoding="async"></button><div class="trip-photo-shade"></div><div class="trip-photo-caption"><span>AU FIL DU VOYAGE</span><strong>${esc(byId[item.id].name)}</strong><small>${index+1} / ${deck.length} photos</small></div><div class="trip-photo-controls"><button data-action="trip-photo-prev" aria-label="Photo précédente du circuit">‹</button><button data-action="trip-photo-pause" aria-label="${paused?'Lancer':'Mettre en pause'} le diaporama" aria-pressed="${paused}">${paused?'▶':'Ⅱ'}</button><button data-action="trip-photo-next" aria-label="Photo suivante du circuit">›</button></div><details class="trip-photo-credit"><summary>Crédit photo</summary>${credit(item.photo)}</details>`;
    }
    function render(route,assessment,key){decks.set(key,photoDeck(route,assessment,photos,byId));return `<section class="trip-slideshow" data-trip-gallery="${esc(key)}" role="region" aria-label="Photos du circuit ${esc(route.title)}">${content(key)}</section>`;}
    function move(el,delta,manual=false){const key=el.dataset.tripGallery,{deck,index}=current(key);if(!deck.length)return;
      if(manual)ui.tripPhotosPaused[key]=true;
      ui.tripPhotos[key]=(index+delta+deck.length)%deck.length;
      const focus=document.activeElement?.dataset.action;el.innerHTML=content(key);
      if(manual&&focus)el.querySelector(`[data-action="${focus}"]`)?.focus({preventScroll:true});
    }
    function mount(){observer?.disconnect();if(typeof IntersectionObserver==='undefined')return;
      observer=new IntersectionObserver(entries=>entries.forEach(e=>{e.target.dataset.inView=e.isIntersecting?'true':'false';}),{threshold:.3});
      document.querySelectorAll('[data-trip-gallery]').forEach(el=>observer.observe(el));
    }
    document.addEventListener('keydown',e=>{const el=e.target.closest('[data-trip-gallery]');if(!el||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();move(el,e.key==='ArrowRight'?1:-1,true);});
    // One timer for the page; hidden cards, dialogs, hovering and keyboard use pause rotation.
    setInterval(()=>{if(document.hidden||document.querySelector('dialog[open]'))return;document.querySelectorAll('[data-trip-gallery][data-in-view="true"]').forEach(el=>{
      const key=el.dataset.tripGallery;if((ui.tripPhotosPaused[key]??motion.matches)||el.matches(':hover')||el.contains(document.activeElement)||el.querySelector('details[open]'))return;move(el,1);
    });},6000);
    function click(button){if(!button.dataset.action?.startsWith('trip-photo-'))return false;
      const el=button.closest('[data-trip-gallery]');if(!el)return false;
      if(button.dataset.action==='trip-photo-pause'){const key=el.dataset.tripGallery;ui.tripPhotosPaused[key]=!(ui.tripPhotosPaused[key]??motion.matches);el.innerHTML=content(key);el.querySelector('[data-action="trip-photo-pause"]').focus({preventScroll:true});}
      else move(el,button.dataset.action==='trip-photo-next'?1:-1,true);
      return true;
    }
    return {render,mount,click};
  }
  return {scope,describe,routePlaces,photoDeck,createGalleries};
})();
if(typeof module!=='undefined')module.exports=JourneyPresentation;
