import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { useCountUp } from '../hooks/useCountUp.js';
import { formatINR } from '../lib/format.js';

// Phones: one stat per row (label left, value right) so nothing is squeezed to ~80px.
// sm and up: three columns with the label above the value.
function Readout({ label, children, sub }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2.5 sm:block sm:px-4 sm:py-0 sm:first:pl-0 sm:last:pr-0">
      <div className="text-sm text-dim sm:text-xs">{label}</div>
      <div className="font-display text-lg font-semibold tabular-nums sm:mt-1 sm:truncate sm:text-xl">{children}</div>
      {sub && <div className="hidden truncate text-xs text-dim sm:block">{sub}</div>}
    </div>
  );
}

/** The one loud element: glowing spend ring + the numbers that explain it. */
// animate=false while a sync is streaming in new data, so the ring doesn't re-sweep every second.
export default function Hero({ data, total, count, loading, animate = true, label = 'Total spend', emptyText = 'No spend in this selection' }) {
  const shownTotal = useCountUp(total);
  const top = data[0];

  return (
    <section aria-label="Spending overview" className="panel grid gap-8 p-5 sm:p-8 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-center lg:gap-12">
      {/* ---- ring ---- */}
      <div className="relative mx-auto aspect-square w-full max-w-[300px]">
        <div aria-hidden className="absolute -inset-3 rounded-full border border-edge" />
        <div aria-hidden className="absolute -inset-6 rounded-full border border-dashed border-edge opacity-50" />
        {loading ? (
          <div className="skeleton h-full w-full !rounded-full" />
        ) : data.length === 0 ? (
          <div className="grid h-full place-items-center rounded-full border border-edge p-10 text-center text-sm text-dim">
            {emptyText}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey="total"
                nameKey="label"
                innerRadius="78%"
                outerRadius="100%"
                paddingAngle={3}
                cornerRadius={8}
                stroke="none"
                startAngle={90}
                endAngle={-270}
                isAnimationActive={animate}
                animationDuration={1100}
              >
                {data.map((d) => (
                  <Cell key={d.id} fill={d.color} style={{ filter: `drop-shadow(0 0 7px ${d.color}aa)` }} />
                ))}
              </Pie>
              <Tooltip
                formatter={(v) => formatINR(v)}
                contentStyle={{ background: '#0d1324', border: '1px solid rgb(130 150 255 / 0.25)', borderRadius: 10, color: '#e8ecff' }}
                itemStyle={{ color: '#e8ecff' }}
              />
            </PieChart>
          </ResponsiveContainer>
        )}
        {!loading && data.length > 0 && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
            <div>
              <div className="text-xs text-dim">{label}</div>
              <div className="font-display text-2xl font-semibold tabular-nums">{formatINR(shownTotal)}</div>
            </div>
          </div>
        )}
      </div>

      {/* ---- breakdown + readouts ---- */}
      <div className="min-w-0 space-y-6">
        <ul className="space-y-4">
          {loading
            ? [0, 1, 2].map((i) => <li key={i} className="skeleton h-9" />)
            : data.map((d) => {
                const pct = total ? (d.total / total) * 100 : 0;
                return (
                  <li key={d.id}>
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: d.color, boxShadow: `0 0 8px ${d.color}` }} />
                        <span className="truncate">{d.label}</span>
                      </span>
                      <span className="shrink-0 tabular-nums">
                        <span className="font-medium">{formatINR(d.total)}</span>
                        <span className="ml-2 inline-block w-9 text-right text-dim">{Math.round(pct)}%</span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/5">
                      <div
                        className="h-full rounded-full transition-[width] duration-700 ease-out motion-reduce:transition-none"
                        style={{ width: `${pct}%`, background: `linear-gradient(90deg, ${d.color}66, ${d.color})`, boxShadow: `0 0 10px ${d.color}88` }}
                      />
                    </div>
                  </li>
                );
              })}
        </ul>

        <div className="grid divide-y divide-edge border-t border-edge pt-2 sm:grid-cols-3 sm:divide-x sm:divide-y-0 sm:pt-5">
          <Readout label="Transactions">{loading ? '–' : count.toLocaleString('en-IN')}</Readout>
          <Readout label="Top category" sub={top ? formatINR(top.total) : null}>
            {top ? <span style={{ color: top.color }}>{top.label}</span> : '–'}
          </Readout>
          <Readout label="Average each">{loading || !count ? '–' : formatINR(total / count)}</Readout>
        </div>
      </div>
    </section>
  );
}
