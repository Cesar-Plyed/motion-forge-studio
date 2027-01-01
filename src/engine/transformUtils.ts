export interface LayoutTransform {
  x: number;
  y: number;
  rotate: number;
}

export function parseLayoutTransform(transformStr?: string): LayoutTransform {
  if (!transformStr) return { x: 0, y: 0, rotate: 0 };

  let x = 0;
  let y = 0;
  let rotate = 0;

  const t3d = transformStr.match(/translate3d\(\s*([-\d.]+)px\s*,\s*([-\d.]+)px/i);
  if (t3d) {
    x = parseFloat(t3d[1]) || 0;
    y = parseFloat(t3d[2]) || 0;
  } else {
    const t2d = transformStr.match(/translate\(\s*([-\d.]+)px(?:\s*,\s*([-\d.]+)px)?\s*\)/i);
    if (t2d) {
      x = parseFloat(t2d[1]) || 0;
      y = parseFloat(t2d[2] ?? '0') || 0;
    }
  }

  const rot = transformStr.match(/rotate\(\s*([-\d.]+)deg\s*\)/i);
  if (rot) {
    rotate = parseFloat(rot[1]) || 0;
  }

  return { x, y, rotate };
}

export function formatLayoutTransform(t: LayoutTransform): string {
  const parts: string[] = [];
  const rx = Math.round(t.x * 10) / 10;
  const ry = Math.round(t.y * 10) / 10;
  const rrot = Math.round(t.rotate * 10) / 10;

  if (rx !== 0 || ry !== 0) {
    parts.push(`translate(${rx}px, ${ry}px)`);
  }
  if (rrot !== 0) {
    parts.push(`rotate(${rrot}deg)`);
  }
  return parts.join(' ');
}

export function snapValue(val: number, step: number, enabled: boolean): number {
  if (!enabled || step <= 0) return Math.round(val);
  return Math.round(val / step) * step;
}

export function parsePx(val?: string): number | null {
  if (!val) return null;
  const m = val.match(/^([-\d.]+)px$/i);
  return m ? parseFloat(m[1]) : null;
}
