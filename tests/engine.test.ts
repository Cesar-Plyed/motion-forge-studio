import { describe, expect, it } from 'vitest';
import { DEFAULT_KEYFRAME_VALUES as base, evaluateTrackAtTime } from '../src/engine/animator';
import { deleteNodeById, findNodeById } from '../src/engine/domParser';
import type { AnimationTrack, CanvasNode } from '../src/types/studio';

const track: AnimationTrack = {
  nodeId: 'a', label: 'a', delay: 1,
  keyframes: [
    { id: '1', time: 0, easing: 'ease-out', values: { ...base, x: 0 } },
    { id: '2', time: 2, easing: 'ease-out', values: { ...base, x: 100 } },
  ],
};
const node = (id: string, children: CanvasNode[] = []): CanvasNode => ({
  id, tag: 'div', name: id, classes: '', text: '', attrs: {}, inlineStyle: {}, children,
});

describe('animación', () => {
  it('respeta el delay y los extremos', () => {
    expect(evaluateTrackAtTime(track, 0.5).x).toBe(0);
    expect(evaluateTrackAtTime(track, 10).x).toBe(100);
  });
  it('interpola entre keyframes', () => {
    const { x } = evaluateTrackAtTime(track, 2);
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThan(100);
  });
});

describe('capas', () => {
  it('borra un nodo anidado sin mutar el original', () => {
    const tree = [node('root', [node('hijo')])];
    expect(findNodeById(deleteNodeById(tree, 'hijo'), 'hijo')).toBeNull();
    expect(findNodeById(tree, 'hijo')).not.toBeNull();
  });
});
