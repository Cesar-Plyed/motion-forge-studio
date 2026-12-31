// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { withSlot } from '../src/components/LayoutFrame';
import { matches } from '../src/services/shortcuts';

describe('layout y atajos', () => {
  it('encuentra el hueco de la vista', () => {
    for (const code of ['<main>{children}</main>', '<main><slot /></main>', '<router-outlet></router-outlet>'])
      expect(withSlot(code)).toContain('data-mf-slot');
    expect(withSlot('<main>hola</main>')).toBeNull();
  });
  it('reconoce un atajo', () => {
    expect(matches(new KeyboardEvent('keydown', { code: 'KeyL', key: 'l', altKey: true }), 'toggleLayout')).toBe(true);
  });
});
