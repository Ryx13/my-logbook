import { useState, type ReactNode } from 'react';
import { isSupabase, supabase } from '../lib/supabase';
import { useApp } from '../state';
import { Icon } from './Icon';

/**
 * Signed-in gate. Without Supabase keys the logbook runs in this browser with no
 * account. With them, it asks you to sign in and waits for your data to load.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { local, email, ready, loadError, retry } = useApp();

  if (local) return <>{children}</>;
  if (!email) return <SignIn />;
  if (loadError) return <Splash label="Your logbook couldn’t be loaded. Nothing has been lost." onRetry={retry} />;
  if (!ready) return <Splash label="Loading your logbook…" />;
  return <>{children}</>;
}

function Splash({ label, onRetry }: { label: string; onRetry?: () => void }) {
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark">
            <Icon name="train" size={18} />
          </span>
          Logbook
        </div>
        <p className="hint">{label}</p>
        {onRetry && (
          <button className="btn primary" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    </div>
  );
}

function SignIn() {
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [emailValue, setEmailValue] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: emailValue, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({ email: emailValue, password });
        if (error) throw error;
        if (!data.session) setMsg('Check your email to confirm your account, then sign in.');
      }
    } catch (e: any) {
      setErr(e.message ?? 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-brand">
          <span className="brand-mark">
            <Icon name="train" size={18} />
          </span>
          Logbook
        </div>
        <h1 style={{ fontSize: '1.3rem' }}>{mode === 'in' ? 'Sign in' : 'Create your account'}</h1>
        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            className="input"
            type="email"
            autoComplete="email"
            required
            value={emailValue}
            onChange={(e) => setEmailValue(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="pw">
            Password
          </label>
          <input
            id="pw"
            className="input"
            type="password"
            autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {err && <p className="auth-err">{err}</p>}
        {msg && <p className="hint">{msg}</p>}
        <button className="btn primary" type="submit" disabled={busy} style={{ justifyContent: 'center' }}>
          {busy ? 'Working…' : mode === 'in' ? 'Sign in' : 'Sign up'}
        </button>
        <button
          type="button"
          className="btn ghost small"
          onClick={() => {
            setMode(mode === 'in' ? 'up' : 'in');
            setErr(null);
            setMsg(null);
          }}
        >
          {mode === 'in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
        </button>
      </form>
    </div>
  );
}

export function SignOutButton() {
  if (!isSupabase || !supabase) return null;
  return (
    <button className="btn ghost small" onClick={() => supabase!.auth.signOut()}>
      <Icon name="close" size={16} /> Sign out
    </button>
  );
}
