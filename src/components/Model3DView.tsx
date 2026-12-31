import { loadModel } from '../services/models';
import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

export const Model3DView: React.FC<{ url: string; format: string }> = ({ url, format }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(240, 240);
    renderer.domElement.style.cssText = 'width:100%;height:100%';
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x444466, 3));
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 0, 4);
    let alive = true;
    const loader = format === 'fbx' ? new FBXLoader() : format === 'obj' ? new OBJLoader() : new GLTFLoader();
    loadModel(url).then((src): Promise<any> => loader.loadAsync(src)).then((res: any) => {
      if (!alive) return;
      const obj: THREE.Object3D = res.scene ?? res;
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const s = 2.4 / Math.max(size.x, size.y, size.z, 0.001);
      obj.scale.multiplyScalar(s);
      obj.position.sub(box.getCenter(new THREE.Vector3()).multiplyScalar(s));
      scene.add(obj);
      renderer.render(scene, camera);
    }).catch(() => { host.textContent = 'Vuelve a importar el modelo 3D'; });
    return () => { alive = false; renderer.dispose(); renderer.domElement.remove(); };
  }, [url, format]);
  return <div ref={ref} role="img" aria-label="Modelo 3D" className="w-full h-full pointer-events-none" />;
};
