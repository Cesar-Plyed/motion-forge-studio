export type Rgba = [number, number, number, number];

/** Entiende #rgb, #rrggbb, #rrggbbaa, rgb() y rgba(). */
export function parseColor(value?: string): Rgba | null {
  if (!value) return null;
  const v = value.trim().toLowerCase();
  const hex = v.match(/^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    const n = (i: number) => parseInt(full.slice(i, i + 2), 16);
    return [n(0), n(2), n(4), full.length === 8 ? n(6) / 255 : 1];
  }
  if (!v.startsWith('rgb')) return null;
  const [r, g, b, a = 1] = (v.match(/[\d.]+/g) ?? []).map(Number);
  return b === undefined ? null : [r, g, b, a];
}

const hex2 = (n: number) => Math.round(Math.max(0, Math.min(255, n))).toString(16).padStart(2, '0');

export const toHex = (value?: string, fallback = '#000000') => {
  const c = parseColor(value);
  return c ? `#${hex2(c[0])}${hex2(c[1])}${hex2(c[2])}` : fallback;
};

/** Si un extremo no define color, se mantiene el que sí existe. */
export function lerpColor(a: string | undefined, b: string | undefined, p: number): string | undefined {
  const x = parseColor(a);
  const y = parseColor(b);
  if (!x || !y) return a ?? b;
  // Un extremo transparente toma el tono del otro, para no pasar por gris.
  const from = x[3] === 0 ? [y[0], y[1], y[2], 0] : x;
  const to = y[3] === 0 ? [x[0], x[1], x[2], 0] : y;
  const [r, g, bl, al] = from.map((n, i) => n + (to[i] - n) * p);
  const clamp = (n: number) => Math.round(Math.max(0, Math.min(255, n)));
  const alpha = Number(Math.max(0, Math.min(1, al)).toFixed(3));
  return alpha === 1 ? `#${hex2(r)}${hex2(g)}${hex2(bl)}` : `rgba(${clamp(r)}, ${clamp(g)}, ${clamp(bl)}, ${alpha})`;
}
