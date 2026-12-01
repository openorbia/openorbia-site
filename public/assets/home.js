// Homepage script: footer year, copy-the-email button and the waitlist form. A file of its own so the Content Security Policy can
// forbid inline scripts.
document.getElementById('yr').textContent=new Date().getFullYear();
// Depth: the hero planet (#o3) and the category cards lean, and the hero stars (--px, --py) shift by depth, toward a mouse pointer. Touch screens and reduced motion keep them still.
if(window.matchMedia&&matchMedia('(pointer:fine) and (prefers-reduced-motion:no-preference)').matches){
  const o3=document.getElementById('o3'),hero=o3&&o3.closest('.hero');
  if(hero){hero.addEventListener('pointermove',e=>{const r=hero.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;o3.style.setProperty('--ry',(x*28).toFixed(1)+'deg');o3.style.setProperty('--rx',(-y*20).toFixed(1)+'deg');hero.style.setProperty('--px',x.toFixed(3));hero.style.setProperty('--py',y.toFixed(3));});
    hero.addEventListener('pointerleave',()=>{o3.style.removeProperty('--rx');o3.style.removeProperty('--ry');hero.style.removeProperty('--px');hero.style.removeProperty('--py');});}
  document.querySelectorAll('.cat').forEach(c=>{c.addEventListener('pointermove',e=>{const r=c.getBoundingClientRect();c.style.setProperty('--tx',(((e.clientX-r.left)/r.width-.5)*6).toFixed(1)+'deg');c.style.setProperty('--ty',((.5-(e.clientY-r.top)/r.height)*6).toFixed(1)+'deg');});
    c.addEventListener('pointerleave',()=>{c.style.removeProperty('--tx');c.style.removeProperty('--ty');});});
}
// The copy-the-email button is a shared [data-copy] button, handled (and announced) by launch.js
// The Turnstile token (empty if the check has not run): only a visitor who passes it gets the welcome email
const check=()=>{const t=document.querySelector('#wl [name="cf-turnstile-response"]');return t?t.value:'';};
// The widget starts when the visitor first uses the form (public/assets/turnstile.js) and runs in the background, so a quick visitor can
// press Join before the token exists. Wait for it (up to about 15 seconds, polled every 200 ms) instead of sending an empty token, which
// would save the signup but skip the welcome email.
const waitForCheck=()=>new Promise(done=>{let tries=0;const poll=()=>{const v=check();if(v||++tries>=75)return done(v);setTimeout(poll,200);};poll();});
const resetCheck=()=>{try{if(window.turnstile)window.turnstile.reset();}catch(e){/* no widget */}};
const form=document.getElementById('wl'),msg=document.getElementById('wl-msg'),btn=document.getElementById('wl-btn'),toolRow=document.getElementById('toolRow');
// The signup is for readers (a hidden role field); makers launch from the For makers box. The tool field is gone, so every use of it is optional.
const syncTool=()=>{if(toolRow)toolRow.hidden=form.role.value!=='maker';};
syncTool();form.addEventListener('change',syncTool);
form.addEventListener('submit',async e=>{
  e.preventDefault();msg.className='msg';
  const email=form.email.value.trim(),tool=form.tool?form.tool.value.trim():'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){msg.className='msg err';msg.textContent='Enter a valid email address.';form.email.focus();return;}
  if(tool && !/^https?:\/\/\S+\.\S+/.test(tool)){msg.className='msg err';msg.textContent="Your tool's website should start with https://";form.tool&&form.tool.focus();return;}
  btn.disabled=true;
  let token=check();
  if(!token){if(window.openorbiaCheck)window.openorbiaCheck();btn.textContent='Checking...';token=await waitForCheck();}
  btn.textContent='Subscribing...';
  try{
    const r=await fetch('/api/waitlist',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,role:form.role.value,tool:form.role.value==='maker'?tool:'',company:form.company.value,turnstile:token})});
    const d=await r.json().catch(()=>({}));
    if(r.ok){form.reset();syncTool();msg.className='msg ok';msg.textContent=(d.message||"You're subscribed. We'll email you each week's new launches.")+(token?'':" Our spam check didn't run in this browser, so no welcome email this time.");}
    else{msg.className='msg err';msg.textContent=d.error||'Something went wrong. Please try again, or email launch@openorbia.com.';}
  }catch(err){msg.className='msg err';msg.textContent='Could not reach the server. Check your connection and try again.';}
  resetCheck();btn.disabled=false;btn.textContent="Get Monday's launches";
});
// The launch sale orbiting the hero planet: gone once the sale ends (data-sale-ends, the same moment as lib/promo.js SALE_ENDS)
{const sale=document.getElementById('o3-sale'),ends=sale&&sale.dataset&&Number(sale.dataset.saleEnds);if(ends&&!(Date.now()<ends))sale.remove();}
// The makers headline types the names in data-names one after another ("Put your free AI tool in front of ChatGPT."), deleting each
// before the next, only while it is on screen. The page itself carries the plain words once ("search engines and AI assistants"), with no
// aria-label, so text extractors never read them twice (an outside audit on 2026-12-01 saw "search and AI assistants" doubled). Only
// once the typing starts does the heading get an aria-label with the plain sentence, so screen readers never hear half a name.
// The headline keeps its first height, so the page never jumps. Reduced motion keeps the plain words.
(()=>{const el=document.getElementById('mk-type');
  if(!el||!window.matchMedia||!matchMedia('(prefers-reduced-motion:no-preference)').matches)return;
  const names=(el.dataset.names||'').split(',').filter(Boolean);if(!names.length)return;
  const h2=el.closest('h2');let on=false,timer=0,text=el.textContent,i=-1,phase='del';
  const tick=()=>{timer=0;if(!on)return;let wait=60;
    if(phase==='del'){text=text.slice(0,-1);wait=32;if(!text){i=(i+1)%names.length;phase='type';wait=260;}}
    else{const w=names[i];text=w.slice(0,text.length+1);wait=85;if(text===w){phase='del';wait=1700;}}
    el.textContent=text;timer=setTimeout(tick,wait);};
  const start=()=>{if(h2&&!h2.hasAttribute('aria-label'))h2.setAttribute('aria-label',h2.textContent.replace(/s+/g,' ').trim().replace(/.$/,''));if(h2&&!h2.style.minHeight)h2.style.minHeight=h2.offsetHeight+'px';if(!timer)timer=setTimeout(tick,900);};
  if(typeof IntersectionObserver==='function')new IntersectionObserver(es=>{for(const e of es){on=e.isIntersecting;if(on)start();else if(timer){clearTimeout(timer);timer=0;}}}).observe(el);
  else{on=true;start();}
})();
