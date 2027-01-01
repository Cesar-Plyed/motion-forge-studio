/** Pone el modelo animado dentro del proyecto (React o Angular). Solo necesita `three`. */
import type { AnimationTrack, FrameworkId, ImportedModel3D, ProjectInfo, RigTrack } from '../types/studio';
import { generateAnimationExport } from '../exporters/animationExporters';
import { loadModel, modelPath } from './models';
import { readLocalFile } from './localFs';
import { writeProjectFiles, type Files } from './projectFiles';

const mount = (url: string) => `import * as THREE from 'three';
import { loadAndAnimateModel3D } from './modelo-clip';

export function montarModelo(host: HTMLElement, url = '${url}'): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.05, 200);
  camera.position.set(2.4, 2, 3.4);
  camera.lookAt(0, 0.9, 0);
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(4, 7, 5);
  scene.add(new THREE.HemisphereLight(0xe0e7ff, 0x0f172a, 1.3), sun);
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
  host.appendChild(renderer.domElement);
  const observer = new ResizeObserver(() => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  });
  observer.observe(host);
  const clock = new THREE.Clock();
  let mixer: THREE.AnimationMixer | undefined;
  loadAndAnimateModel3D(scene, url).then((r) => { mixer = r.mixer; }).catch(console.error);
  renderer.setAnimationLoop(() => {
    const delta = clock.getDelta();
    mixer?.update(delta);
    renderer.render(scene, camera);
  });
  return () => {
    renderer.setAnimationLoop(null);
    observer.disconnect();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
`;

const REACT = `import { useEffect, useRef } from 'react';
import { montarModelo } from './montar-modelo';

export default function Modelo3D() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => montarModelo(ref.current!), []);
  return <div ref={ref} style={{ width: '100%', height: 420 }} />;
}
`;

const ANGULAR = `import { AfterViewInit, Component, ElementRef, OnDestroy, inject } from '@angular/core';
import { montarModelo } from './montar-modelo';

@Component({ selector: 'app-modelo-3d', standalone: true, template: '', styles: [':host{display:block;height:420px}'] })
export class Modelo3dComponent implements AfterViewInit, OnDestroy {
  private host: ElementRef<HTMLElement> = inject(ElementRef);
  private stop?: () => void;
  ngAfterViewInit() { this.stop = montarModelo(this.host.nativeElement); }
  ngOnDestroy() { this.stop?.(); }
}
`;

export async function addModelToProject(
  project: ProjectInfo, framework: FrameworkId, model: ImportedModel3D,
  anim: { tracks: AnimationTrack[]; rigTracks: RigTrack[]; duration: number; loop: boolean }
): Promise<string> {
  if (framework !== 'react' && framework !== 'angular') throw new Error('Por ahora solo para proyectos React o Angular.');
  if (model.format !== 'glb') throw new Error('Importa primero tu modelo en formato .glb.');
  if (!anim.rigTracks.length) throw new Error('Crea al menos un keyframe en 3D Rig.');
  const read = async (rel: string) => {
    const sep = project.rootPath.includes('\\') ? '\\' : '/';
    return (await readLocalFile(`${project.rootPath}${sep}${rel}`)).content;
  };
  const pkg = JSON.parse(await read('package.json'));
  const ng = framework === 'angular';
  // Angular anterior a la carpeta public/ sirve los archivos desde src/assets.
  const assets = ng && !(await read('angular.json').catch(() => '')).includes('"public"');
  const file = modelPath(model.name).split('/').pop()!;
  const target = `${assets ? 'src/assets' : 'public'}/models/${file}`;
  const url = `${assets ? 'assets/' : ng ? '' : '/'}models/${file}`;
  const base = ng ? 'src/app/motionforge' : 'src/components/motionforge';
  const source = model.url ?? (await loadModel(modelPath(model.name)));
  const files: Files = {
    [target]: new Uint8Array(await (await fetch(source)).arrayBuffer()),
    [`${base}/modelo-clip.ts`]: generateAnimationExport('threejs-ts', anim.tracks, anim.duration, anim.loop, anim.rigTracks, model),
    [`${base}/montar-modelo.ts`]: mount(url),
    [`${base}/${ng ? 'modelo-3d.component.ts' : 'Modelo3D.tsx'}`]: ng ? ANGULAR : REACT,
  };
  const needs = !pkg.dependencies?.three;
  if (needs) {
    pkg.dependencies = { ...pkg.dependencies, three: '^0.170.0' };
    pkg.devDependencies = { ...pkg.devDependencies, '@types/three': '^0.170.0' };
    files['package.json'] = `${JSON.stringify(pkg, null, 2)}\n`;
  }
  await writeProjectFiles(project, files, true);
  const use = ng ? 'agrega Modelo3dComponent a «imports» y escribe <app-modelo-3d />' : 'importa Modelo3D y escribe <Modelo3D />';
  return `Listo, en ${base}.\n${needs ? 'Ejecuta npm install. ' : ''}En tu página, ${use}.`;
}
