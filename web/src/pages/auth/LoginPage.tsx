import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Field, PrimaryButton } from '../../components/ui/Field';
import { usePlaceholder } from '../../components/ui/Toast';
import AuthLayout, { SocialButtons } from './AuthLayout';

/** Step 1 of the fake login: any email and password, then the 2-step code screen. */
export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const placeholder = usePlaceholder();
  const ready = email.trim() !== '' && password !== '';

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const next = params.get('next');
    navigate(`/login/verify${next ? `?next=${encodeURIComponent(next)}` : ''}`, { state: { email: email.trim() } });
  };

  return (
    <AuthLayout title="Welcome back" subtitle="Log in to customise your dashboard and chat with TILT-ee.">
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <div>
          <Field label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <div className="mt-1 text-right">
            <button type="button" onClick={() => placeholder('Password reset')} className="text-xs text-accent-fg hover:underline">
              Forgot password?
            </button>
          </div>
        </div>
        <PrimaryButton type="submit" disabled={!ready} aria-describedby={ready ? undefined : 'login-help'}>
          Log in
        </PrimaryButton>
        {!ready && <p id="login-help" className="sr-only">Enter your email and password to log in.</p>}
      </form>
      <SocialButtons onPlaceholder={placeholder} />
      <p className="mt-8 text-center text-sm text-muted">
        Don&apos;t have an account?{' '}
        <Link to="/register" className="font-semibold text-accent-fg hover:underline">Register here</Link>
      </p>
    </AuthLayout>
  );
}
