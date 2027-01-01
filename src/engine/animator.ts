import { lerpColor } from './color';
import type { AnimationTrack, CubicBezier, EasingName, KeyframeValues } from '../types/studio';

export const DEFAULT_KEYFRAME_VALUES: KeyframeValues = {
  x: 0,
  y: 0,
  scale: 1,
  rotate: 0,
  opacity: 1,
};

export const EASING_PRESETS: Record<EasingName, CubicBezier> = {
  linear: { x1: 0, y1: 0, x2: 1, y2: 1 },
  ease: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 },
  'ease-in': { x1: 0.42, y1: 0, x2: 1, y2: 1 },
  'ease-out': { x1: 0, y1: 0, x2: 0.58, y2: 1 },
  'ease-in-out': { x1: 0.42, y1: 0, x2: 0.58, y2: 1 },
  'spring-pop': { x1: 0.34, y1: 1.56, x2: 0.64, y2: 1 },
  custom: { x1: 0.22, y1: 1, x2: 0.36, y2: 1 },
};

export function getBezierForEasing(easing: EasingName, custom?: CubicBezier): CubicBezier {
  if (easing === 'custom' && custom) return custom;
  return EASING_PRESETS[easing] || EASING_PRESETS['ease-out'];
}

export function bezierToCss(easing: EasingName, custom?: CubicBezier): string {
  if (
    easing === 'linear' ||
    easing === 'ease' ||
    easing === 'ease-in' ||
    easing === 'ease-out' ||
    easing === 'ease-in-out'
  ) {
    return easing;
  }
  const b = getBezierForEasing(easing, custom);
  return `cubic-bezier(${b.x1}, ${b.y1}, ${b.x2}, ${b.y2})`;
}

function sampleCurve(a: number, b: number, c: number, t: number): number {
  return ((a * t + b) * t + c) * t;
}

function sampleCurveDerivative(a: number, b: number, c: number, t: number): number {
  return (3 * a * t + 2 * b) * t + c;
}

export function evaluateCubicBezier(t: number, bezier: CubicBezier): number {
  const clamped = Math.max(0, Math.min(1, t));
  const cx = 3 * bezier.x1;
  const bx = 3 * (bezier.x2 - bezier.x1) - cx;
  const ax = 1 - cx - bx;

  const cy = 3 * bezier.y1;
  const by = 3 * (bezier.y2 - bezier.y1) - cy;
  const ay = 1 - cy - by;

  let x = clamped;
  for (let i = 0; i < 6; i++) {
    const err = sampleCurve(ax, bx, cx, x) - clamped;
    if (Math.abs(err) < 1e-5) break;
    const d = sampleCurveDerivative(ax, bx, cx, x);
    if (Math.abs(d) < 1e-6) break;
    x -= err / d;
  }
  x = Math.max(0, Math.min(1, x));
  return sampleCurve(ay, by, cy, x);
}

function lerp(a: number, b: number, p: number): number {
  return a + (b - a) * p;
}

export function evaluateTrackAtTime(track: AnimationTrack, rawTime: number): KeyframeValues {
  const time = Math.max(0, rawTime - (track.delay || 0));
  const sorted = [...track.keyframes].sort((a, b) => a.time - b.time);

  if (sorted.length === 0) return { ...DEFAULT_KEYFRAME_VALUES };
  if (time <= sorted[0].time) return { ...sorted[0].values };
  if (time >= sorted[sorted.length - 1].time) return { ...sorted[sorted.length - 1].values };

  for (let i = 0; i < sorted.length - 1; i++) {
    const k1 = sorted[i];
    const k2 = sorted[i + 1];
    if (time >= k1.time && time <= k2.time) {
      const span = k2.time - k1.time;
      const localT = span > 0 ? (time - k1.time) / span : 1;
      const bezier = getBezierForEasing(k2.easing, k2.bezier);
      const eased = evaluateCubicBezier(localT, bezier);

      return {
        x: Number(lerp(k1.values.x, k2.values.x, eased).toFixed(2)),
        y: Number(lerp(k1.values.y, k2.values.y, eased).toFixed(2)),
        scale: Number(lerp(k1.values.scale, k2.values.scale, eased).toFixed(3)),
        rotate: Number(lerp(k1.values.rotate, k2.values.rotate, eased).toFixed(2)),
        opacity: Number(Math.max(0, Math.min(1, lerp(k1.values.opacity, k2.values.opacity, eased))).toFixed(3)),
        color: lerpColor(k1.values.color, k2.values.color, eased),
        background: lerpColor(k1.values.background, k2.values.background, eased),
      };
    }
  }

  return { ...DEFAULT_KEYFRAME_VALUES };
}

export function valuesToCssTransform(v: KeyframeValues): string {
  return `translate3d(${v.x}px, ${v.y}px, 0) scale(${v.scale}) rotate(${v.rotate}deg)`;
}
