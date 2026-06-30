import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'wouter';
import { geoNaturalEarth1, geoPath, geoGraticule10 } from 'd3-geo';
import { feature } from 'topojson-client';
import { select } from 'd3-selection';
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom';
import 'd3-transition'; // augments d3 selections with .transition() for smooth programmatic zoom
import './peg-atlas.css';

/**
 * Peg Diversity Atlas — non-USD stablecoins as token logos on a dark world map,
 * clustered per currency (cluster bubbles that spiderfy into legible logos on
 * zoom/select), light brutalist chrome around the dark map. Ported from the
 * design handoff (atlas-core/map/panels/app.jsx). Consumes the page's existing
 * `allCoins` (no new data); `onSelectPeg` filters the directory table.
 * Lazy-loaded — d3-geo/topojson + the world asset live in this chunk.
 */

export type AtlasCoin = {
  ticker: string; name: string; slug?: string | null;
  imageUrl: string | null; targetCurrency: string | null;
  marketCap: number; price?: number;
};

const A_W = 1000, A_H = 548;
const GOLDEN = 2.399963229728653;
// Respect the OS "reduce motion" setting — skip the zoom tween, jump instantly.
const A_REDUCED = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
  && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const ATLAS_COORD: Record<string, [number, number]> = {
  EUR:[9,50],CHF:[8,47],GBP:[-2,54],JPY:[138,36],AUD:[134,-25],TRY:[35,39],ZAR:[25,-29],
  MXN:[-102,23],BRL:[-51,-10],KRW:[128,37],CAD:[-106,56],IDR:[118,-2],NGN:[8,9],PHP:[122,12],
  SGD:[104,1.3],AED:[54,24],NZD:[172,-41],THB:[101,15],CNH:[114,22.3],MYR:[102,4],KES:[38,0.5],
  ARS:[-64,-38],COP:[-74,4],RUB:[37,55],CNY:[103,35],INR:[78,22],HKD:[114,22.3],ILS:[35,31],UAH:[32,49],
  USD:[-98,39],
};
const ATLAS_CNAME: Record<string,string> = {
  EUR:'Euro',CHF:'Swiss Franc',GBP:'British Pound',JPY:'Japanese Yen',AUD:'Australian Dollar',TRY:'Turkish Lira',
  ZAR:'South African Rand',MXN:'Mexican Peso',BRL:'Brazilian Real',KRW:'Korean Won',CAD:'Canadian Dollar',
  IDR:'Indonesian Rupiah',NGN:'Nigerian Naira',PHP:'Philippine Peso',SGD:'Singapore Dollar',AED:'UAE Dirham',
  NZD:'NZ Dollar',THB:'Thai Baht',CNH:'Offshore Yuan',MYR:'Malaysian Ringgit',KES:'Kenyan Shilling',
  ARS:'Argentine Peso',COP:'Colombian Peso',RUB:'Russian Ruble',CNY:'Chinese Yuan',INR:'Indian Rupee',
  HKD:'HK Dollar',ILS:'Israeli Shekel',UAH:'Ukrainian Hryvnia',USD:'US Dollar',
};
const ATLAS_REGION: Record<string,string> = {
  EUR:'Europe',CHF:'Europe',GBP:'Europe',RUB:'Europe',UAH:'Europe',TRY:'Europe',
  JPY:'Asia',KRW:'Asia',CNY:'Asia',CNH:'Asia',HKD:'Asia',SGD:'Asia',IDR:'Asia',PHP:'Asia',THB:'Asia',MYR:'Asia',INR:'Asia',
  AUD:'Oceania',NZD:'Oceania',AED:'Middle East',ILS:'Middle East',ZAR:'Africa',NGN:'Africa',KES:'Africa',
  MXN:'Americas',BRL:'Americas',CAD:'Americas',ARS:'Americas',COP:'Americas',USD:'Americas',
};

