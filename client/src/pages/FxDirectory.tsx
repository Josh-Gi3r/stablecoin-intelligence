/**
 * FX Directory — stablecoin ecosystem company directory (299 companies +
 * 15 media outlets across 10 sections).
 *
 * Ported from the design handoff at `/Users/josh/Desktop/stablecoin directory.zip`
 * (src/app.jsx + util.jsx + stackmap.jsx + mobilemap.jsx + preview.jsx).
 * Data lives at `/fx-directory.json` (~170 KB, fetched once at mount).
 *
 * Site chrome wrap: global <Header>, <StablecoinTicker>, <BreakingNewsTicker>
 * — page chrome from the original handoff (their .fx-header / .fx-footer /
 * .fx-mobile-nav) is intentionally stripped; the site provides them.
 *
 * Mobile: a different layout (horizontal-scroll logo rows per category)
 * activates at ≤720px via useIsMobile. Floating pill nav from PR #83
 * appears via the global <Header>.
 */
import { useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react';
import { Link } from 'wouter';
import Header from '@/components/Header';
import { StablecoinTicker } from '@/components/StablecoinTicker';
import { BreakingNewsTicker } from '@/components/BreakingNewsTicker';
import { SubmitCompanyModal } from '@/components/SubmitCompanyModal';
import { updateSEO } from '@/lib/seo';
import { Plus } from 'lucide-react';
import './FxDirectory.css';

// ──────────────────────────────────────────────────────────────────────────
// Types
// ──────────────────────────────────────────────────────────────────────────
type Company = {
  name: string;
  section: string;
  category: string;
  tagline?: string;
  description?: string;
  image?: string;
  website?: string;
  twitter?: string;
  linkedin?: string;
  stage?: string;
  funding?: string;
  chains?: string;
  currencies?: string;
  investors?: string;
  founded?: string;
};
type MediaEntry = {
  name: string;
  type?: string;
  tagline?: string;
  description?: string;
  website?: string;
  twitter?: string;
  linkedin?: string;
  founded?: string;
};
type DirectoryData = { companies: Company[]; media: MediaEntry[]; sections?: string[] };
type HoverTarget = { company: Company; anchorEl: HTMLElement; pinned?: boolean };

// ──────────────────────────────────────────────────────────────────────────
// Constants — section metadata (order + accent colours), group structure
// ──────────────────────────────────────────────────────────────────────────
const SECTION_ORDER = [
  'Consumer Applications', 'Corporate Applications', 'Wallets', 'On/Off-Ramps',
  'Orchestration', 'Liquidity', 'Protocol Layer', 'Fiat Connectivity',
  'Compliance & Data', 'Media & Publications',
];
const SECTION_ACCENT: Record<string, string> = {
  'Protocol Layer': '#00D26A', 'Consumer Applications': '#FF6B6B', 'On/Off-Ramps': '#FFD93D',
  'Corporate Applications': '#6BCBFF', 'Orchestration': '#C77DFF', 'Liquidity': '#FF9F1C',
  'Compliance & Data': '#4ECDC4', 'Wallets': '#7EE787', 'Fiat Connectivity': '#F783AC',
  'Media & Publications': '#8E8E93',
};
const SECTION_SHORT: Record<string, string> = {
  'Protocol Layer': 'Protocol', 'Consumer Applications': 'Consumer', 'On/Off-Ramps': 'On/Off-Ramps',
  'Corporate Applications': 'Corporate', 'Orchestration': 'Orchestration', 'Liquidity': 'Liquidity',
  'Compliance & Data': 'Compliance', 'Wallets': 'Wallets', 'Fiat Connectivity': 'Fiat Connectivity',
  'Media & Publications': 'Media',
};
function sectionMeta(name: string) {
  return { accent: SECTION_ACCENT[name] || '#888888', short: SECTION_SHORT[name] || name };
}

type Group = { key: string; name: string; tag: string; sections: { name: string; cats: string[] }[] };
const GROUPS: Group[] = [
  {
    key: 'backend', name: 'Backend Infrastructure',
    tag: 'The plumbing — issuance, custody, compliance, liquidity, and rails.',
    sections: [
      { name: 'On/Off-Ramps',       cats: ['Licensed On/Off-Ramp', 'Card Issuers', 'Non-Card Payments'] },
      { name: 'Orchestration',      cats: ['Stablecoin Orchestration', 'Cross-chain Orchestration'] },
      { name: 'Liquidity',          cats: ['Liquidity Providers', 'Regional Stablecoin Exchange'] },
      { name: 'Compliance & Data',  cats: ['Compliance/Identity Tools', 'Onchain Data Tools'] },
      { name: 'Wallets',            cats: ['Wallet/Custody Infrastructure'] },
      { name: 'Fiat Connectivity',  cats: ['Stablecoin Issuers', 'Stablecoin Friendly Banks', 'Blockchains'] },
    ],
  },
  {
    key: 'apps', name: 'Applications / Embedded Protocols',
    tag: 'Where stablecoins meet end-users — apps, treasuries, lending, FX, RWAs.',
    sections: [
      { name: 'Corporate Applications', cats: ['B2B & B2C Payout', 'Treasury/Banking Solutions'] },
      { name: 'Consumer Applications',  cats: ['Remittances/Stablecoin Neobanks', 'Crypto Trade & Earn'] },
      { name: 'Protocol Layer',         cats: ['Lending/Borrowing', 'Onchain FX/Trading', 'Tokenized Assets', 'Bank Connectivity'] },
    ],
  },
  {
    key: 'coverage', name: 'Coverage',
    tag: 'Independent newsletters, podcasts, and bodies tracking the space.',
    sections: [
      { name: 'Media & Publications', cats: ['Newsletter / Intelligence', 'Research / Intelligence', 'Podcast / Media', 'Industry Body / Media', 'Resource Hub'] },
    ],
  },
];

// ──────────────────────────────────────────────────────────────────────────
// Hooks + helpers
// ──────────────────────────────────────────────────────────────────────────
function useIsMobile(breakpoint = 720): boolean {
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia(`(max-width: ${breakpoint}px)`).matches;
  });
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint}px)`);
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [breakpoint]);
  return isMobile;
}
function getHost(url?: string): string {
  if (!url) return '';
  try {
    const u = new URL(url.startsWith('http') ? url : 'https://' + url);
    return u.hostname.replace(/^www\./, '');
  } catch { return ''; }
}
function getTwitterHandle(url?: string): string {
  if (!url) return '';
  const m = url.match(/(?:twitter|x)\.com\/([A-Za-z0-9_]+)/i);
  return m ? m[1] : '';
}
function initials(name: string): string {
  if (!name) return '?';
  const cleaned = name.replace(/[^A-Za-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return name.slice(0, 2).toUpperCase();
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

// ──────────────────────────────────────────────────────────────────────────
// Logo — favicon ladder with initials fallback
// ──────────────────────────────────────────────────────────────────────────
const MIN_RES = 30;
function Logo({ website, name, twitter, image }: { website?: string; name: string; twitter?: string; image?: string }) {
  const host = getHost(website) || getHost(twitter);
  const handle = getTwitterHandle(twitter);
  const sources = useMemo(() => {
    const list: string[] = [];
    // Explicit logo wins — for companies whose domain favicon resolves to a
    // blank globe (Google s2 returns HTTP 200, so the fallback chain never
    // fires). Set `image` in fx-directory.json to override.
    if (image) list.push(image);
    if (host)   list.push(`https://www.google.com/s2/favicons?domain=${host}&sz=256`);
    if (handle) list.push(`https://unavatar.io/twitter/${handle}?fallback=false`);
    if (host)   list.push(`https://icons.duckduckgo.com/ip3/${host}.ico`);
    if (host)   list.push(`https://www.google.com/s2/favicons?domain=${host}&sz=64`);
    return list;
  }, [host, handle, image]);
  const [idx, setIdx] = useState(0);
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);
  useEffect(() => { setIdx(0); setFailed(false); }, [host, handle]);
  useEffect(() => {
    const img = imgRef.current; if (!img) return;
    const check = () => {
      if (img.naturalWidth === 0) return;
      if (img.naturalWidth < MIN_RES) {
        if (idx + 1 < sources.length) setIdx(idx + 1); else setFailed(true);
      }
    };
    if (img.complete) check();
    else img.addEventListener('load', check, { once: true });
    return () => img.removeEventListener('load', check);
  }, [idx, sources]);
  if (sources.length === 0 || failed || idx >= sources.length) {
    return <span className="initials">{initials(name)}</span>;
  }
  return (
    <img
      ref={imgRef}
      key={idx}
      src={sources[idx]}
      alt={name}
      onError={() => {
        if (idx + 1 < sources.length) setIdx(idx + 1); else setFailed(true);
      }}
      draggable={false}
    />
  );
}

