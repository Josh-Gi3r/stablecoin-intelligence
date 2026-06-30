import { useEffect, useRef, memo } from 'react';
import {
  createChart,
  AreaSeries,
  HistogramSeries,
  ColorType,
  LineStyle,
  type IChartApi,
} from 'lightweight-charts';

type Props = {
  /** Raw [timestamp_ms, value] pairs from the price-history API */
  data: [number, number][];
  series?: 'price' | 'mcap' | 'volume' | 'pegdev';
};

const PALETTE: Record<string, { line: string; top: string }> = {
  price:  { line: '#00D26A', top: 'rgba(0,210,106,0.15)' },
  mcap:   { line: '#3b82f6', top: 'rgba(59,130,246,0.13)' },
  volume: { line: '#f59e0b', top: 'rgba(245,158,11,0.13)' },
  pegdev: { line: '#ef4444', top: 'rgba(239,68,68,0.13)' },
};

function TvChart({ data, series = 'price' }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current || data.length === 0) return;

    const container = containerRef.current;
    const pal = PALETTE[series] ?? PALETTE.price;

    const chart: IChartApi = createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#6b7280',
        fontFamily: '"ui-monospace", "Cascadia Code", "Consolas", monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#f3f4f6' },
        horzLines: { color: '#f3f4f6' },
      },
      crosshair: {
        vertLine: { color: '#374151', width: 1, style: LineStyle.Dashed },
        horzLine: { color: '#374151', width: 1, style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.1, bottom: 0.1 },
      },
      timeScale: {
        borderVisible: false,
        fixLeftEdge: true,
        fixRightEdge: true,
        timeVisible: false,
      },
      handleScroll: false,
      handleScale: false,
    });

    // Convert ms timestamps → seconds, deduplicate
    const seen = new Set<number>();
    const pts = data
      .map(([ts, val]) => ({ time: Math.floor(ts / 1000), value: val }))
      .filter(p => {
        if (seen.has(p.time)) return false;
        seen.add(p.time);
        return true;
      })
      .sort((a, b) => a.time - b.time);

    if (series === 'volume') {
      const hist = chart.addSeries(HistogramSeries, {
        color: pal.line,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      hist.setData(pts as any);
    } else {
      const area = chart.addSeries(AreaSeries, {
        lineColor: pal.line,
        topColor: pal.top,
        bottomColor: 'transparent',
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        crosshairMarkerVisible: true,
        crosshairMarkerRadius: 4,
      });
      area.setData(pts as any);

      if (series === 'price') {
        area.createPriceLine({
          price: 1,
          color: '#9ca3af',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: '$1 peg',
        });
      }
      if (series === 'pegdev') {
        area.createPriceLine({
          price: 0,
          color: '#9ca3af',
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'parity',
        });
      }
    }

    chart.timeScale().fitContent();

    const ro = new ResizeObserver(() => {
      if (container) chart.resize(container.clientWidth, container.clientHeight);
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      chart.remove();
    };
  }, [data, series]);

  return <div ref={containerRef} className="w-full h-full" />;
}

export default memo(TvChart);
