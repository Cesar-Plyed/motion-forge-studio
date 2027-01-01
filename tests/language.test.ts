// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { transformWithEsbuild } from 'vite';
import { detectLanguage, isJsView, toJs } from '../src/services/language';
import { generateAnimationExport } from '../src/exporters/animationExporters';
import { DEFAULT_KEYFRAME_VALUES as v } from '../src/engine/animator';

describe('lenguaje', () => {
  it('detecta TypeScript y JavaScript', () => {
    expect(detectLanguage(['src/App.jsx'], '{"dependencies":{"react":"18"}}')).toBe('js');
    expect(detectLanguage(['src/App.tsx'])).toBe('ts');
    expect(detectLanguage([], '{}', true)).toBe('ts');
    expect(isJsView('src/App.js')).toBe(true);
    expect(isJsView('vite.config.js')).toBe(false);
  });
  it('las exportaciones de Three.js son JavaScript válido', async () => {
    const tracks = [{ nodeId: 'a', label: 'a', delay: 0, keyframes: [{ id: '1', time: 0, easing: 'linear' as const, values: v }] }];
    for (const engine of ['threejs-ts', 'threejs-tsx'] as const) {
      const code = toJs(generateAnimationExport(engine, tracks, 2, true));
      await expect(transformWithEsbuild(code, 'x.jsx', { loader: 'jsx' })).resolves.toBeTruthy();
    }
  });
});
