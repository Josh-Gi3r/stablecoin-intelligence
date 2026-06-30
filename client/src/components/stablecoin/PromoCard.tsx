import { useEffect, useState } from 'react';

/**
 * Featured promo card — drops into the Stablecoins "Section 4" grid in
 * place of the Most Volatile card. Same cell shape as its siblings (stacks on
 * mobile, 1/3 column on desktop), so the surrounding grid is untouched.
 * The whole card links to the featured URL. Live countdown + animation.
 *
 * Replace DEADLINE, HREF, and the body copy with your own promotion details.
 */
const DEADLINE = new Date('2027-01-01T00:00:00Z').getTime();
const HREF = 'https://example.com';
const pad = (n: number) => String(n).padStart(2, '0');

function remaining(): string {
  let d = DEADLINE - Date.now();
  if (d <= 0) return 'closed';
  const D = Math.floor(d / 864e5), H = Math.floor((d % 864e5) / 36e5),
        M = Math.floor((d % 36e5) / 6e4), S = Math.floor((d % 6e4) / 1e3);
  return `${D}d ${pad(H)}:${pad(M)}:${pad(S)}`;
}

export function PromoCard() {
  const [cd, setCd] = useState(remaining);
  useEffect(() => {
    const id = setInterval(() => setCd(remaining()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <a
      href={HREF}
      target="_blank"
      rel="noopener noreferrer"
      className="group relative block bg-white overflow-hidden"
      style={{ background: 'radial-gradient(120% 120% at 85% 0%, rgba(0,196,106,.10), transparent 55%), #fff' }}
    >
      <style>{`
        @keyframes gsp-flow{0%{left:-32%}100%{left:100%}}
        @keyframes gsp-pulse{0%{box-shadow:0 0 0 0 rgba(0,196,106,.5)}70%{box-shadow:0 0 0 7px rgba(0,196,106,0)}100%{box-shadow:0 0 0 0 rgba(0,196,106,0)}}
        @keyframes gsp-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}
        @media (prefers-reduced-motion:reduce){.gsp-anim{animation:none!important}}
      `}</style>

      {/* header — matches sibling panels */}
      <div className="flex items-center justify-between px-3 py-3 border-b border-black/10">
        <div className="font-mono text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
          <span className="gsp-anim inline-block w-1.5 h-1.5 rounded-full bg-[#00C46A]" style={{ animation: 'gsp-pulse 1.7s infinite' }} />
          Featured · Token
        </div>
        <span className="font-mono text-[9px] text-gray-400 group-hover:text-[#00A85B] transition-colors">learn more →</span>
      </div>

      {/* body */}
      <div className="px-4 py-4 flex flex-col items-center text-center gap-2.5">
        <div className="font-mono text-[10px] tracking-widest text-gray-400 uppercase">
          Available until <span className="text-black font-bold tabular-nums">{cd}</span>
        </div>

        <div className="leading-none">
          <span className="font-serif text-[34px] font-bold text-black">Your</span>
          <span className="font-serif text-[34px] font-bold text-[#00C46A]"> Token</span>
        </div>
        <div className="font-mono text-[9px] uppercase tracking-wider text-gray-400">Customize this section for your promotion</div>

        {/* earn-rate mini */}
        <div className="flex items-center gap-2 w-full max-w-[260px] mt-0.5">
          <span className="font-serif italic text-[14px]">$1</span>
          <span className="relative flex-1 h-3">
            <span className="absolute top-1/2 left-0 right-0 h-[2px] -translate-y-1/2 rounded" style={{ background: 'linear-gradient(90deg,#cdeede,#86dcb4)' }} />
            <span className="gsp-anim absolute top-1/2 h-[2px] w-[32%] -translate-y-1/2 rounded" style={{ background: 'linear-gradient(90deg,transparent,#00C46A)', animation: 'gsp-flow 2.8s linear infinite' }} />
          </span>
          <span className="font-serif italic text-[15px] text-[#00A85B] tabular-nums">reward</span>
          <span className="gsp-anim text-[10px] font-extrabold text-[#04210F] bg-[#00C46A] rounded-full px-1.5 py-[1px]" style={{ animation: 'gsp-bob 2.6s ease-in-out infinite' }}>+</span>
        </div>

        <div className="mt-1 font-mono text-[10px] font-bold uppercase tracking-wide text-[#00A85B] group-hover:translate-x-0.5 transition-transform">
          Learn more →
        </div>
      </div>
    </a>
  );
}
