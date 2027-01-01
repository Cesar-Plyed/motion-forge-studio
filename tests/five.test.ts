// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { createElement, act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { parseCodeToNodes } from '../src/engine/domParser';
import { readAnimations, writeAnimations } from '../src/engine/animApply';
import { saveAs } from '../src/services/saveAs';
import { pageHtml } from '../src/components/BrowserFrame';
import { Viewport3D } from '../src/components/Viewport3D';

vi.mock('three', async (orig) => ({
  ...(await orig<typeof import('three')>()),
  WebGLRenderer: class { domElement = document.createElement('canvas'); setPixelRatio() {} setSize() {} render() {} dispose() {} },
}));
vi.mock('three/examples/jsm/controls/OrbitControls.js', () => ({
  OrbitControls: class { target = { set() {} }; update() {} dispose() {} },
}));
vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class { loadAsync = async () => ({ scene: new THREE.Group(), animations: [] }); },
}));

const src = `export default function A() {
  // <h1> en comentario
  return (
    <div className="p-4">
      <h1   className="x">Uno</h1>
      <h1>Dos</h1>
    </div>
  );
}
`;

test('1: la animación viaja en el archivo sin reformatearlo', () => {
  const { nodes } = parseCodeToNodes(src, 'react');
  const id = nodes[0].children[1].id;
  const values = { x: 10, y: 0, scale: 1, rotate: 0, opacity: 1 };
  const anim = { tracks: [{ nodeId: id, label: 'h', delay: 0, keyframes: [{ id: 'k', time: 1, easing: 'ease' as const, values }] }], duration: 2, loop: true, rigTracks: [] };
  const first = writeAnimations(src, 'react', nodes, anim);
  expect(first.failed).toBe(false);
  expect(first.code).toContain(`<h1 data-mf-id="${id}">Dos`);
  expect(first.code).toContain('<h1   className="x">Uno');
  const again = parseCodeToNodes(first.code, 'react').nodes;
  expect(again[0].children[1].id).toBe(id);
  expect(readAnimations(first.code)).toEqual(anim);
  expect(writeAnimations(first.code, 'react', again, anim).code).toBe(first.code);
  const removed = writeAnimations(first.code, 'react', again, { ...anim, tracks: [] }).code;
  expect(removed).not.toContain('mf-anim');
});

test('2: «Guardar como» escribe con el selector y respeta cancelar', async () => {
  const write = vi.fn();
  (window as any).showSaveFilePicker = async () => ({ createWritable: async () => ({ write, close: async () => {} }) });
  expect(await saveAs('hola', 'Vista.tsx')).toEqual({ kind: 'picker' });
  expect(write).toHaveBeenCalledWith('hola');
  (window as any).showSaveFilePicker = async () => { throw Object.assign(new Error(), { name: 'AbortError' }); };
  expect(await saveAs('hola', 'Vista.tsx')).toBeNull();
});

test('3: volver a 3D restaura el modelo sin duplicar la capa', async () => {
  (globalThis as any).ResizeObserver = class { observe() {} disconnect() {} };
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const loaded = vi.fn();
  const props = { currentTime: 0, duration: 2, rigTracks: [], onModelLoaded: loaded, onUpsertRigKeyframe() {}, onReplaceRigTracks() {}, onChangeDuration() {},
    modelInfo: { name: 'robot.glb', format: 'glb' as const, url: 'blob:x', bones: [], embeddedClips: [] } };
  for (let i = 0; i < 2; i++) {
    const root = createRoot(host);
    await act(async () => { root.render(createElement(Viewport3D, props)); });
    expect(host.textContent).toContain('"robot.glb" cargado');
    act(() => root.unmount());
  }
  expect(loaded).not.toHaveBeenCalled();
});

test('4: Tailwind local primero, CDN solo de respaldo', () => {
  const html = pageHtml(true, false);
  expect(html.indexOf('/vendor/tailwind.js')).toBeGreaterThan(0);
  expect(html.indexOf('/vendor/tailwind.js')).toBeLessThan(html.indexOf('cdn.tailwindcss.com'));
});

test('5: la ventana de escritorio permite arrastrar en Windows', () => {
  expect(JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')).app.windows[0].dragDropEnabled).toBe(false);
});
