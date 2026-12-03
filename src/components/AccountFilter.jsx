/** Narrow the whole dashboard to one Gmail account (only shown when 2+ accounts are connected). */
export default function AccountFilter({ accounts, value, onChange }) {
  const options = [{ id: 'all', label: 'All accounts' }, ...accounts.map((a) => ({ id: a.email, label: a.email }))];
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <div role="group" aria-label="Account filter" className="panel inline-flex gap-1 !rounded-full p-1">
        {options.map((o) => (
          <button
            key={o.id}
            onClick={() => onChange(o.id)}
            aria-pressed={value === o.id}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
              value === o.id ? 'bg-white/15 text-white' : 'text-dim hover:text-ink'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
