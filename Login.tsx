import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/context/ToastContext';

export default function Login() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next') ?? '/';

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    const fd = new FormData(e.currentTarget);
    const email = (fd.get('email') as string).trim().toLowerCase();
    const password = fd.get('password') as string;
    const fullName = (fd.get('fullName') as string)?.trim() ?? '';

    let error: string | null = null;
    if (mode === 'login') {
      const { error: e1 } = await supabase.auth.signInWithPassword({ email, password });
      error = e1?.message ?? null;
    } else {
      const { error: e1 } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      error = e1?.message ?? null;
    }
    setBusy(false);
    if (error) {
      toast(
        error.includes('Invalid login') ? 'Wrong email or password' :
        error.includes('already') ? 'An account with this email already exists — please sign in' :
        error, 'error',
      );
      return;
    }
    if (mode === 'register') {
      toast('Welcome to Kumar Bartan! Your account is ready.');
      navigate('/', { replace: true });
    } else {
      toast('Signed in. Welcome back!');
      navigate(next, { replace: true });
    }
  };

  return (
    <div className="container-kb py-10 sm:py-16">
      <div className="max-w-md mx-auto card p-6 sm:p-8">
        <div className="text-center mb-6">
          <span className="w-14 h-14 rounded-2xl bg-brand grid place-items-center font-display font-extrabold text-white text-xl mx-auto shadow-card">KB</span>
          <h1 className="text-2xl font-extrabold mt-4">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
          <p className="text-sm text-muted mt-1">
            {mode === 'login' ? 'Sign in to shop, track orders and more.' : 'Sign up to order from Kumar Bartan.'}
          </p>
        </div>

        <form onSubmit={submit} className="grid gap-4">
          {mode === 'register' && (
            <div>
              <label className="label" htmlFor="fullName">Full name</label>
              <input id="fullName" name="fullName" required minLength={2} className="input" placeholder="Your name" autoComplete="name" />
            </div>
          )}
          <div>
            <label className="label" htmlFor="email">Email</label>
            <input id="email" name="email" type="email" required className="input" placeholder="you@example.com" autoComplete="email" />
          </div>
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input
              id="password" name="password" type="password" required minLength={6}
              className="input" placeholder={mode === 'register' ? 'At least 6 characters' : 'Your password'}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            />
          </div>
          <button disabled={busy} className="btn-primary w-full">
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="text-sm text-center text-muted mt-5">
          {mode === 'login' ? (
            <>New to Kumar Bartan?{' '}
              <button onClick={() => setMode('register')} className="font-bold text-brand-dark hover:underline">Create an account</button>
            </>
          ) : (
            <>Already have an account?{' '}
              <button onClick={() => setMode('login')} className="font-bold text-brand-dark hover:underline">Sign in</button>
            </>
          )}
        </p>
        {mode === 'login' && (
          <p className="text-xs text-center text-muted mt-3">
            Shop owner? <Link to="/admin" className="font-semibold text-navy hover:underline">Open the admin panel</Link>
          </p>
        )}
      </div>
    </div>
  );
}
