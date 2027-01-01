import { describe, expect, it } from 'vitest';
import { buildComponent, requiredLibs } from '../src/exporters/componentExporter';
import { DEFAULT_KEYFRAME_VALUES as v } from '../src/engine/animator';

const doc = { wrapperBefore: '', wrapperAfter: '', bladeTokens: {}, preservedComments: [], nodes: [
  { id: 'm', tag: 'div', name: 'Modelo 3D: robot.glb', classes: 'box', text: '', children: [],
    attrs: { 'data-model3d': '/models/robot.glb' }, inlineStyle: { width: '10px' } },
] };
const tracks = [{ nodeId: 'm', label: 'm', delay: 0, keyframes: [
  { id: '1', time: 0, easing: 'linear' as const, values: v },
  { id: '2', time: 1, easing: 'ease-in' as const, values: { ...v, x: 50 } },
] }];

describe('exportación', () => {
  it('une marcado, animación y modelo en React', () => {
    const out = buildComponent(doc, 'react', 'tailwind', tracks, 2, true);
    expect(out).toContain('className="box"');
    expect(out).toContain('style={{ width: "10px" }}');
    expect(out).toContain('/models/robot.glb');
    expect(out).toContain('@keyframes');
    expect(out).not.toContain('blob:');
  });
  it('lista las librerías', () => {
    expect(requiredLibs('gsap', 'vue', 'bulma', false)).toEqual(['bulma (importa su CSS)', 'gsap']);
  });
});

import { installCommand } from '../src/components/LibsModal';
it('arma el comando de instalación', () => {
  expect(installCommand(['animejs (versión 4)', 'Vue: declara model-viewer'])).toBe('npm install animejs@4');
});