const aFmt = (v:number)=> v>=1e9?'$'+(v/1e9).toFixed(2)+'B':v>=1e6?'$'+(v/1e6).toFixed(1)+'M':v>=1e3?'$'+(v/1e3).toFixed(0)+'K':'$'+Math.round(v);
const aPct = (v:number)=> (v<0.1?v.toFixed(2):v<1?v.toFixed(1):Math.round(v))+'%';
const aLogoR = (mc:number)=> mc>=200e6?21:mc>=100e6?18:mc>=25e6?15:mc>=1e6?12.5:mc>=1?10.5:9;
const A_TIERS = [
  { min:100e6, fill:'#0BF07A', ring:'#7CFFB8', glow:0.55 },
  { min:25e6,  fill:'#00D26A', ring:'#00E676', glow:0.42 },
  { min:1e6,   fill:'#13A063', ring:'#2FBE7E', glow:0.30 },
  { min:1,     fill:'#2B6B52', ring:'#3E8E6B', glow:0.20 },
  { min:-1,    fill:'#2B5446', ring:'#3a6b59', glow:0.14 },
];
const aTier = (mc:number)=> A_TIERS.find(t=>mc>=t.min) || A_TIERS[A_TIERS.length-1];

function spiral(i:number, step:number){ if(i===0) return {dx:0,dy:0}; const a=i*GOLDEN, r=step*Math.sqrt(i); return {dx:Math.cos(a)*r, dy:Math.sin(a)*r}; }

function buildAtlas(coins:AtlasCoin[], projection:any){
  const usdCoins = coins.filter(c=>(c.targetCurrency||'USD').toUpperCase()==='USD');
  const usd = { count: usdCoins.length, mcap: usdCoins.reduce((s,c)=>s+(c.marketCap||0),0), total: coins.length };
  const nonUsd = coins.filter(c=>{ const k=(c.targetCurrency||(c as any).pegCurrency||'').toUpperCase(); return k && ATLAS_COORD[k]; })
    .map(c=>({ t:c.ticker, n:c.name||c.ticker, img:c.imageUrl, ccy:(c.targetCurrency||(c as any).pegCurrency||'').toUpperCase(), mc:c.marketCap||0, px:c.price, slug:(c as any).slug }));
  const by:Record<string,any> = {};
  nonUsd.forEach(c=>{ (by[c.ccy]=by[c.ccy]||{ccy:c.ccy,coins:[],mc:0}).coins.push(c); by[c.ccy].mc+=c.mc; });
  const cohorts:any[] = Object.values(by).map((co:any)=>({ ...co, n:co.coins.length, name:ATLAS_CNAME[co.ccy]||co.ccy,
    region:ATLAS_REGION[co.ccy]||'Other', coins:co.coins.sort((a:any,b:any)=>b.mc-a.mc) })).sort((a,b)=>b.mc-a.mc);
  const totalMc = cohorts.reduce((s,c)=>s+c.mc,0)||1;
  const maxMc = cohorts[0]?.mc||1;
  const clusterR = (mc:number)=> 15 + (46-15)*Math.min(1, Math.sqrt(mc)/Math.sqrt(maxMc));
  cohorts.forEach(c=>{ const p=projection(ATLAS_COORD[c.ccy]); c.cx0=p[0]; c.cy0=p[1]; c.x=p[0]; c.y=p[1]; c.r=clusterR(c.mc); });
  for(let it=0; it<160; it++){
    for(let i=0;i<cohorts.length;i++) for(let j=i+1;j<cohorts.length;j++){
      const a=cohorts[i], b=cohorts[j]; let dx=b.x-a.x, dy=b.y-a.y; const d=Math.hypot(dx,dy)||0.01;
      const min=(a.r+b.r)*0.62+5; if(d<min){ const push=(min-d)/d*0.5; dx*=push; dy*=push; a.x-=dx; a.y-=dy; b.x+=dx; b.y+=dy; }
    }
    cohorts.forEach(c=>{ c.x+=(c.cx0-c.x)*0.06; c.y+=(c.cy0-c.y)*0.06; });
  }
  const up = projection([-98,39]);
  const usdNode = { ccy:'USD', name:'US Dollar', region:'Americas', n:usd.count, mc:usd.mcap, coins:[], x:up[0], y:up[1], cx0:up[0], cy0:up[1], r:50, isUsd:true };
  return { nonUsd, cohorts, totalMc, maxMc, clusterR, usd, usdNode };
}

