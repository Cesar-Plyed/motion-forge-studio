import { describe, expect, it } from 'vitest';
import { trackToCss } from '../src/exporters/componentExporter';
import { parseAnimationCss } from '../src/exporters/parseAnimationCss';
import { DEFAULT_KEYFRAME_VALUES as v } from '../src/engine/animator';

const track = { nodeId: 'a', label: 'a', delay: 0.5, keyframes: [
  { id: '1', time: 0, easing: 'ease-out' as const, values: v },
  { id: '2', time: 1, easing: 'ease-in' as const, values: { ...v, x: 40 } },
] };

describe('CSS bidireccional', () => {
  const css = trackToCss(track, 2, true, false);
  it('ida y vuelta sin cambios', () => {
    const out = parseAnimationCss(css, [track])!;
    expect(out.tracks[0]).toMatchObject(track);
    expect(out).toMatchObject({ duration: 2, loop: true });
  });
  it('aplica una edición y espera si está incompleto', () => {
    expect(parseAnimationCss(css.replace('translate(40px', 'translate(90px'), [track])!.tracks[0].keyframes[1].values.x).toBe(90);
    expect(parseAnimationCss(css.slice(0, -1), [track])).toBeNull();
  });
});
