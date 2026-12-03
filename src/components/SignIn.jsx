import { isClientIdConfigured } from '../lib/auth.js';

const GoogleG = () => (
  <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.6 17.7 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
    <path fill="#FBBC05" d="M10.4 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.9-4.7l-7.8-6.1A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8l7.8-6.1z" />
    <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.900 2.3-8.300 2.3-6.300 0-11.700-4.100-13.600-9.800l-7.800 6.100C6.500 42.600 14.600 48 24 48z" />
  </svg>
);

export default function SignIn({ onSignIn, signingIn, error }) {
  const configured = isClientIdConfigured();
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="panel w-full max-w-md p-8 text-center">
        <svg viewBox="0 0 64 64" className="mx-auto mb-5 h-16 w-16" aria-hidden="true" style={{ filter: 'drop-shadow(0 0 14px rgb(139 123 255 / 0.7))' }}>
          <defs>
            <linearGradient id="sg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#38d5ff" />
              <stop offset="1" stopColor="#8b7bff" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="24" fill="none" stroke="url(#sg)" strokeWidth="7" strokeDasharray="104 47" strokeLinecap="round" transform="rotate(-70 32 32)" />
          <circle cx="32" cy="32" r="6" fill="url(#sg)" />
        </svg>
        <h1 className="font-display text-2xl font-semibold tracking-tight">Expense Tracker</h1>
        <p className="mt-3 text-sm leading-relaxed text-dim">
          Finds your Swiggy, Zomato, Zepto, Blinkit and credit card emails in Gmail and sorts them into categories.
          Everything runs in your browser. Nothing is sent to any server.
        </p>

        {!configured && (
          <p role="alert" className="mt-5 rounded-xl border border-amber-300/30 bg-amber-400/10 p-3 text-left text-sm text-amber-100">
            <strong>Setup needed:</strong> paste your Google OAuth Client ID into <code>src/config.js</code> or <code>.env</code>, then reload. See README step 5.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-5 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-left text-sm text-red-100">
            {error}
          </p>
        )}

        <button
          onClick={onSignIn}
          disabled={signingIn || !configured}
          className="mt-6 inline-flex w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-[0_0_30px_-6px_rgb(139_123_255_/_0.7)] transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
        >
          <GoogleG />
          {signingIn ? 'Waiting for Google…' : 'Sign in with Google'}
        </button>
        <p className="mt-4 text-xs text-dim">Read-only Gmail access. You can revoke it any time in your Google Account.</p>
      </div>
    </main>
  );
}
