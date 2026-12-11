// Pastas de vidro por área: o mesmo componente do Órion 2027 ("Glass Folder Cards"), copiado sem mudanças de comportamento.
// No Kairos as cores da arte vêm da paleta do Kairos (ver ARTE em agentes.js).
const zxGF=(()=>{
 const hex=h=>{h=String(h).trim().replace(/^#/,'');if(h.length===3)h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2];const n=/^[0-9a-f]{6}$/i.test(h)?parseInt(h,16):0x808080;return[(n>>16)&255,(n>>8)&255,n&255]};
 const rng=seed=>{let a=seed>>>0;return()=>{a=(a+0x6d2b79f5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}};
 const fbmDe=seed=>{const r=rng(seed),perm=new Uint8Array(512),grad=new Float32Array(512),p=[];for(let i=0;i<256;i++)p.push(i);for(let i=255;i>0;i--){const k=Math.floor(r()*(i+1));const t=p[i];p[i]=p[k];p[k]=t}for(let i=0;i<512;i++)perm[i]=p[i&255];for(let i=0;i<256;i++){const a=r()*Math.PI*2;grad[i*2]=Math.cos(a);grad[i*2+1]=Math.sin(a)}
  const noise=(x,y)=>{const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,X=xi&255,Y=yi&255;const h00=perm[X+perm[Y]]*2,h10=perm[X+1+perm[Y]]*2,h01=perm[X+perm[Y+1]]*2,h11=perm[X+1+perm[Y+1]]*2;const d00=grad[h00]*xf+grad[h00+1]*yf,d10=grad[h10]*(xf-1)+grad[h10+1]*yf,d01=grad[h01]*xf+grad[h01+1]*(yf-1),d11=grad[h11]*(xf-1)+grad[h11+1]*(yf-1);const u=xf*xf*xf*(xf*(xf*6-15)+10),v=yf*yf*yf*(yf*(yf*6-15)+10);return d00+u*(d10-d00)+v*(d01-d00+u*(d11-d01-d10+d00))};
  return(x,y,oct)=>{let s=0,amp=.5;for(let i=0;i<oct;i++){s+=amp*noise(x,y);const nx=1.6*x+1.2*y+7.1;y=-1.2*x+1.6*y+3.3;x=nx;amp*=.5}return s}};
 /* a arte: campo de ruído dobrado duas vezes, tratado como superfície líquida (luz difusa + brilho), pintado em poucos quadros */
 function job(width,height,rc,seed){const w=Math.max(1,Math.round(width)),h=Math.max(1,Math.round(height));const stops=rc.colors.map((c,i)=>({t:i/(rc.colors.length-1),c:hex(c)}));const scale=rc.scale??.7,warp=rc.warp??3,gloss=rc.gloss??.4,veins=rc.veins??0,streak=rc.style==='streak';const fbm=fbmDe(seed*977+13),r=rng(seed+1),ox=r()*50,oy=r()*50,ang=(rc.angle??0)+(r()-.5)*.5,ca=Math.cos(ang),sa=Math.sin(ang),m=Math.min(w,h),gw=Math.ceil(w/2)+3,gh=Math.ceil(h/2)+3;const G=new Float32Array(gw*gh),GQ=new Float32Array(gw*gh),F=new Float32Array(w*h),Q=new Float32Array(w*h),px=new Uint8ClampedArray(w*h*4);let row=0;
  const field=gy=>{for(let gx=0;gx<gw;gx++){const u=((gx-1)*2-w/2)/m,v=((gy-1)*2-h/2)/m;let x=(u*ca-v*sa)*scale,y=(u*sa+v*ca)*scale;if(streak){x*=.14;y*=2.2}x+=ox;y+=oy;const qx=fbm(x,y,3),qy=fbm(x+5.2,y+1.3,3),rx=fbm(x+warp*qx+1.7,y+warp*qy+9.2,3),ry=fbm(x+warp*qx+8.3,y+warp*qy+2.8,3);G[gy*gw+gx]=fbm(x+warp*rx,y+warp*ry,4);GQ[gy*gw+gx]=Math.sqrt(qx*qx+qy*qy)}};
  const up=()=>{const cr=(a,b,c,d)=>(-a+9*b+9*c-d)/16;const T=new Float32Array(w*gh);for(let gy=0;gy<gh;gy++){const rr=gy*gw;for(let x=0;x<w;x++){const c=(x>>1)+1;T[gy*w+x]=x&1?cr(G[rr+c-1],G[rr+c],G[rr+c+1],G[rr+c+2]):G[rr+c]}}for(let y=0;y<h;y++){const c=(y>>1)+1;for(let x=0;x<w;x++){F[y*w+x]=y&1?cr(T[(c-1)*w+x],T[c*w+x],T[(c+1)*w+x],T[(c+2)*w+x]):T[c*w+x];const gx=(x>>1)+1;Q[y*w+x]=GQ[c*gw+gx]}}};
  const cor=()=>{const sm=[];const st=Math.max(1,Math.floor(F.length/4096));for(let i=0;i<F.length;i+=st)sm.push(F[i]);sm.sort((a,b)=>a-b);const lo=sm[Math.floor(sm.length*.02)],hi=sm[Math.floor(sm.length*.98)],k=1/(hi-lo||1),lx=-.55,ly=-.65,lz=.52,sl=k*m*.012;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=y*w+x;let t=(F[i]-lo)*k;t=t<0?0:t>1?1:t;let jx=1;while(jx<stops.length-1&&stops[jx].t<t)jx++;const a=stops[jx-1],b=stops[jx];let f=(t-a.t)/(b.t-a.t||1);f=f<0?0:f>1?1:f;f=f*f*(3-2*f);const gx=(F[x<w-1?i+1:i]-F[x>0?i-1:i])*sl,gy=(F[y<h-1?i+w:i]-F[y>0?i-w:i])*sl;const nd=(-gx*lx-gy*ly+lz)/Math.sqrt(gx*gx+gy*gy+1);const sp=Math.pow(nd>0?nd:0,24)*gloss*255,silk=1+.035*Math.sin(t*150+Q[i]*24),vein=veins*Math.max(0,1-Math.abs(Q[i]-.42)*14)*.6,lit=(.82+.28*nd)*silk*(1-vein);px[i*4]=(a.c[0]+(b.c[0]-a.c[0])*f)*lit+sp;px[i*4+1]=(a.c[1]+(b.c[1]-a.c[1])*f)*lit+sp;px[i*4+2]=(a.c[2]+(b.c[2]-a.c[2])*f)*lit+sp;px[i*4+3]=255}};
  return{w,h,px,step:n=>{if(row>=gh)return true;const e=Math.min(gh,row+Math.max(1,n));while(row<e)field(row++);if(row<gh)return false;up();cor();return true}}}
 const cache=new Map(),fila=[];let bomba=false;
 const pump=()=>{if(bomba)return;bomba=true;const tick=()=>{const ate=performance.now()+7;while(fila.length&&performance.now()<ate){const hd=fila[0];if(hd.j.step(4)){fila.shift();const c=document.createElement('canvas');c.width=hd.j.w;c.height=hd.j.h;c.getContext('2d').putImageData(new ImageData(hd.j.px,c.width,c.height),0,0);hd.ok(c)}}if(fila.length)requestAnimationFrame(tick);else bomba=false};requestAnimationFrame(tick)};
 const pinta=(rc,seed,w,h)=>{const k=JSON.stringify([rc,seed,w,h]);let p=cache.get(k);if(!p){p=new Promise(ok=>{fila.push({j:job(w,h,rc,seed),ok});pump()});cache.set(k,p)}return p};
 const W=340,H=272,HEAD=54,FT=74,FH=H-FT;
 const BACK="M0 56A22 22 0 0 1 22 34L146 34C170 34 172 0 198 0L318 0A22 22 0 0 1 340 22L340 250A22 22 0 0 1 318 272L22 272A22 22 0 0 1 0 250Z";
 const FRONT="M0 22A22 22 0 0 1 22 0L118 0C144 0 146 32 172 32L318 32A22 22 0 0 1 340 54L340 "+(FH-22)+"A22 22 0 0 1 318 "+FH+"L22 "+FH+"A22 22 0 0 1 0 "+(FH-22)+"Z";
 const CSS=`.gf-root{--gf-px:0;--gf-py:0;--gf-ease:cubic-bezier(.2,.8,.2,1);--gf-spring:cubic-bezier(.34,1.36,.5,1);--gf-hinge:0deg;--gf-lift:42px;--gf-spread:0px;--gf-fan:0deg;--gf-stack:15px;--gf-ink:#141416;--gf-ink-soft:rgba(20,20,22,.6);position:relative;display:inline-block;flex:none;vertical-align:top;-webkit-tap-highlight-color:transparent;isolation:isolate}
.gf-root[data-tone=dark]{--gf-ink:#f5f5f7;--gf-ink-soft:rgba(245,245,247,.62)}
.gf-root:hover,.gf-root:focus-within{--gf-hinge:-11deg;--gf-lift:-34px;--gf-spread:8px;--gf-fan:1.4deg;--gf-stack:10px}
.gf-root[data-open]{--gf-hinge:-24deg;--gf-lift:-96px;--gf-spread:40px;--gf-fan:5deg;--gf-stack:30px}
.gf-stage{position:absolute;left:0;top:0;width:340px;height:272px;transform-origin:0 0}
.gf-tilt{position:absolute;inset:0;transform:perspective(1400px) rotateX(calc(var(--gf-py)*-3deg)) rotateY(calc(var(--gf-px)*4deg));transition:transform .9s var(--gf-ease)}
.gf-shadow{position:absolute;left:18px;right:18px;bottom:-6px;height:60px;border-radius:40px;background:rgba(40,22,12,.42);filter:blur(22px);transform:translateX(calc(var(--gf-px)*-8px));transition:transform .9s var(--gf-ease),opacity .9s var(--gf-ease)}
.gf-back{position:absolute;inset:0;overflow:hidden;background:linear-gradient(180deg,#f3f3f4,#e3e3e6)}
.gf-root[data-tone=dark] .gf-back{background:linear-gradient(180deg,#2a2a2e,#121214)}
.gf-art{position:absolute;left:-12px;top:-12px;max-width:none;transform:translate(calc(var(--gf-px)*-7px),calc(var(--gf-py)*-6px)) scale(1.02);transition:transform 1.1s var(--gf-ease),opacity 1.2s var(--gf-ease),filter 1.2s var(--gf-ease);opacity:0;filter:blur(14px) saturate(.6)}
.gf-art[data-ready]{opacity:1;filter:none}
.gf-back-sheen{position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,255,255,.22),rgba(255,255,255,0) 22%),radial-gradient(120% 80% at 80% 0%,rgba(255,255,255,.16),rgba(255,255,255,0) 60%);pointer-events:none}
.gf-rim{position:absolute;left:0;top:0;max-width:none;overflow:visible;pointer-events:none;fill:none}
.gf-back-rim{width:340px;height:272px}.gf-back-rim path{stroke:rgba(255,255,255,.45);stroke-width:1}
.gf-files{position:absolute;inset:0;z-index:5;pointer-events:none;clip-path:inset(-400px -400px 10px -400px)}
.gf-sheet{all:unset;box-sizing:border-box;position:absolute;left:34px;top:96px;width:272px;height:184px;border-radius:16px;overflow:hidden;cursor:pointer;pointer-events:auto;background:linear-gradient(180deg,#fff,#f2f2f0);box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 .5px rgba(0,0,0,.1),0 10px 26px -8px rgba(10,12,20,.28);transform-origin:50% 100%;transform:translate(calc(var(--gf-jx) + var(--gf-slot)*var(--gf-spread)),calc(var(--gf-lift) + var(--gf-depth)*var(--gf-stack)*-1)) rotate(calc(var(--gf-jr) + var(--gf-slot)*var(--gf-fan)));transition:transform .75s var(--gf-spring) calc(var(--gf-depth)*40ms),box-shadow .4s var(--gf-ease),opacity .9s var(--gf-ease)}
.gf-root[data-open] .gf-sheet:hover,.gf-root[data-open] .gf-sheet:focus-visible{transform:translate(calc(var(--gf-jx) + var(--gf-slot)*var(--gf-spread)),calc(var(--gf-lift) + var(--gf-depth)*var(--gf-stack)*-1 - 18px)) rotate(calc(var(--gf-slot)*var(--gf-fan)*.6));box-shadow:inset 0 1px 0 rgba(255,255,255,.9),0 0 0 .5px rgba(0,0,0,.1),0 22px 40px -12px rgba(10,12,20,.42);transition-delay:0s}
.gf-sheet:focus-visible{outline:2px solid #4c8dff;outline-offset:2px}
.gf-sheet-head{position:absolute;left:14px;right:14px;top:11px;z-index:1;display:flex;align-items:baseline;justify-content:space-between;gap:10px;white-space:nowrap}
.gf-sheet-name{overflow:hidden;text-overflow:ellipsis;font-size:13.5px;font-weight:650;letter-spacing:-.005em;color:#18181b}
.gf-sheet-meta{flex:none;font-family:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;letter-spacing:.02em;color:rgba(24,24,27,.55)}.gf-sheet-meta.r{color:#c8443a;font-weight:700}
.gf-lines{position:absolute;left:14px;right:14px;top:42px;display:flex;flex-direction:column;gap:9px}.gf-lines i{display:block;height:5px;border-radius:3px;background:rgba(24,24,27,.08)}.gf-lines i:first-child{height:9px;margin-bottom:4px;background:rgba(24,24,27,.14)}
.gf-front{position:absolute;left:0;top:74px;width:340px;height:198px;z-index:10;-webkit-backdrop-filter:blur(22px) saturate(1.5);backdrop-filter:blur(22px) saturate(1.5);transform-origin:50% 100%;transform:perspective(760px) rotateX(var(--gf-hinge));transition:transform .8s var(--gf-spring),translate 1s var(--gf-ease),opacity 1s var(--gf-ease)}
.gf-tint{position:absolute;inset:0;background:linear-gradient(180deg,rgba(255,255,255,.16),rgba(255,255,255,.5) 42%,rgba(252,252,252,.93))}
.gf-root[data-tone=dark] .gf-tint{background:linear-gradient(180deg,rgba(18,18,20,.18),rgba(14,14,16,.62) 46%,rgba(8,8,10,.94))}
.gf-spec{position:absolute;inset:0;background:radial-gradient(260px 200px at calc(50% + var(--gf-px)*46%) calc(30% + var(--gf-py)*40%),rgba(255,255,255,.5),rgba(255,255,255,0) 70%);mix-blend-mode:soft-light;opacity:.9;pointer-events:none}
.gf-root[data-tone=dark] .gf-spec{mix-blend-mode:screen;opacity:.16}
.gf-front-rim{width:340px;height:198px}.gf-front-rim path{stroke-width:2.4;transition:stroke-width .3s var(--gf-ease)}.gf-root[data-tone=dark] .gf-front-rim{opacity:.55}
.gf-hit{all:unset;position:absolute;inset:0;z-index:1;cursor:pointer}.gf-front:has(.gf-hit:focus-visible) .gf-front-rim path{stroke-width:5}
.gf-label{position:absolute;z-index:2;left:28px;bottom:30px;display:flex;flex-direction:column;gap:5px;max-width:205px;pointer-events:none;color:var(--gf-ink)}
.gf-title{font-size:21px;font-weight:650;line-height:1.1;letter-spacing:-.02em}
.gf-meta{font-family:ui-monospace,"SF Mono",SFMono-Regular,Menlo,Consolas,monospace;font-size:12.5px;letter-spacing:.03em;color:var(--gf-ink-soft);white-space:nowrap}
.gf-key{all:unset;box-sizing:border-box;position:absolute;right:22px;bottom:22px;z-index:12;min-width:58px;height:58px;padding:0 14px;border-radius:18px;display:grid;place-items:center;cursor:pointer;color:#fff;font-size:24px;font-weight:800;letter-spacing:-.03em;background:radial-gradient(120% 90% at 50% 0%,#3a3a3f,#121214 55%,#050506);box-shadow:inset 0 1px 0 rgba(255,255,255,.22),inset 0 -3px 8px rgba(0,0,0,.7),0 0 0 1px rgba(0,0,0,.75),0 14px 22px -8px rgba(0,0,0,.55),0 3px 6px -2px rgba(0,0,0,.35);transition:transform .35s var(--gf-spring),opacity .6s var(--gf-ease) .7s,scale .7s var(--gf-spring) .7s}
.gf-key.al{background:radial-gradient(120% 90% at 50% 0%,#f0694f,#c8443a 55%,#8f2a22);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -3px 8px rgba(80,10,5,.5),0 0 0 1px rgba(110,25,18,.8),0 14px 22px -8px rgba(160,40,30,.6)}
.gf-key.ok{color:#111113;font-size:20px;background:linear-gradient(180deg,rgba(255,255,255,.92),rgba(226,226,230,.82));box-shadow:inset 0 1px 0 #fff,0 0 0 1px rgba(0,0,0,.16),0 10px 18px -8px rgba(0,0,0,.3)}
.gf-key:hover{transform:translateY(-2px)}.gf-key:active{transform:scale(.93)}.gf-key:focus-visible{outline:2px solid #4c8dff;outline-offset:3px}
.gf-root:not([data-entered]) .gf-back,.gf-root:not([data-entered]) .gf-back-rim{translate:0 22px;opacity:0}.gf-root:not([data-entered]) .gf-sheet{opacity:0}.gf-root:not([data-entered]) .gf-front{translate:0 46px;opacity:0}.gf-root:not([data-entered]) .gf-key{opacity:0;scale:.6}.gf-root:not([data-entered]) .gf-shadow{opacity:0}
.gf-back,.gf-back-rim{transition:translate 1s var(--gf-ease),opacity .9s var(--gf-ease)}
.zcfold{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:6px 22px;justify-items:center;padding:6px 0 4px}
.zcfold .gf-root[data-open]{z-index:3}.zcfold .gf-root[data-sel] .gf-front-rim path{stroke-width:4.5}
@media(max-width:900px){.zcfold{display:flex;overflow-x:auto;gap:14px;padding:10px 4px 14px;scroll-snap-type:x mandatory;justify-items:start}.zcfold .gf-root{scroll-snap-align:center}}
@media(prefers-reduced-motion:reduce){.gf-root *,.gf-root *::before,.gf-root *::after{transition-duration:0s!important;transition-delay:0s!important;animation:none!important}.gf-tilt{transform:none}}`;
 let n=0;
 /* op: {label, meta, tone, art:{style,colors,...}, seed, files:[{name,meta,alerta,onSelect}], key:{texto,classe,rotulo,onClick}, width, open, onToggle, delay} */
 function pasta(op){if(!document.getElementById('zxGfCss')){const c=document.createElement('style');c.id='zxGfCss';c.textContent=CSS;document.head.appendChild(c)}
  const id='gf'+(++n),k=(op.width||260)/W,dpr=Math.min(1.5,Math.max(1,window.devicePixelRatio||1))*k;const vis=(op.files||[]).slice(0,4);const e=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const el=document.createElement('div');el.className='gf-root';el.dataset.tone=op.tone||'light';if(op.open)el.dataset.open='1';el.style.width=(op.width||260)+'px';el.style.height=((H+HEAD)*k)+'px';
  el.innerHTML=`<div class="gf-stage" style="transform:translateY(${HEAD*k}px) scale(${k})"><div class="gf-tilt"><div class="gf-shadow" aria-hidden="true"></div>
   <div class="gf-back" style="clip-path:path('${BACK}')" aria-hidden="true"><canvas class="gf-art" style="width:${W+24}px;height:${H+24}px"></canvas><div class="gf-back-sheen"></div></div>
   <svg class="gf-rim gf-back-rim" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="${BACK}"/></svg>
   <div class="gf-front" style="clip-path:path('${FRONT}')"><div class="gf-tint" aria-hidden="true"></div><div class="gf-spec" aria-hidden="true"></div>
    <svg class="gf-rim gf-front-rim" viewBox="0 0 ${W} ${FH}" aria-hidden="true"><defs><linearGradient id="${id}r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".35" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient></defs><path d="${FRONT}" stroke="url(#${id}r)"/></svg>
    <button type="button" class="gf-hit" aria-expanded="${!!op.open}" aria-label="${e(op.label)}: ${e(op.meta||'')}"></button>
    <div class="gf-label"><span class="gf-title">${e(op.label)}</span><span class="gf-meta">${e(op.meta||'')}</span></div></div>
   <div class="gf-files" role="list" aria-label="${e(op.label)}">${vis.map((f,v)=>{const jt=rng(v*131+n*17+7);const slot=vis.length<=1?0:(v/(vis.length-1))*2-1;return`<button type="button" role="listitem" class="gf-sheet" data-gfi="${v}" style="--gf-slot:${slot};--gf-depth:${vis.length-1-v};--gf-jx:${((jt()-.5)*10).toFixed(2)}px;--gf-jr:${((jt()-.5)*3.2).toFixed(2)}deg;z-index:${v+1}"><span class="gf-lines" aria-hidden="true"><i style="width:86%"></i><i style="width:92%"></i><i style="width:64%"></i><i style="width:88%"></i><i style="width:42%"></i></span><span class="gf-sheet-head"><span class="gf-sheet-name">${e(f.name)}</span>${f.meta?`<span class="gf-sheet-meta ${f.alerta?'r':''}">${e(f.meta)}</span>`:''}</span></button>`}).join('')}</div>
   ${op.key?`<button type="button" class="gf-key ${op.key.classe||''}" aria-label="${e(op.key.rotulo||'')}">${e(op.key.texto)}</button>`:''}</div></div>`;
  const files=el.querySelector('.gf-files');const abre=v=>{if(v)el.dataset.open='1';else delete el.dataset.open;files.toggleAttribute('inert',!v);el.querySelector('.gf-hit').setAttribute('aria-expanded',!!v)};abre(!!op.open);
  el.querySelector('.gf-hit').onclick=()=>{if(op.onToggle)op.onToggle(!el.dataset.open,el)};
  el.querySelectorAll('.gf-sheet').forEach(b=>b.onclick=()=>{const f=vis[+b.dataset.gfi];if(f&&f.onSelect)f.onSelect()});
  const ky=el.querySelector('.gf-key');if(ky&&op.key.onClick)ky.onclick=ev=>{ev.stopPropagation();op.key.onClick()};
  let raf=0,px=0,py=0;const wr=()=>{raf=0;el.style.setProperty('--gf-px',px.toFixed(3));el.style.setProperty('--gf-py',py.toFixed(3))};
  el.addEventListener('pointermove',ev=>{if(ev.pointerType==='touch')return;const r=el.getBoundingClientRect();px=((ev.clientX-r.left)/r.width)*2-1;py=((ev.clientY-r.top)/r.height)*2-1;if(!raf)raf=requestAnimationFrame(wr)});el.addEventListener('pointerleave',()=>{px=0;py=0;if(!raf)raf=requestAnimationFrame(wr)});
  setTimeout(()=>{el.dataset.entered='1'},40+(op.delay||0));
  if(op.art){const cv=el.querySelector('canvas.gf-art');pinta(op.art,op.seed||3,Math.round((W+24)*dpr),Math.round((H+24)*dpr)).then(src=>{if(!cv.isConnected&&!el.isConnected){}cv.width=src.width;cv.height=src.height;cv.getContext('2d').drawImage(src,0,0);cv.dataset.ready='1'})}
  el.gfAbre=abre;return el}
 return{pasta}})();
window.zxGF = zxGF;
