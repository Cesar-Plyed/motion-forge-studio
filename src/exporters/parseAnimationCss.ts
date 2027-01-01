import type { AnimationTrack, EasingName, Keyframe } from '../types/studio';
import { bezierToCss, DEFAULT_KEYFRAME_VALUES, EASING_PRESETS } from '../engine/animator';

const easingFrom = (css?: string): Pick<Keyframe, 'easing' | 'bezier'> => {
  if (!css) return { easing: 'ease-out' };
  const name = (Object.keys(EASING_PRESETS) as EasingName[]).find((e) => e !== 'custom' && bezierToCss(e) === css);
  if (name) return { easing: name };
  const [x1, y1, x2, y2] = (css.match(/-?[\d.]+/g) ?? []).map(Number);
  return y2 === undefined ? { easing: 'ease-out' } : { easing: 'custom', bezier: { x1, y1, x2, y2 } };
};

/** Lee el CSS que muestra el editor. Devuelve null mientras esté incompleto. */
export function parseAnimationCss(css: string, tracks: AnimationTrack[]) {
  if (css.split('{').length !== css.split('}').length) return null;
  let duration = 0;
  let loop = false;
  let found = 0;
  const next = tracks.map((track) => {
    const rule = css.split(`[data-mf-id="${track.nodeId}"]`)[1]?.match(/animation:\s*([\w-]+)\s+([\d.]+)s\s+(-?[\d.]+)s\s+(infinite|\d+)/);
    if (!rule) return track;
    const [, name, total, delay, count] = rule;
    const block = css.split(new RegExp(`@keyframes\\s+${name}\\s*\\{`))[1]?.split(/\}\s*\}/)[0];
    const steps = [...`${block ?? ''}}`.matchAll(/([\d.]+)%\s*\{([^}]*)\}/g)];
    if (!steps.length || !Number(total)) return track;
    duration = Number(total);
    loop = count === 'infinite';
    found++;
    const eases = steps.map((s) => s[2].match(/animation-timing-function:\s*([^;]+)/)?.[1].trim());
    const keyframes: Keyframe[] = steps.map((s, i) => {
      const old = track.keyframes[i];
      const num = (re: RegExp, fallback: number) => {
        const n = Number(s[2].match(re)?.[1] ?? NaN);
        return Number.isFinite(n) ? n : fallback;
      };
      const base = old?.values ?? DEFAULT_KEYFRAME_VALUES;
      const move = s[2].match(/translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px/);
      return {
        id: old?.id ?? `kf-css-${track.nodeId}-${i}`,
        time: Math.round(Number(s[1]) * duration * 10) / 1000,
        // En CSS la curva va en el inicio del tramo; en el editor, en su destino.
        ...(i === 0 ? { easing: old?.easing ?? 'ease-out', bezier: old?.bezier } : easingFrom(eases[i - 1])),
        values: {
          x: move ? Number(move[1]) : base.x,
          y: move ? Number(move[2]) : base.y,
          scale: num(/scale\(\s*([\d.]+)/, base.scale),
          rotate: num(/rotate\(\s*(-?[\d.]+)/, base.rotate),
          opacity: num(/opacity:\s*([\d.]+)/, base.opacity),
          color: s[2].match(/(?<![-\w])color:\s*([^;}]+)/)?.[1].trim(),
          background: s[2].match(/background-color:\s*([^;}]+)/)?.[1].trim(),
        },
      };
    });
    return { ...track, delay: Number(delay), keyframes };
  });
  return found ? { tracks: next, duration, loop } : null;
}
