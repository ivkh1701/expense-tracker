import { useEffect, useRef, useState } from 'react';

function Avatar({ a, size = 'h-8 w-8' }) {
  return a.picture ? (
    <img src={a.picture} alt="" referrerPolicy="no-referrer" className={`${size} rounded-full ring-2 ring-void`} />
  ) : (
    <span className={`${size} grid place-items-center rounded-full bg-plasma/40 text-xs font-semibold ring-2 ring-void`}>
      {(a.name || a.email)[0].toUpperCase()}
    </span>
  );
}

export default function AccountMenu({ accounts, busy, onAdd, onReconnect, onRemove, onSignOutAll }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);

  useEffect(() => {
    if (!open) return;
    const away = (e) => !root.current?.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  const expired = accounts.filter((a) => a.expired).length;

  return (
    // Static on phones so the popup anchors to the (sticky) header and spans the screen width;
    // relative from sm: up so it drops down under the button.
    <div ref={root} className="sm:relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`${accounts.length} Gmail ${accounts.length === 1 ? 'account' : 'accounts'}, open account menu`}
        className="flex items-center gap-2 rounded-xl border border-edge py-1 pl-1.5 pr-3 transition hover:bg-white/5"
      >
        <span className="flex -space-x-2">
          {accounts.slice(0, 3).map((a) => (
            <Avatar key={a.email} a={a} />
          ))}
        </span>
        <span className="text-sm font-medium">
          {accounts.length}
          {/* word hidden on very narrow phones so the button fits beside the logo */}
          <span className="hidden min-[400px]:inline"> {accounts.length === 1 ? 'account' : 'accounts'}</span>
        </span>
        {expired > 0 && <span className="h-2 w-2 rounded-full bg-amber-300" title="An account needs reconnecting" />}
      </button>

      {open && (
        <div className="panel absolute inset-x-4 top-full z-20 mt-2 p-2 sm:inset-x-auto sm:right-0 sm:w-80" style={{ background: '#0d1324' }}>
          <ul>
            {accounts.map((a) => (
              <li key={a.email} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-white/5">
                <Avatar a={a} />
                <div className="min-w-0 flex-1 leading-tight">
                  <div className="truncate text-sm font-medium">{a.name}</div>
                  <div className="truncate text-xs text-dim">{a.email}</div>
                </div>
                {a.expired && (
                  <button onClick={() => onReconnect(a.email)} className="rounded-md bg-amber-400/15 px-2 py-1 text-xs font-medium text-amber-200 hover:bg-amber-400/25">
                    Reconnect
                  </button>
                )}
                <button
                  onClick={() => onRemove(a.email)}
                  aria-label={`Remove ${a.email}`}
                  className="rounded-md px-2 py-1 text-xs text-dim hover:bg-white/10 hover:text-ink"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-1 flex items-center justify-between gap-2 border-t border-edge px-1 pt-2">
            <button
              onClick={() => {
                setOpen(false);
                onAdd();
              }}
              disabled={busy}
              className="rounded-lg bg-white/10 px-3 py-1.5 text-sm font-medium hover:bg-white/15 disabled:opacity-50"
            >
              {busy ? 'Waiting for Google…' : '+ Add Gmail account'}
            </button>
            <button onClick={onSignOutAll} className="px-2 py-1.5 text-xs text-dim hover:text-ink">
              Sign out of all
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
