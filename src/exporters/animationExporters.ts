import type {
  AnimationTrack,
  ExportEngineId,
  ImportedModel3D,
  RigTrack,
} from '../types/studio';
import { trackToCss } from './componentExporter';

const colorProps = (v: { color?: string; background?: string }) =>
  `${v.color ? `, color: '${v.color}'` : ''}${v.background ? `, backgroundColor: '${v.background}'` : ''}`;
const colorList = (keys: { values: { color?: string; background?: string } }[], from: 'color' | 'background', prop: string) =>
  keys.some((k) => k.values[from]) ? `\n    ${prop}: ${JSON.stringify(keys.map((k) => k.values[from]))},` : '';
import { getBezierForEasing } from '../engine/animator';

export interface ExportEngineSpec {
  id: ExportEngineId;
  label: string;
  status: 'active' | 'planned';
  language: string;
  description: string;
}

export const EXPORT_ENGINES: ExportEngineSpec[] = [
  { id: 'component', label: 'Componente animado', status: 'active', language: 'tsx',
    description: 'Marcado y animación juntos, según el framework y la librería de diseño seleccionados.' },
  {
    id: 'css-tailwind',
    label: 'CSS @keyframes + Tailwind',
    status: 'active',
    language: 'css',
    description: 'Genera @keyframes estándar y configuración lista para Tailwind CSS.',
  },
  {
    id: 'framer-motion',
    label: 'Framer Motion',
    status: 'active',
    language: 'tsx',
    description: 'Componente React <motion.div> con tiempos, valores y curvas cubic-bezier.',
  },
  {
    id: 'gsap',
    label: 'GSAP Timeline',
    status: 'active',
    language: 'ts',
    description: 'Secuencia gsap.timeline() con timestamps exactos y soporte de loop.',
  },
  {
    id: 'animejs',
    label: 'Anime.js',
    status: 'active',
    language: 'js',
    description: 'Animación por keyframes compatible con Anime.js v3/v4.',
  },
  {
    id: 'react-spring',
    label: 'React Spring',
    status: 'active',
    language: 'tsx',
    description: 'Hook useSpring con encadenamiento async de keyframes.',
  },
  {
    id: 'threejs-ts',
    label: 'Three.js + Rig (.ts)',
    status: 'active',
    language: 'ts',
    description: 'Módulo TypeScript (.ts) con AnimationClip para mallas 3D y huesos de Rig.',
  },
  {
    id: 'threejs-tsx',
    label: 'React Three Fiber (.tsx)',
    status: 'active',
    language: 'tsx',
    description: 'Componente React (.tsx) listo para usar con GLTFLoader, Rig y useFrame.',
  },
  {
    id: 'rive',
    label: 'Rive (.riv State Machine)',
    status: 'planned',
    language: 'json',
    description: 'Próxima fase: exportación de máquina de estados e integración Rive.',
  },
  {
    id: 'lottie',
    label: 'Lottie / dotLottie',
    status: 'planned',
    language: 'json',
    description: 'Próxima fase: compilador JSON schema Lottie / .lottie.',
  },
];

function sanitizeName(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '-');
}

