// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { write3d } from '../src/exporters/model3dBlock';
import { writeAnimations, readAnimations } from '../src/engine/animApply';
import { parseCodeToNodes } from '../src/engine/domParser';

const src = `export default function A() {
  return (
    <div>
      <div data-model3d="/models/a.glb" data-format="glb" data-mf-id="m"></div>
    </div>
  );
}
`;
const nodes = () => parseCodeToNodes(src, 'react').nodes;
const anim = { rigTracks: [], duration: 2, loop: true, target: null };

test('el bloque 3D no se duplica y se quita al no haber modelos', () => {
  const once = write3d(src, 'react', nodes(), anim, true);
  expect(write3d(once, 'react', nodes(), anim, true)).toBe(once);
  expect(parseCodeToNodes(once, 'react').nodes).toHaveLength(1);
  expect(write3d(once, 'react', [], anim, true)).not.toContain('mf-3d');
});

test('solo con animación 3D no genera código que rompa tsc', () => {
  const rigTracks = [{ targetName: '__root__', isBone: false, keyframes: [] }];
  const out = writeAnimations(src, 'react', nodes(), { tracks: [], duration: 2, loop: true, rigTracks }).code;
  expect(out).toContain('function useMfAnim() {}');
  expect(readAnimations(out)?.rigTracks).toHaveLength(1);
});
