const TONES = {
  error: 'border-red-400/30 bg-red-500/10 text-red-100',
  warn: 'border-amber-300/30 bg-amber-400/10 text-amber-100',
};

export default function Banner({ tone = 'error', children, action, onAction, onDismiss }) {
  return (
    <div role="alert" className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 text-sm backdrop-blur ${TONES[tone]}`}>
      <p className="min-w-0 flex-1">{children}</p>
      {action && (
        <button onClick={onAction} className="rounded-lg border border-white/20 bg-white/10 px-3 py-1 font-medium transition hover:bg-white/20">
          {action}
        </button>
      )}
      {onDismiss && (
        <button onClick={onDismiss} aria-label="Dismiss" className="px-1 text-lg leading-none opacity-70 hover:opacity-100">
          ×
        </button>
      )}
    </div>
  );
}
