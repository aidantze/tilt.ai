import { describe, expect, it } from 'vitest';
import { canRegister, emptyRegister, registerErrors } from './registerRules';
import { safeNext } from './safeNext';

const full = {
  ...emptyRegister, firstName: 'Ada', lastName: 'L', email: 'a@x.test', confirmEmail: 'A@x.test',
  password: 'pw', confirmPassword: 'pw', terms: true,
};

describe('register rules', () => {
  it('needs every field and the terms box', () => {
    expect(canRegister(full)).toBe(true);
    expect(canRegister({ ...full, terms: false })).toBe(false);
    expect(canRegister({ ...full, lastName: '  ' })).toBe(false);
    expect(canRegister({ ...full, confirmPassword: '' })).toBe(false);
  });
  it('does not need the marketing box', () => {
    expect(canRegister({ ...full, marketing: false })).toBe(true);
  });
  it('flags mismatched confirmations', () => {
    expect(registerErrors({ ...full, confirmEmail: 'b@x.test' }).confirmEmail).toBeTruthy();
    expect(registerErrors({ ...full, confirmPassword: 'other' }).confirmPassword).toBeTruthy();
    expect(canRegister({ ...full, confirmPassword: 'other' })).toBe(false);
  });
});

describe('safeNext', () => {
  it('allows site paths only', () => {
    expect(safeNext('/prices')).toBe('/prices');
    expect(safeNext('//evil.example')).toBe('/dashboard');
    expect(safeNext('https://evil.example')).toBe('/dashboard');
    expect(safeNext('/\\evil.example')).toBe('/dashboard');
    expect(safeNext(null)).toBe('/dashboard');
  });
});
