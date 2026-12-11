import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/auth';
import OtpInput from '../../components/ui/OtpInput';
import { PrimaryButton } from '../../components/ui/Field';
import { usePlaceholder } from '../../components/ui/Toast';
import AuthLayout from './AuthLayout';
import { safeNext } from './safeNext';

/** The prototype's only accepted code; it's pre-filled so the demo is one click. */
export const DEMO_CODE = '123456';

/** Step 2 of the fake login: a six-digit code. */
export default function VerifyPage() {
  const location = useLocation();
  const email = (location.state as { email?: string } | null)?.email;
  const [digits, setDigits] = useState<string[]>(DEMO_CODE.split(''));
  const [error, setError] = useState<string | null>(null);
  const { login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const placeholder = usePlaceholder();

  if (!email) return <Navigate to="/login" replace />;
  const complete = digits.every((d) => d !== '');

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (digits.join('') !== DEMO_CODE) {
      setError('That code isn’t right. In this prototype the code is always 123456.');
      return;
    }
    login(email);
    navigate(safeNext(params.get('next')), { replace: true });
  };

  return (
    <AuthLayout
      title="Check your email"
      subtitle={<>We sent a six-digit code to <strong className="text-fg">{email}</strong>. (Not really: this is a prototype, so the code is filled in for you.)</>}
    >
      <form onSubmit={submit} noValidate className="space-y-6">
        <OtpInput
          value={digits}
          onChange={(d) => { setDigits(d); setError(null); }}
          label="Verification code"
          invalid={Boolean(error)}
          describedBy={error ? 'otp-error' : undefined}
        />
        {error && <p id="otp-error" role="alert" className="text-sm text-negative text-center">{error}</p>}
        <PrimaryButton type="submit" disabled={!complete}>Verify and log in</PrimaryButton>
      </form>
      <div className="mt-6 flex flex-col sm:flex-row sm:justify-between gap-3 text-sm">
        <Link to="/login" className="inline-flex items-center gap-1 text-muted hover:text-fg">
          <ArrowLeft size={14} aria-hidden="true" /> Back to login
        </Link>
        <button type="button" onClick={() => placeholder('Verifying with another method')} className="text-accent-fg hover:underline text-left">
          Verify with another method
        </button>
      </div>
    </AuthLayout>
  );
}
