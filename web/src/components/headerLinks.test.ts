import { describe, expect, it } from 'vitest';
import { NAV_LINKS } from './Header';

describe('NAV_LINKS', () => {
  it('lists every page, with Dashboard, Prices and Strategies members-only', () => {
    expect(NAV_LINKS.map((l) => l.label)).toEqual(['Dashboard', 'Prices', 'Strategies', 'News', 'About', 'Contact Us']);
    expect(NAV_LINKS.filter((l) => l.membersOnly).map((l) => l.to)).toEqual(['/dashboard', '/prices', '/strategies']);
  });
});
