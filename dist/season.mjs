// New Year dressing: snow over the hero, a cap on the logo ampersand and the browser-tab icon, and a greeting.
// It switches itself off at SEASON_END (midnight, India time). To remove it for good, delete this file, its imports
// in app.mjs and policy.mjs, the "New Year dressing" block in style.css and assets/favicon-festive.svg.
export const SEASON_END=Date.parse('2027-01-15T00:00:00+05:30');
export const inSeason=(now=Date.now())=>now<SEASON_END;

export function dressFavicon(doc=document){
 const link=doc.querySelector('link[rel="icon"]');
 if(link)link.setAttribute('href',link.getAttribute('href').replace(/favicon\.svg$/,'favicon-festive.svg'));
}

/** Flakes in three depths: many small slow ones, a few large soft ones. Sizes in CSS pixels, speed in pixels per second. */
export function makeFlakes(width,height,random=Math.random){
 const count=Math.round(Math.min(150,Math.max(48,width*height/7000)));
 return Array.from({length:count},(_,i)=>{
  const depth=i%9===0?2:i%3===0?1:0;
  return {x:random()*width,y:random()*height,r:[1.1,2,3.6][depth]*(.8+random()*.5),speed:[20,34,54][depth]*(.85+random()*.3),sway:6+random()*14,phase:random()*6.28,alpha:[.5,.75,.42][depth]};
 });
}
export function stepFlake(f,seconds,width,height){
 f.y+=f.speed*seconds;f.phase+=seconds*.7;f.x+=Math.cos(f.phase)*f.sway*seconds+5*seconds;
 if(f.y>height+6){f.y=-6;f.x=(f.x+width*.37)%width;}
 if(f.x>width+6)f.x=-6;
 return f;
}

export function initSeason({document:doc=document,window:win=window,now=Date.now()}={}){
 if(!inSeason(now))return false;
 dressFavicon(doc);
 const hero=doc.querySelector('.hero');if(!hero)return true;
 doc.documentElement.classList.add('is-festive');
 const canvas=doc.createElement('canvas');canvas.className='season-snow';canvas.setAttribute('aria-hidden','true');
 hero.querySelector('.hero-shade').after(canvas);
 const greeting=doc.createElement('p');greeting.className='season-greeting';
 greeting.innerHTML='<span>Happy New Year from Drip &amp; Dusk</span><button type="button" class="season-toggle"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5"/></svg></button>';
 hero.querySelector('.hero-content').prepend(greeting);
 const button=greeting.querySelector('button'),ctx=canvas.getContext('2d'),reduced=win.matchMedia('(prefers-reduced-motion: reduce)');
 let width=0,height=0,flakes=[],frame=0,last=0,visible=true,choice=null;
 const wanted=()=>choice??!reduced.matches;
 function draw(){
  ctx.clearRect(0,0,width,height);ctx.fillStyle='#fffaf0';
  for(const f of flakes){ctx.globalAlpha=f.alpha;ctx.beginPath();ctx.arc(f.x,f.y,f.r,0,6.2832);ctx.fill();}
 }
 function tick(time){
  frame=0;const seconds=Math.min(.05,(time-(last||time))/1000);last=time;
  for(const f of flakes)stepFlake(f,seconds,width,height);
  draw();run();
 }
 function run(){if(!frame&&wanted()&&visible&&width)frame=win.requestAnimationFrame(tick);}
 function sync(){
  const on=wanted();
  button.setAttribute('aria-label',on?'Pause the snow':'Let it snow');button.title=on?'Pause the snow':'Let it snow';
  button.classList.toggle('is-paused',!on);
  if(!on||!visible){win.cancelAnimationFrame(frame);frame=0;}
  last=0;run();
 }
 function resize(){
  const w=hero.clientWidth,h=hero.clientHeight;if(!w||!h||w===width&&h===height)return;
  // Phone address bars change the height while scrolling; keep the same flakes unless the width changed.
  if(w!==width||!flakes.length)flakes=makeFlakes(w,h);
  width=w;height=h;const ratio=Math.min(win.devicePixelRatio||1,1.5);
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);draw();run();
 }
 button.addEventListener('click',()=>{choice=!wanted();sync();});
 reduced.addEventListener('change',()=>{choice=null;sync();});
 if(win.ResizeObserver)new win.ResizeObserver(resize).observe(hero);else win.addEventListener('resize',resize);
 if(win.IntersectionObserver)new win.IntersectionObserver(entries=>{visible=entries[entries.length-1].isIntersecting;sync();}).observe(hero);
 resize();sync();return true;
}
