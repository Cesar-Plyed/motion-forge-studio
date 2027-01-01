/** Bloque que dibuja los modelos 3D en la página final (React). El editor lo administra al guardar. */
import type { CanvasNode, FrameworkId, RigTrack } from '../types/studio';

const BLOCK = /\n*\/\/ mf-3d:start\n[\s\S]*?\/\/ mf-3d:end(\r?\n)?/;
const CALL = /^[ \t]*useMf3d\(\); \/\/ mf-3d\r?\n/gm;

export const modelPaths = (nodes: CanvasNode[]): string[] =>
  nodes.flatMap((n) => [...(n.attrs['data-model3d'] ? [n.attrs['data-model3d']] : []), ...modelPaths(n.children)]);

export interface Model3dAnim { rigTracks: RigTrack[]; duration: number; loop: boolean; target: string | null }

export function write3d(code: string, fw: FrameworkId, nodes: CanvasNode[], anim: Model3dAnim, typed: boolean): string {
  if (fw !== 'react') return code;
  const paths = modelPaths(nodes);
  const had = BLOCK.test(code);
  const clean = had ? code.replace(BLOCK, '\n').replace(CALL, '') : code;
  if (!paths.length) return clean;
  const at = clean.search(/^[ \t]*return\s*\(/m);
  if (at < 0) return code;
  const indent = clean.slice(at).match(/^[ \t]*/)![0];
  const withCall = `${clean.slice(0, at)}${indent}useMf3d(); // mf-3d\n${clean.slice(at)}`;
  return `${withCall.replace(/\n+$/, '')}\n\n${block(paths, anim, typed)}`;
}

function block(paths: string[], anim: Model3dAnim, typed: boolean): string {
  const t = (type: string) => (typed ? type : '');
  const ext = (e: string) => paths.some((p) => p.toLowerCase().endsWith(e));
  const gltf = paths.some((p) => /\.(glb|gltf)$/i.test(p));
  const imports = [
    gltf && "import { GLTFLoader as MfGLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';",
    ext('.fbx') && "import { FBXLoader as MfFBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';",
    ext('.obj') && "import { OBJLoader as MfOBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';",
  ].filter(Boolean).join('\n');
  const loader = [
    ext('.fbx') && "/\\.fbx$/i.test(src) ? new MfFBXLoader()",
    ext('.obj') && "/\\.obj$/i.test(src) ? new MfOBJLoader()",
  ].filter(Boolean).join(' : ');
  const fallback = gltf ? 'new MfGLTFLoader()' : 'null';
  const config = {
    duration: Math.max(0.1, anim.duration),
    loop: anim.loop,
    target: anim.target && paths.includes(anim.target) ? anim.target : null,
    tracks: anim.rigTracks.map((r) => ({
      name: r.targetName,
      keys: [...r.keyframes].sort((a, b) => a.time - b.time).map((k) => ({ time: k.time, values: k.values })),
    })),
  };

  return `// mf-3d:start
import { useEffect as useMf3dEffect } from 'react';
import * as MfThree from 'three';
${imports}

function useMf3d() {
  useMf3dEffect(() => {
    const cfg${t(': any')} = ${JSON.stringify(config)};
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const keys = ['posX', 'posY', 'posZ', 'rotX', 'rotY', 'rotZ', 'scale'];
    const rad = MfThree.MathUtils.degToRad;
    const pose = (list${t(': any[]')}, time${t(': number')}) => {
      const i = list.findIndex((k) => k.time >= time);
      if (i === 0) return list[0].values;
      if (i < 0) return list[list.length - 1].values;
      const a = list[i - 1];
      const b = list[i];
      const x = (time - a.time) / Math.max(0.0001, b.time - a.time);
      const p = x * x * (3 - 2 * x);
      return Object.fromEntries(keys.map((k) => [k, a.values[k] + (b.values[k] - a.values[k]) * p]));
    };

    const stops = Array.from(document.querySelectorAll${t('<HTMLElement>')}('[data-model3d]'), (host) => {
      const src = host.getAttribute('data-model3d') || '';
      const renderer = new MfThree.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
      host.appendChild(renderer.domElement);
      const scene = new MfThree.Scene();
      scene.add(new MfThree.HemisphereLight(0xffffff, 0x444466, 3));
      const camera = new MfThree.PerspectiveCamera(40, 1, 0.1, 100);
      camera.position.set(0, 0, 3.8);
      const pivot = new MfThree.Group();
      scene.add(pivot);
      const bones${t(': any[]')} = [];
      const resize = () => {
        const w = host.clientWidth || 240;
        const h = host.clientHeight || 240;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      const observer = new ResizeObserver(resize);
      observer.observe(host);
      resize();

      const loader${t(': any')} = ${loader ? `${loader} : ${fallback}` : fallback};
      loader.load(src, (res${t(': any')}) => {
        const obj = res.scene || res;
        const size = new MfThree.Box3().setFromObject(obj).getSize(new MfThree.Vector3());
        obj.scale.multiplyScalar(2 / Math.max(size.x, size.y, size.z, 0.001));
        obj.position.sub(new MfThree.Box3().setFromObject(obj).getCenter(new MfThree.Vector3()));
        pivot.add(obj);
        obj.traverse((c${t(': any')}) => { if (c.isBone) bones.push({ bone: c, rest: c.clone(false) }); });
      }, undefined, (err${t(': unknown')}) => console.error('No se pudo cargar ' + src, err));

      const start = performance.now();
      const animated = !cfg.target || cfg.target === src;
      renderer.setAnimationLoop(() => {
        const elapsed = still ? 0 : (performance.now() - start) / 1000;
        const time = cfg.loop ? elapsed % cfg.duration : Math.min(elapsed, cfg.duration);
        pivot.position.set(0, 0, 0);
        pivot.rotation.set(0, 0, 0);
        pivot.scale.setScalar(1);
        for (const { bone, rest } of bones) {
          bone.position.copy(rest.position);
          bone.rotation.copy(rest.rotation);
          bone.scale.copy(rest.scale);
        }
        for (const track of animated ? cfg.tracks : []) {
          const target = track.name === '__root__' ? pivot : bones.find((b) => b.bone.name === track.name)?.bone;
          if (!target || !track.keys.length) continue;
          const v${t(': any')} = pose(track.keys, time);
          target.position.x += v.posX;
          target.position.y += v.posY;
          target.position.z += v.posZ;
          target.rotation.x += rad(v.rotX);
          target.rotation.y += rad(v.rotY);
          target.rotation.z += rad(v.rotZ);
          target.scale.multiplyScalar(v.scale);
        }
        // El efecto scroll deja aquí cuántos grados girar.
        const axis = host.dataset.mfAxis;
        if (axis === 'x' || axis === 'y' || axis === 'z') pivot.rotation[axis] += rad(Number(host.dataset.mfTurn) || 0);
        renderer.render(scene, camera);
      });

      return () => {
        renderer.setAnimationLoop(null);
        observer.disconnect();
        renderer.dispose();
        renderer.domElement.remove();
      };
    });

    return () => stops.forEach((stop) => stop());
  }, []);
}
// mf-3d:end
`;
}