function ClusterBubble({ node, k, sw, dim, usd, matchSet, onClick }:any){
  const r = node.r/k;
  const tier:any = usd ? { fill:'#46607d', ring:'#6f8aa8', glow:0.30 } : aTier(node.mc);
  const hasMatch = matchSet && node.coins.some((c:any)=>matchSet.has(c.t+c.ccy));
  const fontMain = sw(node.r*0.5), fontSub = sw(node.r*0.34);
  return (
    <g transform={`translate(${node.x},${node.y})`} className="aclust" style={{opacity:dim?0.22:1, cursor:usd?'default':'pointer'}} onClick={onClick}>
      <circle r={r*1.7} fill="url(#aGlow)" opacity={hasMatch?0.8:tier.glow}/>
      <circle r={r} fill={usd?'#1b2940':'#08130d'} stroke={hasMatch?'#9CFFD0':tier.ring} strokeWidth={sw(hasMatch?2.6:1.8)} fillOpacity={0.92}/>
      <circle r={r} fill={tier.fill} fillOpacity={usd?0.14:0.16}/>
      <text y={-fontSub*0.35} fontSize={fontMain} fontWeight="900" fill={usd?'#cdddf0':'#e8fff2'} textAnchor="middle" dominantBaseline="central" letterSpacing={sw(0.3)}>{node.ccy}</text>
      <text y={fontMain*0.78} fontSize={fontSub} fontWeight="700" fill={usd?'#7e96b3':'#5ff0a6'} textAnchor="middle" dominantBaseline="central">×{node.n}</text>
    </g>
  );
}

