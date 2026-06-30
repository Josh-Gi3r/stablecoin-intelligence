import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import type { TooltipProps } from 'recharts';

function PriceTooltip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload || payload.length === 0) return null;
  const value = payload[0]?.value;
  if (typeof value !== 'number') return null;
  return (
    <div
      className="border-2 border-black bg-white shadow-[3px_3px_0_0_rgba(0,0,0,1)]"
      style={{ fontFamily: 'monospace' }}
    >
      <div className="bg-black px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-white">
        {label}
      </div>
      <div className="flex items-baseline gap-2 px-3 py-2">
        <span className="text-[10px] font-bold uppercase tracking-widest text-black/60">Price</span>
        <span className="text-lg font-bold text-[#00A85B]">${value.toFixed(4)}</span>
      </div>
    </div>
  );
}

export type PriceChartDatum = { date: string; price: number };

export default function PriceChart({ data }: { data: PriceChartDatum[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
        <XAxis dataKey="date" stroke="#9ca3af" style={{ fontSize: '11px', fontFamily: 'monospace' }} />
        <YAxis
          domain={['dataMin - 0.001', 'dataMax + 0.001']}
          stroke="#9ca3af"
          style={{ fontSize: '11px', fontFamily: 'monospace' }}
          tickFormatter={(v) => `$${v.toFixed(4)}`}
        />
        <Tooltip
          content={<PriceTooltip />}
          cursor={{ stroke: '#0A0A0A', strokeWidth: 1.5, strokeDasharray: '4 3' }}
        />
        <Line type="monotone" dataKey="price" stroke="#00D26A" strokeWidth={2} dot={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
