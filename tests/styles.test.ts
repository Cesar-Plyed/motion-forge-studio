import { describe, expect, it } from 'vitest';
import { mergeClasses, toggleClasses, dedupeClasses } from '../src/engine/classConflicts';
import { evaluateTrackAtTime } from '../src/engine/animator';
import { trackToCss } from '../src/exporters/componentExporter';
import { parseAnimationCss } from '../src/exporters/parseAnimationCss';
import type { AnimationTrack } from '../src/types/studio';

describe('clases exclusivas', () => {
  it('deja un solo fondo', () => {
    expect(mergeClasses('p-4 bg-slate-100', 'bg-blue-200')).toBe('p-4 bg-blue-200');
    expect(dedupeClasses('bg-slate-100 hover:bg-red-500 bg-blue-200')).toBe('hover:bg-red-500 bg-blue-200');
  });
  it('no confunde tamaño con color de texto', () => {
    expect(mergeClasses('text-xl text-white', 'text-slate-900')).toBe('text-xl text-slate-900');
  });
  it('respeta ejes de espaciado y permite quitar', () => {
    expect(mergeClasses('px-6 py-3', 'p-4')).toBe('p-4');
    expect(toggleClasses('p-4 rounded-xl', 'rounded-xl')).toBe('p-4');
  });
});

describe('animación de color', () => {
  const v = { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 };
  const track: AnimationTrack = {
    nodeId: 'a', label: 'a', delay: 0,
    keyframes: [
      { id: '1', time: 0, easing: 'linear', values: { ...v, color: '#000000', background: 'rgb(255, 0, 0)' } },
      { id: '2', time: 1, easing: 'linear', values: { ...v, color: '#ffffff', background: '#0000ff' } },
    ],
  };
  it('interpola', () => {
    expect(evaluateTrackAtTime(track, 0.5).color).toBe('#808080');
    expect(evaluateTrackAtTime(track, 0.5).background).toBe('#800080');
  });
  it('sobrevive la ida y vuelta por CSS', () => {
    const back = parseAnimationCss(trackToCss(track, 1, false), [track])!;
    expect(back.tracks[0].keyframes[1].values).toMatchObject({ color: '#ffffff', background: '#0000ff' });
  });
});
