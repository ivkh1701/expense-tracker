import { formatDate } from '../lib/format.js';
import { gmailUrl } from '../lib/gmail.js';

/** Diagnostics: emails the Gmail search found but the parser rejected, and why. */
export default function SkippedEmails({ skipped, multiAccount }) {
  if (!skipped.length) return null;
  return (
    <details className="panel">
      <summary className="cursor-pointer select-none p-4 text-sm font-medium text-dim hover:text-ink">
        Skipped emails ({skipped.length}). Missing an expense? Check here.
      </summary>
      <ul className="border-t border-edge">
        {skipped.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-edge px-4 py-2 text-sm last:border-b-0">
            <span className="w-24 shrink-0 text-xs text-dim">{s.date ? formatDate(s.date) : '–'}</span>
            <span className="min-w-0 flex-1 basis-60">
              <span className="block truncate">{s.subject || '(no subject)'}</span>
              <span className="block truncate text-xs text-dim">
                {multiAccount ? `${s.account} · ` : ""}
                {s.from}
              </span>
            </span>
            <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-xs text-amber-200">{s.reason}</span>
            <a href={gmailUrl(s.id, s.account)} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-ion hover:underline">
              Open in Gmail ↗
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
