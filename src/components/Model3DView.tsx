import { loadModel } from '../services/models';
import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { evaluateRigTrackAtTime } from '../engine/rig';
import type { RigTrack } from '../types/studio';

export interface Spin { axis: 'x' | 'y' | 'z'; degrees: number }

interface Props {
  url: string;
  format: string;
  rigTracks?: RigTrack[];
  time?: number;
  /** Giro por scroll. Sin `progress`, se toma del scroll de la ventana que contiene el modelo. */
  spin?: Spin;
  progress?: number;
}

export const Model3DView: React.FC<Props> = ({ url, format, rigTracks, time = 0, spin, progress }) => {
  const ref = useRef<HTMLDivElement>(null);
  const draw = useRef<() => void>(() => {});
  const live = useRef({ rigTracks, time, spin, progress });
  live.current = { rigTracks, time, spin, progress };

  useEffect(() => {
    const host = ref.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
    catch { host.textContent = 'Este navegador no puede mostrar 3D'; return; }
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x444466, 3));
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 0, 3.8);
    const pivot = new THREE.Group();
    scene.add(pivot);
    const bones: { bone: THREE.Object3D; rest: THREE.Object3D }[] = [];
    let alive = true;

    const render = () => {
      const { rigTracks: tracks = [], time: t, spin: s, progress: p } = live.current;
      pivot.position.set(0, 0, 0);
      pivot.rotation.set(0, 0, 0);
      pivot.scale.setScalar(1);
      for (const { bone, rest } of bones) {
        bone.position.copy(rest.position);
        bone.rotation.copy(rest.rotation);
        bone.scale.copy(rest.scale);
      }
      for (const track of tracks) {
        if (!track.keyframes.length) continue;
        const v = evaluateRigTrackAtTime(track, t);
        const root = track.targetName === '__root__';
        const target = root ? pivot : bones.find((b) => b.bone.name === track.targetName)?.bone;
        if (!target) continue;
        target.position.add(new THREE.Vector3(v.posX, v.posY, v.posZ));
        target.rotation.x += THREE.MathUtils.degToRad(v.rotX);
        target.rotation.y += THREE.MathUtils.degToRad(v.rotY);
        target.rotation.z += THREE.MathUtils.degToRad(v.rotZ);
        target.scale.multiplyScalar(v.scale);
      }
      if (s) {
        const doc = host.ownerDocument;
        const max = doc.documentElement.scrollHeight - (doc.defaultView?.innerHeight ?? 0);
        const at = p ?? (max > 0 ? (doc.defaultView?.scrollY ?? 0) / max : 0);
        pivot.rotation[s.axis] += THREE.MathUtils.degToRad(at * s.degrees);
      }
      renderer.render(scene, camera);
    };
    draw.current = render;

    const resize = () => {
      const w = host.clientWidth || 240;
      const h = host.clientHeight || 240;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    const win = host.ownerDocument.defaultView;
    win?.addEventListener('scroll', render, { passive: true });

    const loader = format === 'fbx' ? new FBXLoader() : format === 'obj' ? new OBJLoader() : new GLTFLoader();
    loadModel(url).then((src): Promise<any> => loader.loadAsync(src)).then((res: any) => {
      if (!alive) return;
      const obj: THREE.Object3D = res.scene ?? res;
      const size = new THREE.Box3().setFromObject(obj).getSize(new THREE.Vector3());
      obj.scale.multiplyScalar(2 / Math.max(size.x, size.y, size.z, 0.001));
      obj.position.sub(new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3()));
      pivot.add(obj);
      obj.traverse((c) => {
        if ((c as THREE.Bone).isBone) bones.push({ bone: c, rest: c.clone(false) });
      });
      render();
    }).catch(() => { host.textContent = 'Vuelve a importar el modelo 3D'; });

    return () => {
      alive = false;
      observer.disconnect();
      win?.removeEventListener('scroll', render);
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [url, format]);

  useEffect(() => draw.current(), [rigTracks, time, spin?.axis, spin?.degrees, progress]);

  return <div ref={ref} role="img" aria-label="Modelo 3D" className="w-full h-full pointer-events-none" />;
};
