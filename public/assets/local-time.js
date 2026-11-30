// The weekly launch window on the homepage. Launches open every Monday at 12:00 AM and voting closes on Sunday at 11:59 PM on the
// launch clock (the zone in <meta name="openorbia-launch-zone">, the time in <meta name="openorbia-launch-time">, both from
// lib/voting-window.js, so this file never names a zone itself).
// - #next-launch, for everyone: "Next launches in 2d 4h, Monday at 12:00 AM Central", counted down each minute.
// - #next-card: the countdown as big ticking digits (h : m : s), with this week's launch count from /api/launches.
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
    // #next-card: the same countdown as big digits, every second (days only when there are any), and this week's launch count
    const card=document.getElementById('next-card');
    if(card&&opens){
      const u=k=>card.querySelector('[data-u="'+k+'"]'),dWrap=card.querySelector('.next-d'),two=n=>String(n).padStart(2,'0');
      const step=()=>{const ms=opens-Date.now();if(ms<=0){card.hidden=true;return false;}const s=Math.floor(ms/1e3),d=Math.floor(s/86400);
        dWrap.hidden=!d;u('d').textContent=String(d);u('h').textContent=two(Math.floor(s%86400/3600));u('m').textContent=two(Math.floor(s%3600/60));u('s').textContent=two(s%60);return true;};
      if(step()){card.hidden=false;const t=setInterval(()=>{if(!step())clearInterval(t);},1e3);}
      const count=document.getElementById('next-count');
      if(count&&typeof fetch==='function')fetch('/api/launches').then(r=>r.ok?r.json():null).then(j=>{if(j&&j.total>0&&j.week){count.textContent='';const b=document.createElement('b');b.textContent=String(j.total);count.append(b,' free tools in Launch Week '+j.week);}}).catch(()=>{});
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
