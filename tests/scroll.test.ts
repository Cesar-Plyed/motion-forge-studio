// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { colorAt, scrollCode, wave } from '../src/exporters/scrollBounce';

describe('efecto scroll', () => {
  it('rebota entre las paredes y cambia de color', () => {
    expect([wave(0), wave(1), wave(2), wave(2.5)]).toEqual([0, 1, 0, 0.5]);
    expect(colorAt(1, ['#000', '#111', '#222'])).toBe('color-mix(in srgb, #222 100%, #111)');
  });
  it('genera un archivo para cada framework', () => {
    const o = { hitsX: 3, hitsY: 2, startX: 0.4, startY: 0.2, colors: ['#000', '#fff'] };
    expect(scrollCode('a', o, 'js', 'react')).toContain('useEffect');
    expect(scrollCode('a', o, 'js', 'vue')).toContain('onMounted');
    expect(scrollCode('a', o, 'js', 'angular')).toContain('@Directive');
    expect(scrollCode('a', o, 'js', 'html')).toContain('wave(0.4 + p * 3)');
  });
  it('el código generado corre y se puede deshacer', () => {
    window.matchMedia = () => ({ matches: false }) as MediaQueryList;
    document.body.innerHTML = '<div data-mf-id="a"></div>';
    const code = scrollCode('a', { hitsX: 3, hitsY: 2, colors: ['#000', '#fff'] }, 'js', 'html').replace(/<\/?script>/g, '').replace('scrollBounce();', '');
    const stop = new Function(`${code}; return scrollBounce();`)() as () => void;
    const el = document.querySelector<HTMLElement>('[data-mf-id="a"]')!;
    expect(el.style.position).toBe('fixed');
    stop();
    expect(el.getAttribute('style')).toBeNull();
  });
});
