import { useMemo } from 'react';
import { trpc } from '@/lib/trpc';
import { Shield, Zap, AlertTriangle, Award, Scale, Rocket, Handshake, ExternalLink } from 'lucide-react';

type EventType = 'launch' | 'license' | 'audit' | 'incident' | 'regulatory_action' | 'milestone' | 'partnership';
type Severity = 'critical' | 'high' | 'normal';

const EVENT_ICON: Record<EventType, typeof Shield> = {
  launch:            Rocket,
  license:           Shield,
  audit:             Award,
  incident:          AlertTriangle,
  regulatory_action: Scale,
  milestone:         Zap,
  partnership:       Handshake,
};

const EVENT_LABEL: Record<EventType, string> = {
  launch:            'Launch',
  license:           'License',
  audit:             'Audit',
  incident:          'Incident',
  regulatory_action: 'Regulatory',
  milestone:         'Milestone',
  partnership:       'Partnership',
};

const SEVERITY_COLORS: Record<Severity, { dot: string; bg: string; text: string; badge: string }> = {
  critical: { dot: 'bg-red-500', bg: 'bg-red-50', text: 'text-red-700', badge: 'bg-red-100 text-red-700 border-red-200' },
  high:     { dot: 'bg-amber-400', bg: 'bg-amber-50', text: 'text-amber-700', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  normal:   { dot: 'bg-gray-300', bg: 'bg-white', text: 'text-gray-700', badge: 'bg-gray-100 text-gray-600 border-gray-200' },
};

function fmtDate(d: string): string {
  const [y, m] = d.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return `${months[parseInt(m) - 1]} ${y}`;
}

type Props = { ticker: string };

export function RegulatoryTimeline({ ticker }: Props) {
  const { data: events, isLoading } = trpc.coinEvents.getByTicker.useQuery(
    { ticker },
    { staleTime: 30 * 60 * 1000 }
  );

  const sorted = useMemo(
    () => (events ?? []).slice().sort((a: any, b: any) => b.eventDate.localeCompare(a.eventDate)),
    [events]
  );

  if (isLoading) {
    return (
      <div className="mb-8 border-2 border-black bg-white p-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
        <h2 className="font-mono text-2xl font-bold uppercase mb-6">Timeline</h2>
        <div className="space-y-3">
          {[1,2,3].map(i => (
            <div key={i} className="h-16 bg-gray-100 animate-pulse rounded" />
          ))}
        </div>
      </div>
    );
  }

  if (!sorted.length) return null;

  return (
    <div className="mb-8 border-2 border-black bg-white p-4 sm:p-8 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
      <h2 className="font-mono text-2xl font-bold uppercase mb-6 flex items-center gap-2">
        <Scale size={20} />
        Timeline
      </h2>

      <div className="relative">
        {/* Vertical line */}
        <div className="absolute left-[11px] top-2 bottom-2 w-[2px] bg-gray-200" />

        <ol className="space-y-5 pl-8">
          {sorted.map((evt: any) => {
            const type = evt.eventType as EventType;
            const sev = (evt.severity ?? 'normal') as Severity;
            const colors = SEVERITY_COLORS[sev];
            const Icon = EVENT_ICON[type] ?? Zap;

            return (
              <li key={evt.id ?? `${evt.ticker}-${evt.eventDate}`} className="relative">
                {/* Timeline dot */}
                <span className={`absolute -left-8 top-1 w-6 h-6 rounded-full border-2 border-white ${colors.dot} flex items-center justify-center shadow-sm`}>
                  <Icon size={11} className="text-white" />
                </span>

                <div className={`border border-gray-100 p-3 sm:p-4 ${colors.bg} hover:border-gray-300 transition`}>
                  <div className="flex items-start justify-between gap-3 flex-wrap mb-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 border ${colors.badge}`}>
                        {EVENT_LABEL[type] ?? type}
                      </span>
                      {sev === 'critical' && (
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-red-500 text-white">
                          Critical
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-xs text-gray-400 whitespace-nowrap">
                      {fmtDate(evt.eventDate)}
                    </span>
                  </div>

                  <p className="font-semibold text-sm text-gray-900 mb-1 leading-snug">
                    {evt.title}
                  </p>

                  {evt.description && (
                    <p className="text-xs text-gray-600 leading-relaxed">
                      {evt.description}
                    </p>
                  )}

                  {evt.sourceUrl && (
                    <a
                      href={evt.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1 text-xs text-[#00D26A] hover:underline"
                    >
                      <ExternalLink size={10} />
                      Source
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
