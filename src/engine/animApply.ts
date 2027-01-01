/** Animaciones guardadas en el propio archivo, en un bloque que el editor administra (reproducción: React). */
import type { AnimationTrack, CanvasNode, FrameworkId, RigTrack } from '../types/studio';
import { parseCodeToNodes } from './domParser';
import { bezierToCss } from './animator';

export interface Anim { tracks: AnimationTrack[]; duration: number; loop: boolean; rigTracks: RigTrack[] }
const BLOCK = /\n*\/\/ mf-anim:start (\{.*\})\r?\n[\s\S]*?\/\/ mf-anim:end(\r?\n)?/;
const CALL = /^[ \t]*useMfAnim\(\); \/\/ mf-anim\r?\n/gm;

export function readAnimations(code: string): Anim | null {
  try { return JSON.parse(code.match(BLOCK)?.[1] ?? 'null'); } catch { return null; }
}

const pathOf = (nodes: CanvasNode[], id: string): number[] | null => {
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].id === id) return [i];
    const sub = pathOf(nodes[i].children, id);
    if (sub) return [i, ...sub];
  }
  return null;
};
const nodeAt = (nodes: CanvasNode[], [i, ...rest]: number[]): CanvasNode | undefined =>
  rest.length ? nodeAt(nodes[i]?.children ?? [], rest) : nodes[i];

/** Añade solo el atributo, sin reformatear: prueba cada etiqueta y verifica releyendo el archivo. */
function mark(code: string, nodes: CanvasNode[], path: number[], fw: FrameworkId): string | null {
  const node = nodeAt(nodes, path)!;
  for (const m of code.matchAll(new RegExp(`<${node.tag}(?=[\\s/>])`, 'gi'))) {
    const at = m.index! + m[0].length;
    const next = `${code.slice(0, at)} data-mf-id="${node.id}"${code.slice(at)}`;
    if (nodeAt(parseCodeToNodes(next, fw).nodes, path)?.id === node.id) return next;
  }
  return null;
}

export function writeAnimations(code: string, fw: FrameworkId, nodes: CanvasNode[], anim: Anim): { code: string; failed: boolean } {
  if (fw !== 'react') return { code, failed: false };
  let out = code.replace(BLOCK, '\n').replace(CALL, '');
  const live = anim.tracks.filter((t) => t.keyframes.length && pathOf(nodes, t.nodeId));
  if (!live.length && !anim.rigTracks.length) return { code: readAnimations(code) ? out : code, failed: false };
  for (const t of live) {
    if (out.includes(`data-mf-id="${t.nodeId}"`)) continue;
    const marked = mark(out, nodes, pathOf(nodes, t.nodeId)!, fw);
    if (!marked) return { code, failed: true };
    out = marked;
  }
  const at = out.search(/^[ \t]*return\s*\(/m);
  if (at < 0) return { code, failed: true };
  const indent = out.slice(at).match(/^[ \t]*/)![0];
  out = `${out.slice(0, at)}${indent}useMfAnim(); // mf-anim\n${out.slice(at)}`;

  const total = Math.max(0.1, anim.duration);
  const plays = live.map((t) => {
    const frames = [...t.keyframes].sort((a, b) => a.time - b.time).map((k, i, all) => ({
      offset: Math.min(1, (k.time + (t.delay || 0)) / total),
      translate: `${k.values.x}px ${k.values.y}px`, scale: `${k.values.scale}`,
      rotate: `${k.values.rotate}deg`, opacity: k.values.opacity, easing: bezierToCss((all[i + 1] ?? k).easing, (all[i + 1] ?? k).bezier),
      ...(k.values.color && { color: k.values.color }), ...(k.values.background && { background: k.values.background }),
    }));
    if (frames[0].offset > 0) frames.unshift({ ...frames[0], offset: 0 });
    if (frames[frames.length - 1].offset < 1) frames.push({ ...frames[frames.length - 1], offset: 1 });
    return { id: t.nodeId, frames };
  });
  // Solo 3D: se guardan los datos sin código de reproducción (un [] vacío no compila en TypeScript).
  const block = !plays.length ? `// mf-anim:start ${JSON.stringify(anim)}
function useMfAnim() {}
// mf-anim:end
` : `// mf-anim:start ${JSON.stringify(anim)}
import { useEffect as useMfAnimEffect } from 'react';

function useMfAnim() {
  useMfAnimEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const running = ${JSON.stringify(plays)}.map((p) =>
      document.querySelector('[data-mf-id="' + p.id + '"]')?.animate(p.frames, { duration: ${total * 1000}, iterations: ${anim.loop ? 'Infinity' : 1}, fill: 'both' }));
    return () => running.forEach((a) => a?.cancel());
  }, []);
}
// mf-anim:end
`;
  return { code: `${out.replace(/\n+$/, '')}\n\n${block}`, failed: false };
}
