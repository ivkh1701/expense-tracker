export default function CategoryChips({ categories, counts, hidden, onToggle }) {
  return (
    <div role="group" aria-label="Category filter" className="flex flex-wrap gap-2">
      {categories.map((v) => {
        const off = hidden.has(v.id);
        const n = counts[v.id] || 0;
        return (
          <button
            key={v.id}
            onClick={() => onToggle(v.id)}
            aria-pressed={!off}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition sm:py-1 ${
              off ? 'border-edge text-dim line-through opacity-60' : 'text-ink hover:bg-white/5'
            }`}
            style={off ? undefined : { borderColor: `${v.color}66`, background: `${v.color}14` }}
          >
            <span
              className="h-2 w-2 rounded-full"
              style={{ background: off ? '#475075' : v.color, boxShadow: off ? 'none' : `0 0 7px ${v.color}` }}
            />
            {v.label}
            <span className="text-xs tabular-nums text-dim">{n}</span>
          </button>
        );
      })}
    </div>
  );
}
