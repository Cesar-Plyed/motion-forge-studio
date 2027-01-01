import type { CanvasNode, Keyframe, KeyframeValues } from '../types/studio';

export const SVG_TAGS = new Set(['svg', 'g', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse']);

// El parser HTML pasa a minúsculas; JSX espera camelCase.
const JSX_NAMES: Record<string, string> = Object.fromEntries(
  ['strokeWidth', 'strokeLinecap', 'strokeLinejoin', 'strokeDasharray', 'strokeDashoffset', 'strokeOpacity', 'fillOpacity', 'fillRule', 'clipRule']
    .flatMap((n) => [[n.toLowerCase(), n], [n.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`), n]])
);
export const jsxAttrName = (name: string) => JSX_NAMES[name.toLowerCase()] ?? name;

export const svgProps = (attrs: Record<string, string>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(attrs).filter(([k]) => !/^on|href|^data-mf/i.test(k)).map(([k, v]) => [jsxAttrName(k), v])
  );

let seq = 0;
const node = (tag: string, attrs: Record<string, string>, children: CanvasNode[] = [], name = `<${tag}>`, classes = ''): CanvasNode => ({
  id: `mf-${tag}-${Date.now().toString(36)}-${seq++}`,
  tag, name, classes, text: '', attrs, inlineStyle: {}, children,
});

export const ICONS: { id: string; label: string; paths: string[] }[] = [
  { id: 'heart', label: 'Corazón', paths: ['M12 21C5 15.5 2 12.2 2 8.5A5 5 0 0 1 12 6a5 5 0 0 1 10 2.500c0 3.700-3 7-10 12.500Z'] },
  { id: 'star', label: 'Estrella', paths: ['M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21 7 14.2 2 9.3l6.9-1Z'] },
  { id: 'bell', label: 'Campana', paths: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a2 2 0 0 0 3.4 0'] },
  { id: 'check', label: 'Palomita', paths: ['M20 6 9 17l-5-5'] },
  { id: 'arrow', label: 'Flecha', paths: ['M5 12h14', 'm13 5 7 7-7 7'] },
  { id: 'loader', label: 'Cargando', paths: ['M21 12a9 9 0 1 1-6.2-8.6'] },
  { id: 'search', label: 'Lupa', paths: ['M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z', 'm21 21-4.3-4.3'] },
  { id: 'play', label: 'Reproducir', paths: ['M6 3l14 9-14 9Z'] },
];

const svgNode = (attrs: Record<string, string>, children: CanvasNode[], label: string) =>
  node('svg', attrs, children, `<svg> ${label}`, 'w-16 h-16 text-indigo-500');

export const iconNode = (id: string): CanvasNode => {
  const icon = ICONS.find((i) => i.id === id) ?? ICONS[0];
  return svgNode(
    { viewBox: '0 0 24 24', width: '64', height: '64', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    icon.paths.map((d) => node('path', { d })),
    icon.label
  );
};

/** Convierte un SVG pegado en nodos del lienzo. Ignora scripts y eventos. */
export function svgFromText(text: string): CanvasNode | null {
  const svg = new DOMParser().parseFromString(text, 'text/html').querySelector('svg');
  if (!svg) return null;
  const walk = (el: Element): CanvasNode => {
    const attrs = Object.fromEntries(
      Array.from(el.attributes)
        .filter((a) => !/^on|href|^class$|^style$|^data-mf/i.test(a.name))
        .map((a) => [a.name, a.value])
    );
    const kids = Array.from(el.children).filter((c) => SVG_TAGS.has(c.tagName.toLowerCase())).map(walk);
    return node(el.tagName.toLowerCase(), attrs, kids);
  };
  const root = walk(svg);
  return svgNode({ ...root.attrs, width: '64', height: '64' }, root.children, 'Icono');
}

type Step = [number, Partial<KeyframeValues>];
export const ICON_ANIMATIONS: { id: string; label: string; steps: Step[] }[] = [
  { id: 'spin', label: 'Girar', steps: [[0, {}], [1, { rotate: 360 }]] },
  { id: 'beat', label: 'Latido', steps: [[0, {}], [0.25, { scale: 1.25 }], [0.5, {}], [0.75, { scale: 1.18 }], [1, {}]] },
  { id: 'bounce', label: 'Rebote', steps: [[0, {}], [0.4, { y: -20 }], [0.8, {}], [1, {}]] },
  { id: 'shake', label: 'Sacudida', steps: [[0, {}], [0.2, { rotate: -15 }], [0.4, { rotate: 13 }], [0.6, { rotate: -9 }], [0.8, { rotate: 5 }], [1, {}]] },
  { id: 'appear', label: 'Aparecer', steps: [[0, { scale: 0.4, opacity: 0 }], [0.6, { scale: 1.1 }], [1, {}]] },
];

export const presetKeyframes = (id: string, keep: Partial<KeyframeValues> = {}): Keyframe[] =>
  (ICON_ANIMATIONS.find((p) => p.id === id)?.steps ?? []).map(([time, v], i) => ({
    id: `kf-${Date.now()}-${i}`,
    time,
    easing: id === 'spin' ? 'linear' : 'ease-in-out',
    values: { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1, color: keep.color, background: keep.background, ...v },
  }));
