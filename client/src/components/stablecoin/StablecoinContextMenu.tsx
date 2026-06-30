import { useEffect, useRef } from 'react';
import { Link } from 'wouter';
import { Eye, Star, GitCompare, Copy, Share2, ExternalLink } from 'lucide-react';

export type ContextMenuTarget = {
  id: string;
  ticker: string;
  slug: string;
  website?: string | null;
};

export function StablecoinContextMenu({
  open,
  target,
  x,
  y,
  watched,
  onClose,
  onToggleWatchlist,
  onCompare,
}: {
  open: boolean;
  target: ContextMenuTarget | null;
  x: number;
  y: number;
  watched: boolean;
  onClose: () => void;
  onToggleWatchlist: (id: string) => void;
  onCompare: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('mousedown', onClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || !target) return null;

  const items = [
    {
      Icon: Eye,
      label: 'View detail',
      action: 'link' as const,
      href: `/stablecoins/${target.slug || target.ticker.toLowerCase()}`,
    },
    {
      Icon: Star,
      label: watched ? 'Remove from watchlist' : 'Add to watchlist',
      action: 'watchlist' as const,
    },
    { Icon: GitCompare, label: 'Compare', action: 'compare' as const },
    { Icon: Copy, label: 'Copy ticker', action: 'copy' as const },
    { Icon: Share2, label: 'Share link', action: 'share' as const },
    ...(target.website
      ? [{ Icon: ExternalLink, label: 'Open issuer site', action: 'website' as const }]
      : []),
  ];

  // Clamp position so menu stays inside viewport.
  const left = Math.min(x, window.innerWidth - 220);
  const top = Math.min(y, window.innerHeight - items.length * 36 - 16);

  return (
    <div
      ref={ref}
      role="menu"
      style={{ left, top }}
      className="fixed z-[100] w-52 border-2 border-black bg-white shadow-[4px_4px_0_0_rgba(0,0,0,1)]"
    >
      {items.map((it) => {
        if (it.action === 'link') {
          return (
            <Link
              key={it.label}
              href={it.href!}
              onClick={onClose}
              className="flex items-center gap-2 px-3 py-2 text-sm font-mono hover:bg-gray-100"
            >
              <it.Icon className="h-4 w-4" />
              {it.label}
            </Link>
          );
        }
        return (
          <button
            key={it.label}
            type="button"
            onClick={async () => {
              if (it.action === 'watchlist') {
                onToggleWatchlist(target.id);
              } else if (it.action === 'compare') {
                onCompare(target.id);
              } else if (it.action === 'copy') {
                try {
                  await navigator.clipboard.writeText(target.ticker);
                } catch {}
              } else if (it.action === 'share') {
                try {
                  await navigator.clipboard.writeText(
                    `${window.location.origin}/stablecoins/${target.slug || target.ticker.toLowerCase()}`,
                  );
                } catch {}
              } else if (it.action === 'website' && target.website) {
                window.open(target.website, '_blank', 'noopener,noreferrer');
              }
              onClose();
            }}
            className="w-full flex items-center gap-2 px-3 py-2 text-sm font-mono hover:bg-gray-100 text-left"
          >
            <it.Icon className="h-4 w-4" />
            {it.label}
          </button>
        );
      })}
    </div>
  );
}