function AtlasMap({ data, world, selCcy, onPickCohort, onPickCoin, onReset, query, mapFeel, compact }:any){
  const { cohorts } = data;
  const [tf, setTf] = useState({k:1,x:0,y:0});
  const tfRef = useRef({k:1,x:0,y:0});
  const [hover, setHover] = useState<any>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const panRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<any>(null);
  const expRef = useRef<Record<string,boolean>>({});
  const rich = mapFeel!=='restrained';
  const mapH = A_H;

  // d3-zoom owns pan / pinch / wheel. On 'zoom' we apply the transform IMPERATIVELY
  // to the pan <g> as an SVG transform ATTRIBUTE (hit-testing follows the zoom, and
  // there's NO React re-render per frame — that per-frame re-render of 100s of nodes
  // was the glitch). We commit to React state only on 'end', so the constant-size
  // logos + cluster expansion recompute once the gesture settles.
  useEffect(()=>{
    const svg = svgRef.current; if(!svg) return;
    const zb = d3zoom<SVGSVGElement, unknown>()
      .scaleExtent([1,9]) // no translateExtent: it's in viewBox units and fought d3's pixel space, clamping zoom; clipPath contains visuals, scaleExtent min=1 prevents blank
      // MOBILE = tap-only: disable ALL user gestures (pan/pinch/wheel) so the page
      // scrolls freely past the map (an inline pan/zoom map fights page scroll = "impossible").
      // Programmatic zoom (zb.transform) is unaffected; desktop keeps full gestures.
      .filter((ev:any)=> !compact && (!ev.ctrlKey || ev.type==='wheel') && !ev.button)
      .on('zoom', (ev:any)=>{ const t=ev.transform; panRef.current?.setAttribute('transform', `translate(${t.x},${t.y}) scale(${t.k})`); })
      .on('end', (ev:any)=>{ const t=ev.transform; tfRef.current={k:t.k,x:t.x,y:t.y}; setTf({k:t.k,x:t.x,y:t.y}); });
    const sel = select(svg);
    sel.call(zb).on('dblclick.zoom', null); // double-click resets (below), not d3's zoom-in
    zoomRef.current = zb;
    return ()=>{ sel.on('.zoom', null); };
  },[]);

  const zoomTo = useCallback((kk:number, x:number, y:number, animate=true)=>{
    const svg=svgRef.current, zb=zoomRef.current; if(!svg||!zb) return;
    const sel:any = select(svg); const t = zoomIdentity.translate(x,y).scale(kk);
    (animate && !A_REDUCED ? sel.transition().duration(450) : sel).call(zb.transform, t);
  },[]);
  const focusOn = useCallback((node:any, kk=3.6)=>{ zoomTo(kk, A_W/2-node.x*kk, mapH/2-node.y*kk); },[zoomTo, mapH]);

  // Defer programmatic zoom past React 18 Concurrent Mode's commit phase.
  // Calling d3-transition directly from useEffect fires during React's commit;
  // React's scheduler cancels in-flight requestAnimationFrame callbacks, which
  // interrupts d3-timer after the first tick (observed: k stays at ~1.001).
  // setTimeout(0) queues the zoom after the current task, by which point React
  // has yielded control and the RAF loop runs uninterrupted.
  useEffect(()=>{
    let tid: ReturnType<typeof setTimeout>;
    tid = setTimeout(()=>{
      if(selCcy){ const n = cohorts.find((c:any)=>c.ccy===selCcy); if(n) focusOn(n, n.n>14?3.0:3.8); }
      else zoomTo(1,0,0);
    }, 0);
    return ()=>{ clearTimeout(tid); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[selCcy]);

  const q = (query||'').trim().toLowerCase();
  const matchSet = useMemo(()=>{ if(!q) return null; const s=new Set<string>();
    cohorts.forEach((c:any)=>c.coins.forEach((coin:any)=>{ if(coin.t.toLowerCase().includes(q)||(coin.n||'').toLowerCase().includes(q)) s.add(coin.t+coin.ccy); })); return s; },[q,cohorts]);

  const k = tf.k;
  const expandK = (n:number)=> n<=1?0:n<=2?1.5:n<=5?2.0:n<=12?2.7:3.2;
  const isExpanded = (c:any)=>{
    if(matchSet) return c.coins.some((coin:any)=>matchSet.has(coin.t+coin.ccy));
    if(selCcy) return c.ccy===selCcy;
    if(c.n<=1) return true;
    const th=expandK(c.n), mem=expRef.current[c.ccy]; const next = mem ? k>=th*0.78 : k>=th; expRef.current[c.ccy]=next; return next;
  };

  // double-click anywhere → zoom out / clear the isolated currency
  const onDoubleClick = ()=>{ if(selCcy) onReset?.(); else zoomTo(1,0,0); };
  const showTip = (coin:any,e:React.PointerEvent)=>{ const b=wrapRef.current!.getBoundingClientRect(); setHover({coin, cx:e.clientX-b.left, cy:e.clientY-b.top}); };
  const sw = (px:number)=> px/k;

  return (
    <div ref={wrapRef} className={'amap-wrap'+(compact?' static':'')} style={{height:'100%'}} onDoubleClick={onDoubleClick}>
      <svg ref={svgRef} viewBox={`0 0 ${A_W} ${mapH}`} className="amap-svg" preserveAspectRatio="xMidYMid slice" role="img" aria-hidden="true">
        <defs>
          <radialGradient id="aGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#19F08A" stopOpacity="0.95"/><stop offset="45%" stopColor="#00E676" stopOpacity="0.55"/><stop offset="100%" stopColor="#00E676" stopOpacity="0"/>
          </radialGradient>
          <radialGradient id="aSea" cx="50%" cy="22%" r="95%"><stop offset="0%" stopColor="#0e1b2e"/><stop offset="60%" stopColor="#091321"/><stop offset="100%" stopColor="#05080f"/></radialGradient>
          <clipPath id="aClip"><rect x="0" y="0" width={A_W} height={mapH}/></clipPath>
        </defs>
        <rect x="0" y="0" width={A_W} height={mapH} fill="url(#aSea)"/>
        <g clipPath="url(#aClip)">
        {/* transform is owned entirely by d3-zoom (imperative setAttribute) — NOT React-
            controlled, so a parent re-render mid-gesture can't clobber the in-flight zoom. */}
        <g ref={panRef} className="amap-pan">
          {rich && world.graticule && <path d={world.graticule} fill="none" stroke="#1b2c44" strokeOpacity="0.5" strokeWidth={sw(0.5)}/>}
          {world.countries.map((d:string,i:number)=>(<path key={i} d={d} fill="#13202f" stroke="#22344b" strokeWidth={sw(0.5)}/>))}
          {cohorts.map((c:any)=>{
            const expanded = isExpanded(c);
            const hasMatch = matchSet ? c.coins.some((coin:any)=>matchSet.has(coin.t+coin.ccy)) : false;
            const dim = (matchSet && !hasMatch) || (selCcy && selCcy!==c.ccy);
            if(!expanded) return <ClusterBubble key={c.ccy} node={c} k={k} sw={sw} dim={dim} matchSet={matchSet} onClick={()=>onPickCohort(c.ccy)}/>;
            const step = selCcy===c.ccy?30:20;
            return (
              <g key={c.ccy} style={{opacity:dim?0.18:1}}>
                {c.coins.slice(0,120).map((coin:any,i:number)=>{
                  const off=spiral(i,step); const x=c.x+off.dx/k, y=c.y+off.dy/k; const rS=aLogoR(coin.mc), r=rS/k; const tier:any=aTier(coin.mc);
                  const id='pin_'+c.ccy+'_'+i; const isMatch = matchSet?matchSet.has(coin.t+coin.ccy):null; const faded=isMatch===false;
                  const useImg = coin.img && /^https?:/.test(coin.img);
                  return (
                    <g key={id} transform={`translate(${x},${y})`} className="apin" style={{opacity:faded?0.16:1}}
                       onPointerEnter={(e)=>!faded&&showTip(coin,e)} onPointerMove={(e)=>!faded&&showTip(coin,e)} onPointerLeave={()=>setHover(null)}
                       onClick={(e)=>{ e.stopPropagation(); onPickCoin(coin); }}>
                      {rich && <circle r={r*1.95} fill="url(#aGlow)" opacity={isMatch?0.85:tier.glow} className="aglow"/>}
                      <clipPath id={id}><circle r={r}/></clipPath>
                      {useImg
                        ? <image href={coin.img} x={-r} y={-r} width={r*2} height={r*2} clipPath={`url(#${id})`} preserveAspectRatio="xMidYMid slice"/>
                        : (<><circle r={r} fill="#16222f"/><text fontSize={sw(rS*0.62)} fontWeight="800" fill="#dfeef3" textAnchor="middle" dominantBaseline="central">{coin.t.slice(0,3)}</text></>)}
                      <circle r={r} fill="none" stroke={isMatch?'#9CFFD0':tier.ring} strokeWidth={sw(isMatch?2.4:1.6)}/>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </g>
        </g>
      </svg>
      {rich && <div className="amap-vignette"/>}
      {!compact && (
      <div className="amap-zoom">
        <button onClick={()=>{ const z=zoomRef.current, svg=svgRef.current; if(z&&svg) (select(svg) as any).transition().duration(250).call(z.scaleBy, 1.6); }} aria-label="Zoom in">+</button>
        <button onClick={()=>{ const z=zoomRef.current, svg=svgRef.current; if(z&&svg) (select(svg) as any).transition().duration(250).call(z.scaleBy, 1/1.6); }} aria-label="Zoom out">−</button>
      </div>)}
      {hover && (
        <div className="amap-tip" style={{left:Math.min(hover.cx+14,(wrapRef.current?.clientWidth||A_W)-188), top:hover.cy+14}}>
          <div className="amap-tip-h">{hover.coin.img && /^https?:/.test(hover.coin.img) && <img src={hover.coin.img} alt=""/>}<span>{hover.coin.t}</span></div>
          <div className="amap-tip-n">{hover.coin.n}</div>
          <div className="amap-tip-r"><span>Peg</span><b>{hover.coin.ccy} · {ATLAS_CNAME[hover.coin.ccy]||hover.coin.ccy}</b></div>
          <div className="amap-tip-r"><span>Market cap</span><b>{aFmt(hover.coin.mc)}</b></div>
        </div>
      )}
    </div>
  );
}

function CohortRail({ data, selCcy, onSelect, onAll }:any){
  const max = data.maxMc;
  return (
    <div className="ah-rail">
      <div className="ah-rail-h"><span>Filter by peg</span><span className="ah-rail-sub">{aFmt(data.totalMc)} · {data.cohorts.length} currencies</span></div>
      <div className="ah-rail-list">
        <button className={'ah-allrow'+(!selCcy?' on':'')} onClick={onAll}><span>All currencies</span><b>{data.nonUsd.length}</b></button>
        {data.cohorts.map((c:any)=>{ const tier:any=aTier(c.mc); return (
          <button key={c.ccy} className={'ah-row'+(selCcy===c.ccy?' on':'')} onClick={()=>onSelect(c.ccy)}>
            <span className="ah-row-dot" style={{background:tier.fill}}/>
            <span className="ah-row-ccy">{c.ccy}</span>
            <span className="ah-row-name">{c.name}</span>
            <span className="ah-row-mc">{aFmt(c.mc)}</span>
            <span className="ah-row-bar"><i style={{width:(Math.sqrt(c.mc)/Math.sqrt(max)*100)+'%', background:tier.fill}}/></span>
            <span className="ah-row-n">{c.n} coin{c.n>1?'s':''} · {aPct(100*c.mc/data.totalMc)}</span>
          </button>); })}
      </div>
    </div>
  );
}
function SearchBox({ value, onChange, wide }:any){
  return (
    <div className={'ah-search'+(wide?' wide':'')}>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="currentColor" strokeWidth="1.6"/><path d="M11 11l4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
      <input value={value} onChange={e=>onChange(e.target.value)} aria-label="Search coins or tickers" placeholder="Search coin or ticker…" spellCheck={false}/>
      {value && <button className="ah-search-x" onClick={()=>onChange('')} aria-label="Clear">✕</button>}
    </div>
  );
}
function Legend(){
  const items:[string,number][] = [['<$1M',8],['$1M',11],['$25M',14],['$100M',17],['$200M+',20]];
  return (<div className="ah-legend"><span className="ah-legend-t">Market cap</span>{items.map(([l,r])=>(<span key={l} className="ah-legend-i"><i style={{width:r,height:r}}/>{l}</span>))}</div>);
}

export function PegAtlas({ coins, onSelectPeg, compact }:{ coins:AtlasCoin[]; onSelectPeg?:(ccy:string)=>void; compact?:boolean }){
  const [world, setWorld] = useState<any>(null);
  const [selCcy, setSelCcy] = useState<string|null>(null);
  const [query, setQuery] = useState('');
  const [mMode, setMMode] = useState<'list'|'map'>('list'); // mobile: List default, Map = preview→fullscreen
  const [fs, setFs] = useState(false);                       // mobile: fullscreen tactile map open
  const [, setLocation] = useLocation();
  const openCoin = (coin:any)=>{ const slug = coin.slug || coin.t?.toLowerCase(); if(slug) setLocation('/stablecoins/'+slug); };
  const MAP_HEIGHT = 600;

  // Fullscreen sheet: lock page scroll + wire Android/back-gesture to close.
  // pushState on open so the hardware back button pops the sheet, not the page.
  useEffect(()=>{
    if(!fs) return;
    window.history.pushState({ atlasFs:true }, '');
    const onPop = ()=> setFs(false);
    window.addEventListener('popstate', onPop);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return ()=>{ window.removeEventListener('popstate', onPop); document.body.style.overflow = prev; };
  },[fs]);
  const openFs = ()=> setFs(true);
  const closeFs = ()=>{ if((window.history.state as any)?.atlasFs) window.history.back(); else setFs(false); };

  const projection = useMemo(()=> geoNaturalEarth1().scale(196).translate([A_W/2, 272]), []);
  const data = useMemo(()=> buildAtlas(coins||[], projection), [coins, projection]);
  const worldPaths = useMemo(()=>{
    if(!world) return { countries:[], graticule:'' };
    const fc:any = feature(world, world.objects.countries); const p = geoPath(projection as any);
    return { countries: fc.features.map((f:any)=>p(f)).filter(Boolean), graticule: p(geoGraticule10()) };
  },[world, projection]);

  useEffect(()=>{ let on=true; fetch('/world-110m.json').then(r=>r.json()).then(w=>{ if(on) setWorld(w); }).catch(()=>{}); return ()=>{on=false}; },[]);

  const selectCohort = (c:string)=>{ setSelCcy(c); onSelectPeg?.(c); };
  const clearFilter = ()=>{ setSelCcy(null); setQuery(''); onSelectPeg?.(''); };
  const title = selCcy ? `${selCcy} · ${ATLAS_CNAME[selCcy]||selCcy}` : "Where the world's currencies live onchain";
  const bodyH = MAP_HEIGHT + 52;

  // Mobile: a [List | Map] toggle. List = the cohort leaderboard (tap a row to
  // filter — fast, zero gesture conflict). Map = a static preview (page scrolls
  // straight past it; gestures are off) that opens a FULLSCREEN tactile map on
  // tap — where pan/pinch/zoom finally work because there's no page to fight.
  if (compact) {
    return (
      <div className="atlas-root">
        <div className="ah-mcompact">
          <div className="ah-kicker"><span className="ah-clock">◷</span> Peg Diversity Atlas</div>
          <p className="ah-sub" style={{fontSize:13, margin:'6px 0 10px'}}>{data.nonUsd.length} stablecoins across {data.cohorts.length} currencies — where each currency lives onchain.</p>

          <div className="ah-mtoggle" role="tablist" aria-label="Atlas view">
            <button role="tab" aria-selected={mMode==='list'} className={mMode==='list'?'on':''} onClick={()=>setMMode('list')}>List</button>
            <button role="tab" aria-selected={mMode==='map'} className={mMode==='map'?'on':''} onClick={()=>setMMode('map')}>Map</button>
          </div>

          {mMode==='list' ? (
            <div className="ah-mlistwrap">
              <CohortRail data={data} selCcy={selCcy}
                onSelect={(c:string)=>{ const nx=selCcy===c?null:c; setSelCcy(nx); onSelectPeg?.(nx||''); }}
                onAll={clearFilter}/>
            </div>
          ) : (
            <>
              <button type="button" className="ah-mapcard ah-mappreview" style={{height:240}} onClick={openFs} aria-label="Explore the map fullscreen">
                <div className="amap-holder">
                  <AtlasMap data={data} world={worldPaths} selCcy={null}
                    onPickCohort={openFs} onPickCoin={openFs} onReset={()=>{}} query="" mapFeel="rich" compact/>
                </div>
                <span className="ah-explore"><span className="ah-explore-i">⛶</span> Explore the map</span>
              </button>
              <div className="ah-mhint"><span className="dot"/>Tap the map to pan, pinch &amp; zoom fullscreen</div>
            </>
          )}
        </div>

        {fs && createPortal(
          <div className="ah-fs" role="dialog" aria-modal="true" aria-label="Peg Diversity Atlas — fullscreen map">
            <div className="ah-fs-top">
              <span className="ah-fs-title"><span className="ah-clock">◷</span> Peg Diversity Atlas</span>
              <button className="ah-fs-x" onClick={closeFs} aria-label="Close map">✕</button>
            </div>
            <div className="ah-fs-map">
              <AtlasMap data={data} world={worldPaths} selCcy={selCcy}
                onPickCohort={(c:string)=>{ const nx=selCcy===c?null:c; setSelCcy(nx); onSelectPeg?.(nx||''); }}
                onPickCoin={openCoin} onReset={clearFilter} query="" mapFeel="rich"/>
            </div>
            {selCcy ? (
              <button className="ah-fs-apply" onClick={closeFs}>
                <span>{selCcy} · {ATLAS_CNAME[selCcy]||selCcy}</span>
                <b>Show {data.cohorts.find((c:any)=>c.ccy===selCcy)?.n ?? ''} coins →</b>
              </button>
            ) : (
              <div className="ah-fs-hint">Drag to pan · pinch to zoom · double-tap to reset · tap a peg to filter</div>
            )}
          </div>,
          document.body
        )}
      </div>
    );
  }

  return (
    <div className="atlas-root">
      <section className="atlas-sec">
        <div className="ah-body" style={{height:bodyH}}>
          <CohortRail data={data} selCcy={selCcy} onSelect={selectCohort} onAll={clearFilter}/>
          <div className="ah-mapcard">
            <div className="ah-maphead"><span className="mt">{title}</span><SearchBox value={query} onChange={setQuery} wide/></div>
            <div className="amap-holder">
              <AtlasMap data={data} world={worldPaths} selCcy={selCcy} onPickCohort={(c:string)=>setSelCcy(s=>s===c?null:c)}
                onPickCoin={openCoin} onReset={clearFilter} query={query} mapFeel="rich"/>
              <Legend/>
              <div className="ah-maphint">scroll to zoom · drag to pan</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
