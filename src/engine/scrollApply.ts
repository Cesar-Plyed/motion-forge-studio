/** Efecto scroll aplicado dentro del propio componente de React, en un bloque que el editor administra. */
export interface ScrollEffect {
  nodeId: string;
  area: 'parent' | 'window';
  hitsX: number;
  hitsY: number;
  startX: number;
  startY: number;
  speed: number;
  colors: string[] | null;
  /** Modelos 3D: vueltas durante todo el scroll, sobre qué eje, y si además se desplaza. */
  turns?: number;
  axis?: 'x' | 'y' | 'z';
  move?: boolean;
}

const BLOCK = /\n*\/\/ mf-scroll:start (\[.*\])\n[\s\S]*?\/\/ mf-scroll:end\n?/;
const CALL = /^[ \t]*useMfScroll\(\); \/\/ mf-scroll\n/gm;

export function readScrollEffects(code: string): ScrollEffect[] {
  try {
    return JSON.parse(code.match(BLOCK)?.[1] ?? '[]');
  } catch {
    return [];
  }
}

/** Reescribe el bloque con estos efectos. Devuelve null si el componente no tiene `return (`. */
export function writeScrollEffects(code: string, effects: ScrollEffect[], typed: boolean): string | null {
  const clean = code.replace(BLOCK, '\n').replace(CALL, '');
  if (!effects.length) return clean;
  const at = clean.search(/^[ \t]*return\s*\(/m);
  if (at < 0) return null;
  const indent = clean.slice(at).match(/^[ \t]*/)![0];
  const withCall = `${clean.slice(0, at)}${indent}useMfScroll(); // mf-scroll\n${clean.slice(at)}`;
  return `${withCall.replace(/\n+$/, '')}\n\n${block(effects, typed)}`;
}

// Va al final del archivo: el editor toma el primer `return (` como el marcado del componente.
function block(effects: ScrollEffect[], typed: boolean): string {
  const t = (type: string) => (typed ? type : '');
  return `// mf-scroll:start ${JSON.stringify(effects)}
import { useEffect as useMfEffect } from 'react';

function useMfScroll() {
  useMfEffect(() => {
    const effects${t(': any[]')} = ${JSON.stringify(effects)};
    const wave = (t${t(': number')}) => 1 - Math.abs((t % 2) - 1);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

    const stops = effects.map((c) => {
      const el = document.querySelector${t('<HTMLElement>')}('[data-mf-id="' + c.nodeId + '"]');
      if (!el) return () => {};
      const box = c.area === 'parent' ? el.parentElement : null;
      const track = box?.parentElement ?? document.body;
      const saved = [el, box, track].map((n) => [n, n?.getAttribute('style')]${t(' as const')});

      // El recorrido da espacio para hacer scroll; el padre queda fijo mientras tanto.
      track.style.minHeight = '400vh';
      const moves = c.move !== false;
      if (!moves) {
        Object.assign((box ?? el).style, { position: 'sticky', top: '0' });
      } else if (box) {
        Object.assign(box.style, { position: 'sticky', top: '0', minHeight: '60vh' });
        if (getComputedStyle(el).display === 'inline') el.style.display = 'inline-block';
      } else {
        Object.assign(el.style, { position: 'fixed', left: '0', top: '0', margin: '0', zIndex: '10' });
      }

      let frame = 0;
      const update = () => {
        const max = document.documentElement.scrollHeight - innerHeight;
        const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
        if (c.colors) {
          const seg = p * (c.colors.length - 1);
          const i = Math.min(Math.floor(seg), c.colors.length - 2);
          (box ?? document.body).style.background =
            'color-mix(in srgb, ' + c.colors[i + 1] + ' ' + (seg - i) * 100 + '%, ' + c.colors[i] + ')';
        }
        if (still) return;
        if (el.hasAttribute('data-model3d')) {
          el.dataset.mfAxis = c.axis || 'y';
          el.dataset.mfTurn = String(p * c.speed * (c.turns ?? 1) * 360);
        }
        if (!moves) return;
        el.style.translate = '';
        const own = el.getBoundingClientRect();
        const area = box ? box.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
        const x = wave(c.startX + p * c.speed * c.hitsX) * Math.max(0, area.width - own.width) - (own.left - area.left);
        const y = wave(c.startY + p * c.speed * c.hitsY) * Math.max(0, area.height - own.height) - (own.top - area.top);
        el.style.translate = x + 'px ' + y + 'px';
        if (el.tagName === 'MODEL-VIEWER') el.setAttribute('camera-orbit', p * c.speed * 360 + 'deg 75deg auto');
      };
      const onScroll = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(update);
      };
      addEventListener('scroll', onScroll, { passive: true });
      addEventListener('resize', onScroll);
      update();

      return () => {
        removeEventListener('scroll', onScroll);
        removeEventListener('resize', onScroll);
        cancelAnimationFrame(frame);
        delete el.dataset.mfTurn;
        delete el.dataset.mfAxis;
        for (const [node, style] of saved) {
          if (style == null) node?.removeAttribute('style');
          else node?.setAttribute('style', style);
        }
      };
    });

    return () => stops.reverse().forEach((stop) => stop());
  }, []);
}
// mf-scroll:end
`;
}
