import { useAuth } from './hooks/useAuth.js';
import SignIn from './components/SignIn.jsx';
import Dashboard from './components/Dashboard.jsx';

export default function App() {
  const auth = useAuth();

  if (auth.status === 'loading') {
    return <div className="grid min-h-screen place-items-center text-dim">Loading…</div>;
  }
  if (auth.accounts.length === 0) {
    return <SignIn signingIn={auth.status === 'signingIn'} error={auth.error} onSignIn={() => auth.addAccount()} />;
  }
  return <Dashboard auth={auth} />;
}
