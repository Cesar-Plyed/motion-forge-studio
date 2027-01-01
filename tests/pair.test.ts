import { describe, it, expect } from 'vitest';
import { motionPair } from '../src/engine/pair';
import type { CanvasNode } from '../src/types/studio';

const n = (id: string, children: CanvasNode[] = [], attrs: Record<string, string> = {}) =>
  ({ id, tag: 'div', children, attrs }) as unknown as CanvasNode;
const tree = [n('root', [n('title'), n('model', [], { 'data-model3d': '/a.glb' })])];

describe('motionPair', () => {
  it('empareja contenedor y modelo al seleccionar cualquiera', () => {
    for (const id of ['root', 'model']) {
      const pair = motionPair(tree, id)!;
      expect([pair.container.id, pair.model.id]).toEqual(['root', 'model']);
    }
  });
  it('no empareja elementos sin 3D', () => {
    expect(motionPair(tree, 'title')).toBeNull();
    expect(motionPair(tree, null)).toBeNull();
  });
});