// ──────────────────────────────────────────────────────────────────────────
// HoverPreview — desktop popover + mobile bottom sheet
// ──────────────────────────────────────────────────────────────────────────
// The desktop popover needs to cancel the parent's hide-grace-timer while
// the mouse is over it; otherwise moving from tile → popover triggers
// onTileLeave's 250ms timeout and the popover dies before the user can
// click a link. onHoverEnter/onHoverLeave do that bridging.
function HoverPreview({ target, onClose, onHoverEnter, onHoverLeave }: {
  target: HoverTarget;
  onClose: () => void;
  onHoverEnter?: () => void;
  onHoverLeave?: () => void;
}) {
  const isMobile = useIsMobile();
  return isMobile
    ? <BottomSheet target={target} onClose={onClose}/>
    : <DesktopPopover target={target} onClose={onClose} onHoverEnter={onHoverEnter} onHoverLeave={onHoverLeave}/>;
}

function DesktopPopover({ target, onClose, onHoverEnter, onHoverLeave }: {
  target: HoverTarget;
  onClose: () => void;
  onHoverEnter?: () => void;
  onHoverLeave?: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; arrow: 'top' | 'bottom'; arrowOffset: number } | null>(null);
  useLayoutEffect(() => {
    if (!target || !ref.current) return;
    const el = ref.current;
    const card = el.getBoundingClientRect();
    const vw = window.innerWidth, vh = window.innerHeight;
    const a = target.anchorEl.getBoundingClientRect();
    const gap = 10;
    let left = a.left + a.width / 2 - card.width / 2;
    let top = a.bottom + gap;
    let arrow: 'top' | 'bottom' = 'top';
    if (top + card.height > vh - 20) { top = a.top - card.height - gap; arrow = 'bottom'; }
    const minLeft = 12, maxLeft = vw - card.width - 12;
    const cx = a.left + a.width / 2;
    let arrowOffset = cx - left;
    if (left < minLeft) { left = minLeft; arrowOffset = cx - left; }
    if (left > maxLeft) { left = maxLeft; arrowOffset = cx - left; }
    arrowOffset = Math.max(20, Math.min(card.width - 20, arrowOffset));
    setPos({ left, top, arrow, arrowOffset });
  }, [target]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    const onDocClick = (e: MouseEvent) => {
      if (!ref.current || ref.current.contains(e.target as Node)) return;
      if (target.anchorEl && target.anchorEl.contains(e.target as Node)) return;
      onClose();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDocClick);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDocClick); };
  }, [target, onClose]);
  const c = target.company;
  const sm = sectionMeta(c.section);
  return (
    <div ref={ref} className={`preview-popover ${pos?.arrow === 'bottom' ? 'arrow-bottom' : 'arrow-top'}`}
         style={pos ? { left: pos.left, top: pos.top, '--arrow-offset': `${pos.arrowOffset}px` } as React.CSSProperties : { visibility: 'hidden' }}
         onMouseEnter={() => onHoverEnter?.()}
         onMouseLeave={() => onHoverLeave?.()}>
      <div className="popover-head">
        <div className="popover-logo"><Logo website={c.website} twitter={c.twitter} name={c.name} image={c.image}/></div>
        <div className="popover-title">
          <div className="popover-name">{c.name}</div>
          <div className="popover-section" style={{ color: sm.accent }}>{c.section}{c.category ? ' · ' + c.category : ''}</div>
        </div>
        <button className="popover-close" onClick={onClose} aria-label="Close">×</button>
      </div>
      {c.tagline && <div className="popover-tagline">{c.tagline}</div>}
      {c.description && <div className="popover-desc">{c.description}</div>}
      <div className="popover-meta">
        {c.stage && <div><span>Stage</span><b>{c.stage}</b></div>}
        {c.funding && <div><span>Funding</span><b>{c.funding}</b></div>}
        {c.founded && <div><span>Founded</span><b>{c.founded}</b></div>}
        {c.chains && <div><span>Chains</span><b>{c.chains}</b></div>}
        {c.investors && <div><span>Investors</span><b>{c.investors}</b></div>}
      </div>
      <div className="popover-links">
        {c.website && <a href={c.website} target="_blank" rel="noreferrer">Website ↗</a>}
        {c.twitter && <a href={c.twitter} target="_blank" rel="noreferrer">X ↗</a>}
        {c.linkedin && <a href={c.linkedin} target="_blank" rel="noreferrer">LinkedIn ↗</a>}
      </div>
    </div>
  );
}

