import { useEffect, useState, useMemo } from 'react';
import { useLocation } from 'wouter';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import { Newspaper, BookOpen, TrendingUp, BarChart3, Shield } from 'lucide-react';
import { trpc } from '@/lib/trpc';
import { StablecoinLogo } from './StablecoinLogo';

const QUICK_LINKS = [
  { href: '/market',     label: 'Market Intelligence', icon: BarChart3 },
  { href: '/stablecoins', label: 'Stablecoin Directory', icon: TrendingUp },
  { href: '/safety',     label: 'Safety Leaderboard',  icon: Shield },
  { href: '/flow',       label: 'Issuance Flow',        icon: BarChart3 },
];

export function SearchModal() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [, setLocation] = useLocation();

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setOpen(o => !o);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  // Coins — only query when user has typed ≥2 chars
  const { data: coinResults } = trpc.stablecoins.getAll.useQuery(
    { search: query },
    { enabled: query.trim().length >= 2, staleTime: 15_000 }
  );

  // Articles + Glossary — always loaded (small payloads, already cached)
  const { data: articles } = trpc.articles.getList.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });
  const { data: glossaryTerms } = trpc.glossary.getAll.useQuery(undefined, {
    staleTime: 30 * 60 * 1000,
  });

  const q = query.toLowerCase().trim();

  const filteredArticles = useMemo(() => {
    if (!articles) return [];
    if (!q) return articles.slice(0, 3);
    return articles
      .filter((a: any) =>
        (a.title ?? '').toLowerCase().includes(q) ||
        (a.excerpt ?? '').toLowerCase().includes(q) ||
        (a.summary ?? '').toLowerCase().includes(q)
      )
      .slice(0, 4);
  }, [articles, q]);

  const filteredGlossary = useMemo(() => {
    if (!glossaryTerms || !q) return [];
    return (glossaryTerms as any[])
      .filter((t: any) =>
        (t.term ?? '').toLowerCase().includes(q) ||
        (t.definition ?? '').toLowerCase().includes(q)
      )
      .slice(0, 3);
  }, [glossaryTerms, q]);

  const topCoins = (coinResults as any[] | undefined)?.slice(0, 7) ?? [];

  function navigate(href: string) {
    setOpen(false);
    setQuery('');
    setLocation(href);
  }

  const showQuickLinks = !q;

  return (
    <CommandDialog
      open={open}
      onOpenChange={(v) => { setOpen(v); if (!v) setQuery(''); }}
      title="Search Stablecoin Intelligence"
      description="Search stablecoins, news, and knowledge"
      className="border-2 border-black rounded-none shadow-[6px_6px_0px_0px_rgba(0,0,0,1)] max-w-xl"
      showCloseButton={false}
    >
      <CommandInput
        placeholder="Search stablecoins, news, knowledge… (⌘K)"
        value={query}
        onValueChange={setQuery}
        className="font-mono"
      />
      <CommandList className="max-h-[420px]">
        {showQuickLinks ? (
          <>
            <CommandGroup heading="Quick links">
              {QUICK_LINKS.map(link => (
                <CommandItem
                  key={link.href}
                  value={`quick-${link.href}`}
                  onSelect={() => navigate(link.href)}
                  className="cursor-pointer flex items-center gap-2"
                >
                  <link.icon className="w-4 h-4 text-gray-400 shrink-0" />
                  {link.label}
                </CommandItem>
              ))}
            </CommandGroup>
            {filteredArticles.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Recent news">
                  {filteredArticles.map((a: any) => (
                    <CommandItem
                      key={a.slug}
                      value={`article-${a.slug}`}
                      onSelect={() => navigate(`/news/${a.slug}`)}
                      className="cursor-pointer"
                    >
                      <Newspaper className="w-4 h-4 text-gray-400 shrink-0" />
                      <span className="truncate">{a.title}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </>
        ) : (
          <>
            <CommandEmpty className="py-8 font-mono text-sm text-gray-400">
              No results for "{query}"
            </CommandEmpty>

            {topCoins.length > 0 && (
              <CommandGroup heading="Stablecoins">
                {topCoins.map((coin: any) => (
                  <CommandItem
                    key={coin.ticker}
                    value={`coin-${coin.ticker}-${coin.name}`}
                    onSelect={() => navigate(`/stablecoins/${coin.ticker.toLowerCase()}`)}
                    className="cursor-pointer flex items-center gap-3"
                  >
                    <StablecoinLogo ticker={coin.ticker} name={coin.name} imageUrl={coin.imageUrl ?? null} size="sm" />
                    <span className="font-semibold text-sm">{coin.name}</span>
                    <span className="font-mono text-xs text-gray-400">{coin.ticker}</span>
                    {coin.marketCap && (
                      <CommandShortcut>
                        ${(coin.marketCap / 1e9).toFixed(1)}B
                      </CommandShortcut>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {filteredArticles.length > 0 && (
              <>
                {topCoins.length > 0 && <CommandSeparator />}
                <CommandGroup heading="News">
                  {filteredArticles.map((a: any) => (
                    <CommandItem
                      key={a.slug}
                      value={`article-${a.slug}`}
                      onSelect={() => navigate(`/news/${a.slug}`)}
                      className="cursor-pointer flex items-center gap-2"
                    >
                      <Newspaper className="w-4 h-4 text-gray-400 shrink-0" />
                      <span className="truncate text-sm">{a.title}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}

            {filteredGlossary.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup heading="Knowledge">
                  {filteredGlossary.map((t: any) => (
                    <CommandItem
                      key={t.slug}
                      value={`glossary-${t.slug}`}
                      onSelect={() => navigate(`/knowledge/glossary/${t.slug}`)}
                      className="cursor-pointer flex items-center gap-2"
                    >
                      <BookOpen className="w-4 h-4 text-gray-400 shrink-0" />
                      <span className="truncate text-sm">{t.term}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
