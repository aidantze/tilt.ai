/** Register form rules (unit tested). Fields only need a value; confirmations must match. */
export interface RegisterForm {
  firstName: string; lastName: string; email: string; confirmEmail: string;
  password: string; confirmPassword: string; terms: boolean; marketing: boolean;
}

export const emptyRegister: RegisterForm = {
  firstName: '', lastName: '', email: '', confirmEmail: '',
  password: '', confirmPassword: '', terms: false, marketing: false,
};

export function registerErrors(f: RegisterForm): { confirmEmail?: string; confirmPassword?: string } {
  const e: { confirmEmail?: string; confirmPassword?: string } = {};
  if (f.confirmEmail && f.email.trim().toLowerCase() !== f.confirmEmail.trim().toLowerCase()) e.confirmEmail = 'Emails don’t match.';
  if (f.confirmPassword && f.password !== f.confirmPassword) e.confirmPassword = 'Passwords don’t match.';
  return e;
}

export function canRegister(f: RegisterForm): boolean {
  const filled = [f.firstName, f.lastName, f.email, f.confirmEmail].every((v) => v.trim() !== '')
    && f.password !== '' && f.confirmPassword !== '';
  return filled && f.terms && Object.keys(registerErrors(f)).length === 0;
}