function BottomSheet({ target, onClose }: { target: HoverTarget; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  const c = target.company;
  const sm = sectionMeta(c.section);
  return (
    <>
      <div className="sheet-backdrop" onClick={onClose}/>
      <div className="bottom-sheet">
        <div className="sheet-handle"/>
        <div className="sheet-head">
          <div className="sheet-logo"><Logo website={c.website} twitter={c.twitter} name={c.name} image={c.image}/></div>
          <div className="sheet-title">
            <div className="sheet-name">{c.name}</div>
            <div className="sheet-section" style={{ color: sm.accent }}>{c.section}{c.category ? ' · ' + c.category : ''}</div>
          </div>
        </div>
        {c.tagline && <div className="sheet-tagline">{c.tagline}</div>}
        {c.description && <div className="sheet-desc">{c.description}</div>}
        <div className="sheet-meta">
          {c.stage && <div><span>Stage</span><b>{c.stage}</b></div>}
          {c.funding && <div><span>Funding</span><b>{c.funding}</b></div>}
          {c.founded && <div><span>Founded</span><b>{c.founded}</b></div>}
        </div>
        <div className="sheet-links">
          {c.website && <a href={c.website} target="_blank" rel="noreferrer">Website ↗</a>}
          {c.twitter && <a href={c.twitter} target="_blank" rel="noreferrer">X ↗</a>}
          {c.linkedin && <a href={c.linkedin} target="_blank" rel="noreferrer">LinkedIn ↗</a>}
        </div>
      </div>
    </>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Tile (used in both desktop StackMap + mobile horizontal scroll)
// ──────────────────────────────────────────────────────────────────────────
function Tile({ company, isSelected, isDim, isMatchStrong, onHover, onLeave, onClick }: {
  company: Company;
  isSelected: boolean;
  isDim: boolean;
  isMatchStrong: boolean;
  onHover: (c: Company, anchor: HTMLElement) => void;
  onLeave: () => void;
  onClick: (c: Company, anchor: HTMLElement) => void;
}) {
  const cls = ['tile', isSelected ? 'selected' : '', isDim ? 'dim' : '', isMatchStrong ? 'match-strong' : ''].filter(Boolean).join(' ');
  return (
    <div className={cls}
         onMouseEnter={(e) => onHover(company, e.currentTarget)}
         onMouseLeave={() => onLeave()}
         onClick={(e) => onClick(company, e.currentTarget)}
         title={company.name}>
      <div className="tile-logo"><Logo website={company.website} twitter={company.twitter} name={company.name} image={company.image}/></div>
      <div className="tile-name">{company.name}</div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Desktop StackMap — Group → Section → Category → Tile grid
// ──────────────────────────────────────────────────────────────────────────
function orderCategories(items: Company[], knownOrder: string[]): string[] {
  const present = new Set(items.map(c => c.category || 'Uncategorised'));
  const ordered = knownOrder.filter(c => present.has(c));
  for (const c of present) if (!ordered.includes(c)) ordered.push(c);
  return ordered;
}

function CategoryRow({ name, items, filteredNames, hasFilter, q, selectedName, onTileHover, onTileLeave, onTileClick }: {
  name: string; items: Company[]; filteredNames: Set<string>; hasFilter: boolean; q: string; selectedName: string | null;
  onTileHover: (c: Company, a: HTMLElement) => void; onTileLeave: () => void; onTileClick: (c: Company, a: HTMLElement) => void;
}) {
  const QQ = q.trim().toLowerCase();
  const matched = items.filter(c => filteredNames.has(c.name)).length;
  const ordered = hasFilter || QQ
    ? [...items].sort((a, b) => {
        const am = filteredNames.has(a.name) ? 0 : 1;
        const bm = filteredNames.has(b.name) ? 0 : 1;
        if (am !== bm) return am - bm;
        return a.name.localeCompare(b.name);
      })
    : [...items].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="category-row">
      <div className="category-head">
        <span className="category-name">{name}</span>
        <span className="category-line"></span>
        <span className="category-count">{hasFilter ? `${matched}/${items.length}` : items.length}</span>
      </div>
      <div className="tile-grid">
        {ordered.map(c => {
          const isSel = selectedName === c.name;
          const isMatch = filteredNames.has(c.name);
          const isDim = hasFilter && !isMatch;
          const isStrong = !!QQ && (
            c.name.toLowerCase().includes(QQ) ||
            (c.tagline || '').toLowerCase().includes(QQ)
          );
          return (
            <Tile key={c.name} company={c} isSelected={isSel} isDim={isDim} isMatchStrong={isStrong}
                  onHover={onTileHover} onLeave={onTileLeave} onClick={onTileClick}/>
          );
        })}
      </div>
    </div>
  );
}

function StackMap({ allCompanies, filtered, q, selectedName, onTileHover, onTileLeave, onTileClick }: {
  allCompanies: Company[]; filtered: Company[]; q: string; selectedName: string | null;
  onTileHover: (c: Company, a: HTMLElement) => void; onTileLeave: () => void; onTileClick: (c: Company, a: HTMLElement) => void;
}) {
  const grouped = useMemo(() => {
    const m: Record<string, Company[]> = {};
    for (const c of allCompanies) { (m[c.section] ||= []).push(c); }
    for (const k of Object.keys(m)) m[k].sort((a, b) => a.name.localeCompare(b.name));
    return m;
  }, [allCompanies]);
  const filteredNames = useMemo(() => new Set(filtered.map(c => c.name)), [filtered]);
  const hasFilter = filtered.length !== allCompanies.length;

  if (filtered.length === 0) {
    return <div className="empty"><div className="big">No matches</div><div className="sm">Try clearing your filters or search query.</div></div>;
  }
  return (
    <div className="stack-map">
      {GROUPS.map(group => {
        const sections = group.sections.map(s => {
          const items = grouped[s.name] || [];
          return { name: s.name, items, cats: orderCategories(items, s.cats) };
        });
        const totalInGroup = sections.reduce((a, s) => a + s.items.length, 0);
        const matchesInGroup = sections.reduce((a, s) => a + s.items.filter(c => filteredNames.has(c.name)).length, 0);
        if (hasFilter && matchesInGroup === 0) return null;
        return (
          <section key={group.key} className="group">
            <header className="group-head">
              <div className="group-num">{group.name.toUpperCase()}</div>
              <h2 className="group-title">{group.tag}</h2>
              <div className="group-meta">
                <span className="num">{totalInGroup}</span>
                <span className="lbl">companies</span>
                {hasFilter && matchesInGroup !== totalInGroup && (
                  <span className="match-pill">{matchesInGroup} match{matchesInGroup === 1 ? '' : 'es'}</span>
                )}
              </div>
            </header>
            <div className="group-body">
              {sections.map(s => {
                const sm = sectionMeta(s.name);
                const sectionMatched = s.items.filter(c => filteredNames.has(c.name)).length;
                if (hasFilter && sectionMatched === 0) return null;
                return (
                  <div key={s.name}
                       id={'sec-panel-' + s.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}
                       className="section-block">
                    <div className="section-block-head" style={{ borderLeftColor: sm.accent }}>
                      <div className="section-block-name">
                        <span className="swatch" style={{ background: sm.accent }}></span>
                        {s.name.replace(' (fxonchain.org)', '')}
                      </div>
                      <div className="section-block-count">{hasFilter ? `${sectionMatched}/${s.items.length}` : s.items.length}</div>
                    </div>
                    <div className="category-list">
                      {s.cats.map(cat => {
                        const catItems = s.items.filter(c => (c.category || 'Uncategorised') === cat);
                        const catMatched = catItems.filter(c => filteredNames.has(c.name)).length;
                        if (hasFilter && catMatched === 0) return null;
                        return <CategoryRow key={cat} name={cat} items={catItems} filteredNames={filteredNames}
                                            hasFilter={hasFilter} q={q} selectedName={selectedName}
                                            onTileHover={onTileHover} onTileLeave={onTileLeave} onTileClick={onTileClick}/>;
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Mobile map — horizontal scroll rows per category
// ──────────────────────────────────────────────────────────────────────────
function MobileMap({ allCompanies, filtered, q, selectedName, onTileClick }: {
  allCompanies: Company[]; filtered: Company[]; q: string; selectedName: string | null;
  onTileClick: (c: Company, a: HTMLElement) => void;
}) {
  const grouped = useMemo(() => {
    const m: Record<string, Company[]> = {};
    for (const c of allCompanies) { (m[c.section] ||= []).push(c); }
    for (const k of Object.keys(m)) m[k].sort((a, b) => a.name.localeCompare(b.name));
    return m;
  }, [allCompanies]);
  const filteredNames = useMemo(() => new Set(filtered.map(c => c.name)), [filtered]);
  const hasFilter = filtered.length !== allCompanies.length;
  if (filtered.length === 0) {
    return <div className="empty"><div className="big">No matches</div><div className="sm">Try clearing your search.</div></div>;
  }
  return (
    <div className="mm">
      {GROUPS.map(group => {
        const sections = group.sections.map(s => ({ ...s, items: grouped[s.name] || [] }));
        const totalInGroup = sections.reduce((a, s) => a + s.items.length, 0);
        const matchesInGroup = sections.reduce((a, s) => a + s.items.filter(c => filteredNames.has(c.name)).length, 0);
        if (hasFilter && matchesInGroup === 0) return null;
        return (
          <section key={group.key} className="mm-group">
            <header className="mm-group-head">
              <div className="mm-group-num">{group.name.toUpperCase()}</div>
              <div className="mm-group-meta">{totalInGroup}</div>
            </header>
            <div className="mm-group-title">{group.tag}</div>
            {sections.map(s => {
              const sm = sectionMeta(s.name);
              const sectionItems = s.items;
              const sectionMatched = sectionItems.filter(c => filteredNames.has(c.name)).length;
              if (hasFilter && sectionMatched === 0) return null;
              return (
                <div key={s.name} id={'mm-sec-' + s.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()} className="mm-section">
                  <div className="mm-section-head" style={{ borderLeftColor: sm.accent }}>
                    <span className="swatch" style={{ background: sm.accent }}/>{s.name}
                    <span className="mm-section-count">{hasFilter ? `${sectionMatched}/${sectionItems.length}` : sectionItems.length}</span>
                  </div>
                  {orderCategories(sectionItems, s.cats).map(cat => {
                    const items = sectionItems.filter(c => (c.category || 'Uncategorised') === cat);
                    const catMatched = items.filter(c => filteredNames.has(c.name)).length;
                    if (hasFilter && catMatched === 0) return null;
                    return (
                      <div key={cat} className="mm-cat">
                        <div className="mm-cat-head">
                          <span className="mm-cat-name">{cat}</span>
                          <span className="mm-cat-count">{hasFilter ? `${catMatched}/${items.length}` : items.length}</span>
                        </div>
                        <div className="mm-rail">
                          {items.map(c => {
                            const isSel = selectedName === c.name;
                            const isMatch = filteredNames.has(c.name);
                            const isDim = hasFilter && !isMatch;
                            return (
                              <div key={c.name}
                                   className={`mm-tile ${isSel ? 'selected' : ''} ${isDim ? 'dim' : ''}`}
                                   onClick={(e) => onTileClick(c, e.currentTarget)}>
                                <div className="mm-tile-logo"><Logo website={c.website} twitter={c.twitter} name={c.name} image={c.image}/></div>
                                <div className="mm-tile-name">{c.name}</div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// Page
// ──────────────────────────────────────────────────────────────────────────
export default function FxDirectory() {
  useEffect(() => {
    updateSEO({
      title: 'FX Directory — Stablecoin Ecosystem Companies | Stablecoin Intelligence',
      description: 'Directory of 300+ companies building stablecoin infrastructure: issuers, on/off-ramps, orchestration, liquidity, wallets, FX protocols, and media.',
      keywords: 'stablecoin ecosystem, stablecoin companies, fx infrastructure, on-ramp, off-ramp, orchestration, stablecoin issuers',
      url: 'https://example.com/fx-directory',
      type: 'website',
    });
  }, []);

  const [data, setData] = useState<DirectoryData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    fetch('/fx-directory.json')
      .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((d: DirectoryData) => setData(d))
      .catch(err => setLoadError((err as Error).message));
  }, []);

  const allCompanies: Company[] = useMemo(() => {
    if (!data) return [];
    const arr: Company[] = [...data.companies];
    for (const m of data.media || []) {
      arr.push({
        name: m.name, section: 'Media & Publications', category: m.type || 'Newsletter / Intelligence',
        tagline: m.tagline || '', description: m.description || '',
        website: m.website || '', twitter: m.twitter || '', linkedin: m.linkedin || '',
        founded: m.founded || '',
      });
    }
    const seen = new Set<string>();
    return arr.filter(c => {
      const key = `${c.name}|${c.section}|${c.category}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [data]);

  const sectionCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of allCompanies) m[c.section] = (m[c.section] || 0) + 1;
    return m;
  }, [allCompanies]);

  const [q, setQ] = useState('');
  const [activeSections, setActiveSections] = useState<Set<string>>(new Set());
  const [preview, setPreview] = useState<HoverTarget | null>(null);
  const [submitOpen, setSubmitOpen] = useState(false);
  const hideTimer = useRef<number | null>(null);
  const isMobile = useIsMobile();

  const filtered = useMemo(() => {
    const Q = q.trim().toLowerCase();
    return allCompanies.filter(c => {
      if (activeSections.size > 0 && !activeSections.has(c.section)) return false;
      if (!Q) return true;
      const hay = [c.name, c.tagline, c.description, c.category, c.section].join(' ').toLowerCase();
      return hay.includes(Q);
    });
  }, [allCompanies, q, activeSections]);

  function toggleSection(s: string) {
    const next = new Set(activeSections);
    if (next.has(s)) next.delete(s); else next.add(s);
    setActiveSections(next);
  }

  // Hover handlers — debounce so the preview doesn't flicker as the mouse moves between tiles
  function onTileHover(c: Company, anchorEl: HTMLElement) {
    if (isMobile) return; // mobile only shows on tap
    if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; }
    setPreview({ company: c, anchorEl });
  }
  function onTileLeave() {
    if (isMobile) return;
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      setPreview(prev => prev && !prev.pinned ? null : prev);
    }, 250);
  }
  function onTileClick(c: Company, anchorEl: HTMLElement) {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    setPreview({ company: c, anchorEl, pinned: true });
  }

  return (
    <div className="min-h-screen bg-white">
      <Header/>
      <StablecoinTicker/>
      <BreakingNewsTicker/>
      <div className="fxdir-root pt-[53px]">
        {/* Hero */}
        <section className="hero">
          <div className="hero-pill"><span className="dot"></span><span>FX Directory</span></div>
          <h1>The stablecoin ecosystem <span className="green">in one place.</span></h1>
          <p className="lede">
            <strong>{allCompanies.length}</strong> companies across <strong>{Object.keys(sectionCounts).length}</strong> sections.
            Issuers, on/off-ramps, orchestration, liquidity, wallets, FX protocols, and the media tracking it all.
          </p>
          <div className="hero-stats">
            {SECTION_ORDER.map(s => sectionCounts[s] ? (
              <div key={s} className="hero-stat">
                <span className="num">{sectionCounts[s]}</span>
                <span className="lbl" style={{ color: SECTION_ACCENT[s] || '#888' }}>{SECTION_SHORT[s] || s}</span>
              </div>
            ) : null)}
          </div>
          <button className="hero-cta" onClick={() => setSubmitOpen(true)}>
            <Plus className="w-4 h-4"/>
            <span>Add your company</span>
          </button>
        </section>

        {/* Toolbar — search + section chips */}
        <div className="toolbar">
          <div className="toolbar-inner">
            <div className="search">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
              </svg>
              <input type="text" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search companies" placeholder="Search companies..."/>
              {q && <button className="clear-x" onClick={() => setQ('')} aria-label="Clear">×</button>}
            </div>
            <div className="chips">
              {SECTION_ORDER.map(s => sectionCounts[s] ? (
                <button key={s} className={`chip ${activeSections.has(s) ? 'active' : ''}`} onClick={() => toggleSection(s)}>
                  <span className="swatch" style={{ background: SECTION_ACCENT[s] || '#888' }}/>
                  <span>{SECTION_SHORT[s] || s}</span>
                  <span className="n">{sectionCounts[s]}</span>
                </button>
              ) : null)}
              {activeSections.size > 0 && (
                <button className="chip" onClick={() => setActiveSections(new Set())}>Clear</button>
              )}
            </div>
          </div>
        </div>

        {/* Body */}
        {loadError ? (
          <div className="empty"><div className="big">Failed to load directory</div><div className="sm">{loadError}</div></div>
        ) : !data ? (
          <div className="empty"><div className="big">Loading...</div></div>
        ) : isMobile ? (
          <MobileMap allCompanies={allCompanies} filtered={filtered} q={q}
                     selectedName={preview?.company.name ?? null} onTileClick={onTileClick}/>
        ) : (
          <StackMap allCompanies={allCompanies} filtered={filtered} q={q}
                    selectedName={preview?.company.name ?? null}
                    onTileHover={onTileHover} onTileLeave={onTileLeave} onTileClick={onTileClick}/>
        )}

        {preview && (
          <HoverPreview
            target={preview}
            onClose={() => setPreview(null)}
            onHoverEnter={() => { if (hideTimer.current) { clearTimeout(hideTimer.current); hideTimer.current = null; } }}
            onHoverLeave={onTileLeave}
          />
        )}

        {/* Bottom spacing so the mobile floating-pill nav doesn't cover content */}
        <div className="h-24"/>
      </div>

      {/* "Add your company" submission modal */}
      <SubmitCompanyModal open={submitOpen} onOpenChange={setSubmitOpen}/>

      {/* FOOTER — same chrome as News / Stablecoins pages. Lives outside
          `.fxdir-root` so the dark footer is not contained by the directory's
          scoped white-background tokens. */}
      <footer className="bg-gray-900 text-white py-12 px-6">
        <div className="">
          <Link href="/">
            <img src="/stablecoinintel-logo-white.webp" alt="Stablecoin Intelligence - Stablecoin Intelligence Platform" className="h-8 mb-6" />
          </Link>
          <p className="text-gray-400 text-sm mb-6">
            Stablecoin market intelligence. Real-time data, breaking news, and expert analysis.
          </p>
          <div className="flex gap-6 text-sm mb-8">
            <Link href="/stablecoins" className="text-gray-400 hover:text-[#00D26A] transition">
              Stablecoins
            </Link>
            <Link href="/news" className="text-gray-400 hover:text-[#00D26A] transition">
              News
            </Link>
            <Link href="/knowledge-center" className="text-gray-400 hover:text-[#00D26A] transition">
              Knowledge Center
            </Link>
          </div>
          <div className="flex items-center justify-between border-t border-white/10 pt-6">
            <p className="text-gray-500 text-xs">
              © 2026 Stablecoin Intelligence. All rights reserved.
            </p>
            <div className="flex gap-4">
              <a href="https://x.com/yourhandle" target="_blank" rel="noopener noreferrer" className="text-gray-400 hover:text-[#00D26A] transition">
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
