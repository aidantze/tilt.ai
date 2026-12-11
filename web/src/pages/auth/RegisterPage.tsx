import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../app/auth';
import { Checkbox, Field, PrimaryButton } from '../../components/ui/Field';
import { usePlaceholder } from '../../components/ui/Toast';
import AuthLayout, { SocialButtons } from './AuthLayout';
import { canRegister, emptyRegister, registerErrors, type RegisterForm } from './registerRules';

/** Fake registration: nothing is stored or sent; it just logs you in. */
export default function RegisterPage() {
  const [form, setForm] = useState<RegisterForm>(emptyRegister);
  const { login } = useAuth();
  const navigate = useNavigate();
  const placeholder = usePlaceholder();
  const errors = registerErrors(form);
  const ready = canRegister(form);
  const set = <K extends keyof RegisterForm>(k: K) => (v: RegisterForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const text = (k: 'firstName' | 'lastName' | 'email' | 'confirmEmail' | 'password' | 'confirmPassword') => ({
    value: form[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k)(e.target.value),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    login(form.email.trim(), `${form.firstName.trim()} ${form.lastName.trim()}`);
    navigate('/dashboard', { replace: true });
  };

  return (
    <AuthLayout title="Create your account" subtitle="Free, and takes a few seconds. (Prototype: nothing you enter is stored or sent.)">
      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="First name" autoComplete="given-name" {...text('firstName')} />
          <Field label="Last name" autoComplete="family-name" {...text('lastName')} />
        </div>
        <Field label="Email" type="email" autoComplete="email" {...text('email')} />
        <Field label="Confirm email" type="email" autoComplete="email" error={errors.confirmEmail} {...text('confirmEmail')} />
        <Field label="Password" type="password" autoComplete="new-password" {...text('password')} />
        <Field label="Confirm password" type="password" autoComplete="new-password" error={errors.confirmPassword} {...text('confirmPassword')} />
        <div className="space-y-3 pt-1">
          <Checkbox
            checked={form.terms}
            onChange={set('terms')}
            label={<>I agree to the <button type="button" onClick={() => placeholder('The terms of service page')} className="text-accent-fg underline">terms of service</button> and <button type="button" onClick={() => placeholder('The privacy policy page')} className="text-accent-fg underline">privacy policy</button></>}
          />
          <Checkbox checked={form.marketing} onChange={set('marketing')} label="Email me product updates (optional)" />
        </div>
        <PrimaryButton type="submit" disabled={!ready}>Create account</PrimaryButton>
      </form>
      <SocialButtons onPlaceholder={placeholder} />
      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-accent-fg hover:underline">Login here</Link>
      </p>
    </AuthLayout>
  );
}
