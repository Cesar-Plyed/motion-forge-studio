import { expect, test } from 'vitest';
import * as THREE from 'three';
import ts from 'typescript';
import { generateAnimationExport, REST_HELPER } from '../src/exporters/animationExporters';

test('el clip exportado se aplica sobre la pose original', () => {
  const prepare = new Function('THREE', `${ts.transpile(REST_HELPER, { target: ts.ScriptTarget.ES2020 })}; return prepareClip;`)(THREE);
  const model = new THREE.Group();
  model.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2)));
  const bone = new THREE.Bone();
  bone.name = 'brazo';
  bone.position.set(0, 0.5, 0);
  model.add(bone);
  const clip = new THREE.AnimationClip('c', 1, [
    new THREE.VectorKeyframeTrack('brazo.position', [0, 1], [0, 0, 0, 0, 0.25, 0]),
    new THREE.NumberKeyframeTrack('brazo.rotation[x]', [0, 1], [0, 1]),
  ]);
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(prepare(model, clip)).play();
  mixer.update(0.5);
  expect(bone.position.y).toBeCloseTo(0.625);
  expect(bone.rotation.x).toBeCloseTo(0.5);

  const rig = [{ targetName: 'brazo', isBone: true, keyframes: [{ id: 'k', time: 0, easing: 'ease' as const, values: { posX: 0, posY: 0, posZ: 0, rotX: 10, rotY: 0, rotZ: 0, scale: 1 } }] }];
  const out = generateAnimationExport('threejs-tsx', [], 2, true, rig);
  expect(out).toContain('prepareClip(gltf.scene');
  expect(ts.transpileModule(out, { compilerOptions: { jsx: ts.JsxEmit.React }, reportDiagnostics: true }).diagnostics).toEqual([]);
});