function buildThreeJsKeyframesBlock(
  tracks: AnimationTrack[],
  rigTracks: RigTrack[],
  totalDur: number
): string {
  const lines: string[] = [];

  if (rigTracks.length > 0) {
    lines.push(`  const keyframeTracks: THREE.KeyframeTrack[] = [];`);
    for (const rt of rigTracks) {
      const sorted = [...rt.keyframes].sort((a, b) => a.time - b.time);
      if (sorted.length === 0) continue;
      const times = sorted.map((k) => Number(k.time.toFixed(3)));
      const prefix = rt.targetName === '__root__' ? '' : `${rt.targetName}`;
      const posTrackName = prefix ? `${prefix}.position` : '.position';
      const rotXName = prefix ? `${prefix}.rotation[x]` : '.rotation[x]';
      const rotYName = prefix ? `${prefix}.rotation[y]` : '.rotation[y]';
      const rotZName = prefix ? `${prefix}.rotation[z]` : '.rotation[z]';
      const scaleName = prefix ? `${prefix}.scale` : '.scale';

      const posVals = sorted.flatMap((k) => [k.values.posX, k.values.posY, k.values.posZ]);
      const rotXVals = sorted.map((k) => Number(((k.values.rotX * Math.PI) / 180).toFixed(4)));
      const rotYVals = sorted.map((k) => Number(((k.values.rotY * Math.PI) / 180).toFixed(4)));
      const rotZVals = sorted.map((k) => Number(((k.values.rotZ * Math.PI) / 180).toFixed(4)));
      const scaleVals = sorted.flatMap((k) => [k.values.scale, k.values.scale, k.values.scale]);

      lines.push(`  // Rig target: ${rt.targetName}`);
      lines.push(
        `  keyframeTracks.push(new THREE.VectorKeyframeTrack('${posTrackName}', ${JSON.stringify(times)}, ${JSON.stringify(posVals)}));`
      );
      lines.push(
        `  keyframeTracks.push(new THREE.NumberKeyframeTrack('${rotXName}', ${JSON.stringify(times)}, ${JSON.stringify(rotXVals)}));`
      );
      lines.push(
        `  keyframeTracks.push(new THREE.NumberKeyframeTrack('${rotYName}', ${JSON.stringify(times)}, ${JSON.stringify(rotYVals)}));`
      );
      lines.push(
        `  keyframeTracks.push(new THREE.NumberKeyframeTrack('${rotZName}', ${JSON.stringify(times)}, ${JSON.stringify(rotZVals)}));`
      );
      lines.push(
        `  keyframeTracks.push(new THREE.VectorKeyframeTrack('${scaleName}', ${JSON.stringify(times)}, ${JSON.stringify(scaleVals)}));`
      );
    }
    lines.push(`  return new THREE.AnimationClip('MotionForgeRigClip', ${totalDur}, keyframeTracks);`);
    return lines.join('\n');
  }

  // Fallback: convert 2D tracks into a 3D AnimationClip
  const primary = tracks[0];
  const sorted = [...primary.keyframes].sort((a, b) => a.time - b.time);
  const times = sorted.map((k) => Number((k.time + (primary.delay || 0)).toFixed(3)));
  const posVals = sorted.flatMap((k) => [
    Number((k.values.x / 100).toFixed(3)),
    Number((-k.values.y / 100).toFixed(3)),
    0,
  ]);
  const scaleVals = sorted.flatMap((k) => [k.values.scale, k.values.scale, k.values.scale]);
  const rotZVals = sorted.map((k) => Number(((k.values.rotate * Math.PI) / 180).toFixed(4)));

  return `  const times = ${JSON.stringify(times)};
  return new THREE.AnimationClip('${sanitizeName(primary.nodeId)}', ${totalDur}, [
    new THREE.VectorKeyframeTrack('.position', times, ${JSON.stringify(posVals)}),
    new THREE.VectorKeyframeTrack('.scale', times, ${JSON.stringify(scaleVals)}),
    new THREE.NumberKeyframeTrack('.rotation[z]', times, ${JSON.stringify(rotZVals)}),
  ]);`;
}

/** Código que acompaña a la exportación: iguala el encuadre del editor y aplica los keyframes sobre la pose original. */
export const REST_HELPER = `function prepareClip(model: THREE.Object3D, clip: THREE.AnimationClip): THREE.AnimationClip {
  if (!model.userData.mfReady) {
    model.userData.mfReady = true;
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    model.scale.multiplyScalar(2 / Math.max(size.x, size.y, size.z, 0.001));
    const box = new THREE.Box3().setFromObject(model);
    const center = box.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= box.min.y;
  }
  const out = clip.clone();
  for (const t of out.tracks) {
    const { nodeName, propertyName, propertyIndex } = THREE.PropertyBinding.parseTrackName(t.name);
    const node = THREE.PropertyBinding.findNode(model, nodeName);
    if (!node) continue;
    const rest = Reflect.get(node, propertyName);
    t.values = t.values.map((v, i) =>
      propertyName === 'position' ? v + rest.getComponent(i % 3)
      : propertyName === 'scale' ? v * rest.getComponent(i % 3)
      : v + rest[propertyIndex]);
  }
  return out;
}`;

