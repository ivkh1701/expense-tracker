import { PRESETS } from '../lib/dates.js';

export default function FilterBar({ preset, onPreset, custom, onCustom, rangeError }) {
  return (
    <section aria-label="Date filter" className="space-y-3">
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div role="group" className="panel inline-flex gap-1 !rounded-full p-1">
          {PRESETS.map((p) => {
            const on = preset === p.id;
            return (
              <button
                key={p.id}
                onClick={() => onPreset(p.id)}
                aria-pressed={on}
                className={`shrink-0 rounded-full px-3.5 py-2 text-sm font-medium transition sm:py-1.5 ${
                  on ? 'text-white' : 'text-dim hover:text-ink'
                }`}
                style={
                  on
                    ? {
                        background: 'linear-gradient(135deg, rgb(139 123 255 / 0.55), rgb(56 213 255 / 0.35))',
                        boxShadow: '0 0 18px rgb(139 123 255 / 0.45), inset 0 0 0 1px rgb(255 255 255 / 0.18)',
                      }
                    : undefined
                }
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </div>

      {preset === 'custom' && (
        <div className="panel flex flex-wrap items-end gap-3 p-3">
          {['from', 'to'].map((k) => (
            <label key={k} className="text-xs font-medium text-dim">
              {k === 'from' ? 'From' : 'To'}
              <input
                type="date"
                value={custom[k]}
                min="2012-01-01"
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => onCustom({ ...custom, [k]: e.target.value })}
                className="field mt-1 block"
              />
            </label>
          ))}
          {rangeError ? (
            <p role="alert" className="text-sm text-red-300">{rangeError}</p>
          ) : (
            !custom.from && <p className="text-sm text-dim">Pick a start date to apply the range.</p>
          )}
        </div>
      )}
    </section>
  );
}
