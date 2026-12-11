import { describe, expect, it } from 'vitest';
import { navLinks } from './Header';

const labels = (logged: boolean, path: string) => navLinks(logged, path).map((l) => l.label);

describe('navLinks', () => {
  it('shows About and Contact Us only on the home, About and Contact pages', () => {
    for (const path of ['/', '/about', '/contact']) {
      expect(labels(false, path)).toEqual(['Dashboard', 'News', 'About', 'Contact Us']);
      expect(labels(true, path)).toEqual(['Dashboard', 'Prices', 'Strategies', 'News', 'About', 'Contact Us']);
    }
  });
  it('hides them elsewhere', () => {
    expect(labels(true, '/dashboard')).toEqual(['Dashboard', 'Prices', 'Strategies', 'News']);
    expect(labels(false, '/news/abc')).toEqual(['Dashboard', 'News']);
  });
});
