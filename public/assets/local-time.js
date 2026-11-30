// The weekly launch window on the homepage. Launches open every Monday at 12:00 AM and voting closes on Sunday at 11:59 PM on the
// launch clock (the zone in <meta name="openorbia-launch-zone">, the time in <meta name="openorbia-launch-time">, both from
// lib/voting-window.js, so this file never names a zone itself).
// - #next-launch, for everyone: "Next launches in 2d 4h, Monday at 12:00 AM Central", counted down each minute.
// - #nl-card: the hero's Next launch card, the same countdown as big h : m : s digits every second (days only when there are any),
//   and a footer link to /launches/ with this week's logos and count from /api/launches ("7 tools launching this week").
// - #orbit-clock: the countdown as a small floating orbit at the bottom right, ticking every second, only while #nl-card is off screen.
// - #week-local, only for visitors outside the launch zone: the next opening and closing in the visitor's own time zone. It stays
//   hidden when the visitor is already on the launch clock, or when the browser can't tell its zone.
// A file of its own: the Content Security Policy forbids inline scripts.
const el=document.getElementById('week-local');
const nextEl=document.getElementById('next-launch');
const zone=(document.querySelector('meta[name="openorbia-launch-zone"]')||{}).content;
const launchTime=(document.querySelector('meta[name="openorbia-launch-time"]')||{}).content;
try{
  if(zone){
    const clock=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',hour:'numeric',minute:'2-digit',hourCycle:'h23'});
    const at=ms=>{const p=Object.fromEntries(clock.formatToParts(ms).map(x=>[x.type,x.value]));return p.weekday+' '+Number(p.hour)+':'+p.minute;};
    // the next moment (after now) that is `day` h:m on the launch clock: whole hours first, then the minute, to keep it quick
    const nextHour=(day,h,m)=>{const start=Math.ceil(Date.now()/36e5)*36e5-36e5;for(let t=start;t<start+8*864e5;t+=36e5){const p=at(t).split(' ');if(p[0]===day&&Number(p[1].split(':')[0])===h&&t+m*6e4>Date.now())return t+m*6e4;}return null;};
    const opens=nextHour('Mon',0,0);
    // "2d 4h", "4h 12m", "35m", "less than a minute"
    const left=ms=>{const m=Math.floor(ms/6e4),d=Math.floor(m/1440),h=Math.floor(m%1440/60),mm=m%60;return d?d+'d '+h+'h':h?h+'h '+mm+'m':mm?mm+'m':'less than a minute';};
    if(nextEl&&opens&&launchTime){
      const tick=()=>{const ms=opens-Date.now();if(ms<=0){nextEl.textContent='New launches are live now.';return false;}nextEl.textContent='Next launches in '+left(ms)+', Monday at '+launchTime+'.';return true;};
      if(tick()){nextEl.hidden=false;const timer=setInterval(()=>{if(!tick())clearInterval(timer);},6e4);}
    }
    const two=n=>String(n).padStart(2,'0');
    // #nl-card: big digits every second, a screen-reader line every minute (the same words as #next-launch), and this week's launches
    const card=document.getElementById('nl-card');
    let cardOn=false;
    if(card&&opens&&launchTime){
      const u=k=>card.querySelector('[data-u="'+k+'"]'),dWrap=card.querySelector('.nl-d'),sr=document.getElementById('nl-text');
      let lastMin=-1;
      const step=()=>{const ms=opens-Date.now();if(ms<=0){card.hidden=true;cardOn=false;return false;}const s=Math.floor(ms/1e3),d=Math.floor(s/86400);
        dWrap.hidden=!d;u('d').textContent=String(d);u('h').textContent=two(Math.floor(s%86400/3600));u('m').textContent=two(Math.floor(s%3600/60));u('s').textContent=two(s%60);
        const m=Math.floor(ms/6e4);if(sr&&m!==lastMin){lastMin=m;sr.textContent='Next launches in '+left(ms)+', Monday at '+launchTime+'.';}return true;};
      if(step()){card.hidden=false;cardOn=true;const t=setInterval(()=>{if(!step())clearInterval(t);},1e3);}
      // this week's count and first logos, from the live data (never a typed number); without it the link just says "See this week's launches"
      const count=document.getElementById('nl-count'),logos=document.getElementById('nl-logos');
      if(cardOn&&count&&typeof fetch==='function')fetch('/api/launches?limit=4').then(r=>r.ok?r.json():null).then(j=>{
        if(!j||!j.week||!(j.total>0))return;
        const b=document.createElement('b');b.textContent=String(j.total);
        count.textContent='';count.append(b,(j.total===1?' tool':' tools')+(j.open?' launching this week':' in Launch Week '+j.week));
        if(logos)for(const l of (j.launches||[]).slice(0,4)){
          let i;
          if(l.logo_url&&/^\/(?!\/)/.test(l.logo_url)){i=document.createElement('img');i.src=l.logo_url;i.alt='';i.width=22;i.height=22;i.loading='lazy';}
          else{i=document.createElement('span');i.textContent=String(l.name||'?').charAt(0).toUpperCase();}
          logos.append(i);
        }
      }).catch(()=>{});
    }
    // #orbit-clock: the countdown in a small orbiting circle at the bottom right, every second ("2d 03:12:45"), only while the hero's
    // card is off screen. A visitor can hide it for the rest of the visit (session storage; blocked storage just means it shows again
    // next page load).
    const orbit=document.getElementById('orbit-clock'),clockTime=document.getElementById('oc-time');
    if(orbit&&clockTime&&opens){
      let hidden=false,cardInView=cardOn,live=false;try{hidden=sessionStorage.getItem('openorbia-clock-hidden')==='1';}catch(e){}
      const show=()=>{orbit.hidden=hidden||!live||cardInView;};
      const step=()=>{const ms=opens-Date.now();if(ms<=0){live=false;show();return false;}const s=Math.floor(ms/1e3),d=Math.floor(s/86400),hms=two(Math.floor(s%86400/3600))+':'+two(Math.floor(s%3600/60))+':'+two(s%60);
        clockTime.textContent=d?d+'d '+hms:hms;return true;};
      if(!hidden&&step()){live=true;show();const t=setInterval(()=>{if(!step())clearInterval(t);},1e3);
        if(cardOn&&typeof IntersectionObserver==='function')new IntersectionObserver(es=>{for(const e of es)cardInView=e.isIntersecting;show();}).observe(card);
        else{cardInView=false;show();}
        const x=document.getElementById('oc-x');if(x)x.addEventListener('click',()=>{hidden=true;show();clearInterval(t);try{sessionStorage.setItem('openorbia-clock-hidden','1');}catch(e){}});}
    }
    const mine=Intl.DateTimeFormat().resolvedOptions().timeZone;
    if(el&&mine&&mine!==zone){
      const closes=nextHour('Sun',23,59);
      const mineFmt=new Intl.DateTimeFormat(undefined,{weekday:'long',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
      if(opens&&closes){
        el.textContent='In your time zone: the next launches open '+mineFmt.format(opens)+', and voting closes '+mineFmt.format(closes)+'.';
        el.hidden=false;
      }
    }
  }
}catch(e){/* no Intl time zone support: the launch-clock times above still apply */}