export function generateAnimationExport(
  engine: ExportEngineId,
  tracks: AnimationTrack[],
  duration: number,
  loop: boolean,
  rigTracks: RigTrack[] = [],
  modelInfo: ImportedModel3D | null = null
): string {
  if (engine === 'rive' || engine === 'lottie') {
    return `// [${engine.toUpperCase()}] Módulo planificado para la siguiente fase.\n// El esquema actual del timeline ya está normalizado (${tracks.length} pista(s), ${duration}s) para compilarse aquí sin cambios de arquitectura.`;
  }

  const totalDur = Math.max(0.1, duration);

  if (engine === 'threejs-ts') {
    if (tracks.length === 0 && rigTracks.length === 0) {
      return '// Agrega keyframes en la línea de tiempo 2D o en el Animador 3D para exportar en TypeScript (.ts).';
    }
    const clipBody = buildThreeJsKeyframesBlock(tracks, rigTracks, totalDur);
    const modelFile = (modelInfo?.name || 'modelo-rigged.glb').replace(/[^\w.-]/g, '-');

    return `import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export function buildMotionForgeClip3D(): THREE.AnimationClip {
${clipBody}
}

${REST_HELPER}

export async function loadAndAnimateModel3D(
  scene: THREE.Scene,
  modelUrl = '/models/${modelFile}'
): Promise<{ model: THREE.Object3D; mixer: THREE.AnimationMixer }> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(modelUrl);
  const model = gltf.scene;
  scene.add(model);

  const mixer = new THREE.AnimationMixer(model);
  const clip = prepareClip(model, buildMotionForgeClip3D());
  const action = mixer.clipAction(clip);
  action.setLoop(${loop ? 'THREE.LoopRepeat, Infinity' : 'THREE.LoopOnce, 1'});
  action.clampWhenFinished = true;
  action.play();

  return { model, mixer }; // En tu loop: mixer.update(clock.getDelta());
}
`;
  }

  if (engine === 'threejs-tsx') {
    if (tracks.length === 0 && rigTracks.length === 0) {
      return '// Agrega keyframes en la línea de tiempo 2D o en el Animador 3D para exportar en React Three Fiber (.tsx).';
    }
    const clipBody = buildThreeJsKeyframesBlock(tracks, rigTracks, totalDur);
    const modelFile = (modelInfo?.name || 'modelo-rigged.glb').replace(/[^\w.-]/g, '-');

    return `import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export function buildMotionForgeClip3D(): THREE.AnimationClip {
${clipBody}
}

${REST_HELPER}

interface MotionForgeModel3DProps {
  url?: string;
  position?: [number, number, number];
  scale?: number;
}

export const MotionForgeModel3D: React.FC<MotionForgeModel3DProps> = ({
  url = '/models/${modelFile}',
  position = [0, 0, 0],
  scale = 1,
}) => {
  const gltf = useLoader(GLTFLoader, url);
  const mixer = useMemo(() => new THREE.AnimationMixer(gltf.scene), [gltf.scene]);

  useEffect(() => {
    const clip = prepareClip(gltf.scene, buildMotionForgeClip3D());
    const action = mixer.clipAction(clip);
    action.setLoop(${loop ? 'THREE.LoopRepeat, Infinity' : 'THREE.LoopOnce, 1'});
    action.clampWhenFinished = true;
    action.play();

    return () => {
      action.stop();
      mixer.stopAllAction();
    };
  }, [mixer]);

  useFrame((_, delta) => {
    mixer.update(delta);
  });

  return (
    <group position={position} scale={scale}>
      <primitive object={gltf.scene} />
    </group>
  );
};
`;
  }

  if (tracks.length === 0) {
    return '// Agrega al menos una pista con keyframes en la línea de tiempo para exportar.';
  }

  switch (engine) {
    case 'component':
      return '';

    case 'css-tailwind':
      return tracks.map((t) => trackToCss(t, totalDur, loop)).join('\n\n');

    case 'framer-motion': {
      const components = tracks.map((track) => {
        const sorted = [...track.keyframes].sort((a, b) => a.time - b.time);
        const times = sorted.map((k) => Number((k.time / totalDur).toFixed(3)));
        const xs = sorted.map((k) => k.values.x);
        const ys = sorted.map((k) => k.values.y);
        const scales = sorted.map((k) => k.values.scale);
        const rotates = sorted.map((k) => k.values.rotate);
        const opacities = sorted.map((k) => k.values.opacity);
        const eases = sorted.slice(1).map((k) => {
          const c = getBezierForEasing(k.easing, k.bezier);
          return [c.x1, c.y1, c.x2, c.y2];
        });

        return `// Pista: ${track.label} (${track.nodeId})
<motion.div
  initial={{ x: ${xs[0] ?? 0}, y: ${ys[0] ?? 0}, scale: ${scales[0] ?? 1}, rotate: ${rotates[0] ?? 0}, opacity: ${opacities[0] ?? 1} }}
  animate={{
    x: ${JSON.stringify(xs)},
    y: ${JSON.stringify(ys)},
    scale: ${JSON.stringify(scales)},
    rotate: ${JSON.stringify(rotates)},
    opacity: ${JSON.stringify(opacities)},${colorList(sorted, 'color', 'color')}${colorList(sorted, 'background', 'backgroundColor')}
  }}
  transition={{
    duration: ${totalDur},
    delay: ${track.delay || 0},
    times: ${JSON.stringify(times)},
    ease: ${JSON.stringify(eases)},
    repeat: ${loop ? 'Infinity' : 0},
  }}
/>`;
      });
      return `import { motion } from 'framer-motion';\n\nexport default function MotionForgeAnimation() {\n  return (\n    <>\n${components.join('\n').replace(/^\/\/ (.*)$/gm, '{/* $1 */}')}\n    </>\n  );\n}\n`;
    }

    case 'gsap': {
      const lines: string[] = [
        `import gsap from 'gsap';`,
        ``,
        `export function createMotionForgeTimeline() {`,
        `  const tl = gsap.timeline({ repeat: ${loop ? -1 : 0} });`,
      ];

      for (const track of tracks) {
        const sorted = [...track.keyframes].sort((a, b) => a.time - b.time);
        if (sorted.length === 0) continue;
        const selector = `[data-mf-id="${track.nodeId}"]`;
        const first = sorted[0];
        lines.push(`  // Pista: ${track.label}`);
        lines.push(
          `  gsap.set('${selector}', { x: ${first.values.x}, y: ${first.values.y}, scale: ${first.values.scale}, rotation: ${first.values.rotate}, opacity: ${first.values.opacity}${colorProps(first.values)} });`
        );
        for (let i = 1; i < sorted.length; i++) {
          const prev = sorted[i - 1];
          const curr = sorted[i];
          const segDur = Math.max(0.05, Number((curr.time - prev.time).toFixed(3)));
          const startAt = Number((prev.time + (track.delay || 0)).toFixed(3));
          const easeMap: Record<string, string> = {
            linear: 'none',
            ease: 'power1.out',
            'ease-in': 'power2.in',
            'ease-out': 'power2.out',
            'ease-in-out': 'power2.inOut',
            'spring-pop': 'back.out(1.7)',
            custom: 'power3.out',
          };
          lines.push(
            `  tl.to('${selector}', { x: ${curr.values.x}, y: ${curr.values.y}, scale: ${curr.values.scale}, rotation: ${curr.values.rotate}, opacity: ${curr.values.opacity}${colorProps(curr.values)}, duration: ${segDur}, ease: '${easeMap[curr.easing] || 'power2.out'}' }, ${startAt});`
          );
        }
      }

      lines.push(`  return tl;`, `}`);
      return lines.join('\n');
    }

    case 'animejs': {
      const blocks = tracks.map((track) => {
        const sorted = [...track.keyframes].sort((a, b) => a.time - b.time);
        const kfArray = sorted.map((kf, idx) => {
          const prevTime = idx === 0 ? 0 : sorted[idx - 1].time;
          const segMs = Math.round(Math.max(0, kf.time - prevTime) * 1000);
          const b = getBezierForEasing(kf.easing, kf.bezier);
          return `    {\n      translateX: ${kf.values.x},\n      translateY: ${kf.values.y},\n      scale: ${kf.values.scale},\n      rotate: ${kf.values.rotate},\n      opacity: ${kf.values.opacity}${colorProps(kf.values)},\n      duration: ${segMs},\n      ease: cubicBezier(${b.x1}, ${b.y1}, ${b.x2}, ${b.y2}),\n    }`;
        });
        return `// Pista: ${track.label}\nanimate('[data-mf-id="${track.nodeId}"]', {\n  delay: ${Math.round((track.delay || 0) * 1000)},\n  loop: ${loop},\n  keyframes: [\n${kfArray.join(',\n')}\n  ],\n});`;
      });
      return `import { animate, cubicBezier } from 'animejs';\n\n${blocks.join('\n\n')}`;
    }

    case 'react-spring': {
      const hooks = tracks.map((track, idx) => {
        const sorted = [...track.keyframes].sort((a, b) => a.time - b.time);
        const first = sorted[0]?.values ?? { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 };
        const steps = sorted.slice(1).map((kf, i) => {
          const segMs = Math.round(Math.max(50, (kf.time - sorted[i].time) * 1000));
          return `      await next({ x: ${kf.values.x}, y: ${kf.values.y}, scale: ${kf.values.scale}, rotateZ: ${kf.values.rotate}, opacity: ${kf.values.opacity}${colorProps(kf.values)}, config: { duration: ${segMs} } });`;
        });
        return `// Pista: ${track.label}\nconst spring_${idx} = useSpring({\n  from: { x: ${first.x}, y: ${first.y}, scale: ${first.scale}, rotateZ: ${first.rotate}, opacity: ${first.opacity}${colorProps(first)} },\n  delay: ${Math.round((track.delay || 0) * 1000)},\n  loop: ${loop},\n  to: async (next) => {\n${steps.join('\n')}\n  },\n});`;
      });
      return `import { useSpring, animated } from '@react-spring/web';\n\nexport function useMotionForgeSprings() {\n${hooks.join('\n\n')}\n  return { ${tracks.map((_, i) => `spring_${i}`).join(', ')} };\n}`;
    }
  }
}
