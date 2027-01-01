import { Panel } from './Panel';
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import {
  Box,
  Upload,
  Bone,
  Diamond,
  Eye,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import type {
  EasingName,
  ImportedModel3D,
  RigBoneInfo,
  RigKeyframeValues,
  RigTrack,
} from '../types/studio';
import { loadModel, modelPath } from '../services/models';
import { DEFAULT_RIG_VALUES, evaluateRigTrackAtTime } from '../engine/rig';

interface Viewport3DProps {
  onAddToProject?: () => void;
  currentTime: number;
  duration: number;
  modelInfo: ImportedModel3D | null;
  rigTracks: RigTrack[];
  onModelLoaded: (info: ImportedModel3D) => void;
  onUpsertRigKeyframe: (
    targetName: string,
    isBone: boolean,
    values: RigKeyframeValues,
    easing?: EasingName,
    explicitTime?: number
  ) => void;
  onReplaceRigTracks: (tracks: RigTrack[]) => void;
  onChangeDuration: (dur: number) => void;
}

function buildDemoRiggedCharacter(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'HeroRiggedRobot';

  const rootBone = new THREE.Bone();
  rootBone.name = 'Pelvis';
  rootBone.position.set(0, 0.9, 0);

  const spineBone = new THREE.Bone();
  spineBone.name = 'Spine';
  spineBone.position.set(0, 0.45, 0);
  rootBone.add(spineBone);

  const headBone = new THREE.Bone();
  headBone.name = 'Head';
  headBone.position.set(0, 0.55, 0);
  spineBone.add(headBone);

  const leftArmBone = new THREE.Bone();
  leftArmBone.name = 'LeftArm';
  leftArmBone.position.set(-0.48, 0.35, 0);
  spineBone.add(leftArmBone);

  const rightArmBone = new THREE.Bone();
  rightArmBone.name = 'RightArm';
  rightArmBone.position.set(0.48, 0.35, 0);
  spineBone.add(rightArmBone);

  // Attach visual stylized meshes directly to bones so Rig transforms deform immediately
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x6366f1,
    roughness: 0.35,
    metalness: 0.25,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    roughness: 0.25,
    metalness: 0.4,
  });

  const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.85, 0.4), bodyMat);
  torsoMesh.position.set(0, 0.1, 0);
  spineBone.add(torsoMesh);

  const headMesh = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 0.44), accentMat);
  headMesh.position.set(0, 0.24, 0);
  headBone.add(headMesh);

  const leftArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.22), accentMat);
  leftArmMesh.position.set(0, -0.3, 0);
  leftArmBone.add(leftArmMesh);

  const rightArmMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.22), accentMat);
  rightArmMesh.position.set(0, -0.3, 0);
  rightArmBone.add(rightArmMesh);

  const baseMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.38, 0.85, 16),
    bodyMat
  );
  baseMesh.position.set(0, -0.45, 0);
  rootBone.add(baseMesh);

  root.add(rootBone);
  return root;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  currentTime,
  onAddToProject,
  duration,
  modelInfo,
  rigTracks,
  onModelLoaded,
  onUpsertRigKeyframe,
  onReplaceRigTracks,
  onChangeDuration,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const activeObjectRef = useRef<THREE.Object3D | null>(null);
  const skeletonHelperRef = useRef<THREE.SkeletonHelper | null>(null);
  const bonesMapRef = useRef<Map<string, THREE.Bone>>(new Map());
  const basePoseRef = useRef<
    Map<string, { pos: THREE.Vector3; rot: THREE.Euler; scale: THREE.Vector3 }>
  >(new Map());

  const [selectedTarget, setSelectedTarget] = useState<string>('__root__');
  const [showSkeleton, setShowSkeleton] = useState<boolean>(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  // Cambia cada vez que entra un objeto a la escena, para reaplicar los keyframes.
  const [sceneVersion, setSceneVersion] = useState(0);

  // Initialize Three.js Scene + Renderer + OrbitControls
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090c12');
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      48,
      Math.max(1, el.clientWidth) / Math.max(1, el.clientHeight),
      0.05,
      200
    );
    camera.position.set(2.4, 2.0, 3.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0.9, 0);

    // Studio lighting + grid floor
    const grid = new THREE.GridHelper(10, 20, 0x334155, 0x1e293b);
    scene.add(grid);

    const hemi = new THREE.HemisphereLight(0xe0e7ff, 0x0f172a, 1.3);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xffffff, 2.2);
    dirLight.position.set(4, 7, 5);
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x818cf8, 1.1);
    rimLight.position.set(-4, 3, -4);
    scene.add(rimLight);

    let rafId = 0;
    const renderLoop = () => {
      controls.update();
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);

    const ro = new ResizeObserver(() => {
      if (!el) return;
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      sceneRef.current = null;
      activeObjectRef.current = null;
      skeletonHelperRef.current = null;
      if (renderer.domElement.parentNode === el) {
        el.removeChild(renderer.domElement);
      }
    };
  }, []);

  const mountObjectIntoScene = (
    obj: THREE.Object3D,
    meta: Omit<ImportedModel3D, 'bones'>,
    restoring = false
  ) => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (activeObjectRef.current) {
      scene.remove(activeObjectRef.current);
    }
    if (skeletonHelperRef.current) {
      scene.remove(skeletonHelperRef.current);
      skeletonHelperRef.current = null;
    }

    // Normalize object scale so any imported GLB/FBX/OBJ fits nicely in the viewport
    const box = new THREE.Box3().setFromObject(obj);
    const size = new THREE.Vector3();
    box.getSize(size);
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const normScale = 2.0 / maxDim;
    obj.scale.multiplyScalar(normScale);

    const scaledBox = new THREE.Box3().setFromObject(obj);
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    obj.position.x -= center.x;
    obj.position.z -= center.z;
    obj.position.y -= scaledBox.min.y;

    scene.add(obj);
    activeObjectRef.current = obj;

    // Extract Rig Bones & store their initial rest poses
    const bonesMap = new Map<string, THREE.Bone>();
    const basePose = new Map<
      string,
      { pos: THREE.Vector3; rot: THREE.Euler; scale: THREE.Vector3 }
    >();

    basePose.set('__root__', {
      pos: obj.position.clone(),
      rot: obj.rotation.clone(),
      scale: obj.scale.clone(),
    });

    const boneList: RigBoneInfo[] = [];
    obj.traverse((child) => {
      if ((child as THREE.Bone).isBone) {
        const bone = child as THREE.Bone;
        const bName = bone.name || `Bone_${boneList.length + 1}`;
        bone.name = bName;
        bonesMap.set(bName, bone);
        basePose.set(bName, {
          pos: bone.position.clone(),
          rot: bone.rotation.clone(),
          scale: bone.scale.clone(),
        });
        boneList.push({
          name: bName,
          parentName:
            bone.parent && (bone.parent as THREE.Bone).isBone ? bone.parent.name : null,
        });
      }
    });

    bonesMapRef.current = bonesMap;
    basePoseRef.current = basePose;

    if (boneList.length > 0) {
      const helper = new THREE.SkeletonHelper(obj);
      helper.visible = showSkeleton;
      scene.add(helper);
      skeletonHelperRef.current = helper;
    }

    setSelectedTarget('__root__');
    setSceneVersion((v) => v + 1);
    // Al restaurar no se avisa: evitaría duplicar la capa del modelo en el lienzo.
    if (!restoring) onModelLoaded({ ...meta, bones: boneList });
    setStatusMsg(
      boneList.length > 0
        ? `Modelo "${meta.name}" cargado con Rig (${boneList.length} huesos detectados)`
        : `Modelo "${meta.name}" cargado (malla 3D sin huesos)`
    );
  };

  // Al montar: restaura el modelo de esta pestaña, o carga el personaje demo.
  useEffect(() => {
    if (!modelInfo || modelInfo.format === 'demo-rig') {
      mountObjectIntoScene(
        buildDemoRiggedCharacter(),
        { name: 'Personaje Rig Demo', format: 'demo-rig', embeddedClips: [] },
        !!modelInfo
      );
      return;
    }

    let alive = true;
    const { name, format, url, embeddedClips } = modelInfo;
    const load = async (src: string): Promise<THREE.Object3D> => {
      if (format === 'fbx') return new FBXLoader().loadAsync(src);
      if (format === 'obj') return new OBJLoader().loadAsync(src);
      return (await new GLTFLoader().loadAsync(src)).scene;
    };
    const fromCopy = () => loadModel(modelPath(name)).then(load);

    setStatusMsg(`Restaurando "${name}"…`);
    (url ? load(url).catch(fromCopy) : fromCopy())
      .then((obj) => {
        // Si mientras tanto se importó otro modelo, ese manda.
        if (!alive || activeObjectRef.current) return;
        mountObjectIntoScene(obj, { name, format, url, embeddedClips }, true);
      })
      .catch(() => {
        if (alive) setStatusMsg(`No se pudo recuperar "${name}". Vuelve a importarlo.`);
      });

    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Toggle SkeletonHelper visibility
  useEffect(() => {
    if (skeletonHelperRef.current) {
      skeletonHelperRef.current.visible = showSkeleton;
    }
  }, [showSkeleton]);

  // Apply Rig & Root keyframes whenever currentTime or rigTracks changes
  useEffect(() => {
    const obj = activeObjectRef.current;
    if (!obj) return;

    // Reset all targets to rest pose first
    const rootRest = basePoseRef.current.get('__root__');
    if (rootRest) {
      obj.position.copy(rootRest.pos);
      obj.rotation.copy(rootRest.rot);
      obj.scale.copy(rootRest.scale);
    }
    for (const [bName, bone] of bonesMapRef.current.entries()) {
      const rest = basePoseRef.current.get(bName);
      if (rest) {
        bone.position.copy(rest.pos);
        bone.rotation.copy(rest.rot);
        bone.scale.copy(rest.scale);
      }
    }

    // Apply evaluated keyframes
    for (const track of rigTracks) {
      if (track.keyframes.length === 0) continue;
      const vals = evaluateRigTrackAtTime(track, currentTime);

      if (track.targetName === '__root__' && rootRest) {
        obj.position.set(
          rootRest.pos.x + vals.posX,
          rootRest.pos.y + vals.posY,
          rootRest.pos.z + vals.posZ
        );
        obj.rotation.set(
          rootRest.rot.x + THREE.MathUtils.degToRad(vals.rotX),
          rootRest.rot.y + THREE.MathUtils.degToRad(vals.rotY),
          rootRest.rot.z + THREE.MathUtils.degToRad(vals.rotZ)
        );
        obj.scale.copy(rootRest.scale).multiplyScalar(vals.scale);
      } else {
        const bone = bonesMapRef.current.get(track.targetName);
        const rest = basePoseRef.current.get(track.targetName);
        if (bone && rest) {
          bone.position.set(
            rest.pos.x + vals.posX,
            rest.pos.y + vals.posY,
            rest.pos.z + vals.posZ
          );
          bone.rotation.set(
            rest.rot.x + THREE.MathUtils.degToRad(vals.rotX),
            rest.rot.y + THREE.MathUtils.degToRad(vals.rotY),
            rest.rot.z + THREE.MathUtils.degToRad(vals.rotZ)
          );
          bone.scale.copy(rest.scale).multiplyScalar(vals.scale);
        }
      }
    }
  }, [currentTime, rigTracks, sceneVersion]);

  const handleImportFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    const url = URL.createObjectURL(file);

    try {
      if (lower.endsWith('.glb') || lower.endsWith('.gltf')) {
        const loader = new GLTFLoader();
        const gltf = await loader.loadAsync(url);
        mountObjectIntoScene(gltf.scene, {
          name: file.name,
          format: lower.endsWith('.glb') ? 'glb' : 'gltf',
          url,
          embeddedClips: gltf.animations.map((c) => c.name || 'Clip'),
        });
      } else if (lower.endsWith('.fbx')) {
        const loader = new FBXLoader();
        const fbx = await loader.loadAsync(url);
        mountObjectIntoScene(fbx, {
          name: file.name,
          format: 'fbx',
          url,
          embeddedClips: fbx.animations.map((c) => c.name || 'Clip'),
        });
      } else if (lower.endsWith('.obj')) {
        const loader = new OBJLoader();
        const obj = await loader.loadAsync(url);
        mountObjectIntoScene(obj, {
          name: file.name,
          format: 'obj',
          url,
          embeddedClips: [],
        });
      } else {
        setStatusMsg('Formato no compatible. Usa .glb, .gltf, .fbx o .obj');
      }
    } catch (err) {
      setStatusMsg(
        `Error importando 3D: ${err instanceof Error ? err.message : 'archivo inválido'}`
      );
    }
  };

  const activeRigTrack = rigTracks.find((t) => t.targetName === selectedTarget);
  const currentValues: RigKeyframeValues = activeRigTrack
    ? evaluateRigTrackAtTime(activeRigTrack, currentTime)
    : { ...DEFAULT_RIG_VALUES };

  const updateSlider = (key: keyof RigKeyframeValues, val: number) => {
    const next: RigKeyframeValues = { ...currentValues, [key]: val };
    onUpsertRigKeyframe(selectedTarget, selectedTarget !== '__root__', next, 'ease-out', currentTime);
  };

  const applyQuickRigPreset = (preset: 'wave' | 'idle' | 'spin') => {
    const bones = modelInfo?.bones ?? [];
    if (preset === 'spin') {
      onChangeDuration(3);
      onReplaceRigTracks([
        {
          targetName: '__root__',
          isBone: false,
          keyframes: [
            { id: 'rk-1', time: 0, easing: 'ease-in-out', values: { ...DEFAULT_RIG_VALUES } },
            {
              id: 'rk-2',
              time: 1.5,
              easing: 'ease-in-out',
              values: { ...DEFAULT_RIG_VALUES, posY: 0.25, rotY: 180, scale: 1.08 },
            },
            {
              id: 'rk-3',
              time: 3,
              easing: 'ease-out',
              values: { ...DEFAULT_RIG_VALUES, posY: 0, rotY: 360, scale: 1 },
            },
          ],
        },
      ]);
      setStatusMsg('Preset 3D aplicado: Giro 360° con levitación');
      return;
    }

    const armBone =
      bones.find((b) => /rightarm|arm_r|arm\.r|hand|shoulder/i.test(b.name)) || bones[0];
    const headBone = bones.find((b) => /head|neck/i.test(b.name));

    if (preset === 'wave' && armBone) {
      onChangeDuration(2.4);
      const tracks: RigTrack[] = [
        {
          targetName: armBone.name,
          isBone: true,
          keyframes: [
            { id: 'rw-1', time: 0, easing: 'ease-out', values: { ...DEFAULT_RIG_VALUES } },
            {
              id: 'rw-2',
              time: 0.6,
              easing: 'ease-in-out',
              values: { ...DEFAULT_RIG_VALUES, rotZ: 135, rotX: 15 },
            },
            {
              id: 'rw-3',
              time: 1.2,
              easing: 'ease-in-out',
              values: { ...DEFAULT_RIG_VALUES, rotZ: 105, rotX: -10 },
            },
            {
              id: 'rw-4',
              time: 1.8,
              easing: 'ease-in-out',
              values: { ...DEFAULT_RIG_VALUES, rotZ: 140, rotX: 15 },
            },
            { id: 'rw-5', time: 2.4, easing: 'ease-out', values: { ...DEFAULT_RIG_VALUES } },
          ],
        },
      ];
      if (headBone) {
        tracks.push({
          targetName: headBone.name,
          isBone: true,
          keyframes: [
            { id: 'rh-1', time: 0, easing: 'ease-out', values: { ...DEFAULT_RIG_VALUES } },
            {
              id: 'rh-2',
              time: 1.2,
              easing: 'ease-in-out',
              values: { ...DEFAULT_RIG_VALUES, rotZ: 10, rotY: 12 },
            },
            { id: 'rh-3', time: 2.4, easing: 'ease-out', values: { ...DEFAULT_RIG_VALUES } },
          ],
        });
      }
      onReplaceRigTracks(tracks);
      setSelectedTarget(armBone.name);
      setStatusMsg(`Preset de Rig aplicado sobre hueso "${armBone.name}"`);
      return;
    }

    // Idle breathing preset
    const spineBone = bones.find((b) => /spine|chest|pelvis/i.test(b.name)) || bones[0];
    if (spineBone) {
      onChangeDuration(2.5);
      onReplaceRigTracks([
        {
          targetName: spineBone.name,
          isBone: true,
          keyframes: [
            { id: 'ri-1', time: 0, easing: 'ease-in-out', values: { ...DEFAULT_RIG_VALUES } },
            {
              id: 'ri-2',
              time: 1.25,
              easing: 'ease-in-out',
              values: { ...DEFAULT_RIG_VALUES, posY: 0.05, rotX: 5, scale: 1.03 },
            },
            { id: 'ri-3', time: 2.5, easing: 'ease-in-out', values: { ...DEFAULT_RIG_VALUES } },
          ],
        },
      ]);
      setSelectedTarget(spineBone.name);
      setStatusMsg(`Respiración Idle aplicada sobre "${spineBone.name}"`);
    }
  };

  return (
    <div className="flex-1 flex bg-[#090c12] overflow-hidden">
      {/* Left/Center 3D WebGL Viewport */}
      <div
        className="flex-1 flex flex-col relative overflow-hidden"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          if (f) handleImportFile(f);
        }}
      >
        <div className="h-9 px-3 bg-studio-panel/90 border-b border-studio-border flex items-center justify-between gap-2 text-[11px] shrink-0">
          <div className="flex items-center gap-2">
            <Box className="w-3.5 h-3.5 text-cyan-400" />
            <span className="font-semibold text-white">
              Escena 3D Three.js {modelInfo ? `• ${modelInfo.name}` : ''}
            </span>
            {modelInfo && modelInfo.bones.length > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono">
                Rig: {modelInfo.bones.length} huesos
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-medium flex items-center gap-1 transition"
              title="Importar modelo .glb, .gltf, .fbx u .obj"
            >
              <Upload className="w-3 h-3" />
              <span>Importar 3D (.glb/.gltf/.fbx/.obj)</span>
            </button>

            <button
              onClick={() => setShowSkeleton((s) => !s)}
              className={`px-2 py-1 rounded border flex items-center gap-1 transition ${
                showSkeleton
                  ? 'bg-cyan-600/25 border-cyan-500/40 text-cyan-200'
                  : 'bg-studio-bg border-studio-border text-slate-400'
              }`}
              title="Mostrar u ocultar huesos del Rig (SkeletonHelper)"
            >
              <Eye className="w-3 h-3" />
              <span>Huesos</span>
            </button>

            {onAddToProject && (
              <button onClick={onAddToProject} className="px-2 py-1 rounded border border-emerald-500/40 bg-emerald-600/25 text-emerald-200">
                Agregar a mi página
              </button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept=".glb,.gltf,.fbx,.obj"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleImportFile(f);
                e.target.value = '';
              }}
              className="hidden"
            />
          </div>
        </div>

        {statusMsg && (
          <div className="absolute top-12 left-4 z-20 px-3 py-1.5 rounded-lg bg-slate-900/90 border border-cyan-500/40 text-[11px] text-cyan-100 shadow-lg">
            {statusMsg}
          </div>
        )}

        <div ref={containerRef} className="flex-1 w-full h-full cursor-grab active:cursor-grabbing" />

        <div className="px-3 py-1 bg-studio-panel border-t border-studio-border text-[10px] text-slate-400 flex items-center justify-between">
          <span>Arrastra para orbitar • Rueda para zoom • Click derecho para desplazar cámara</span>
          <span>Formatos: .GLB, .GLTF, .FBX, .OBJ</span>
        </div>
      </div>

      {/* Right Rig & Bone Animator Panel */}
      <Panel id="rig" title="Rig 3D" side="right" size={288}>
      <div className="flex-1 min-h-0 bg-studio-panel p-3 overflow-y-auto space-y-4 text-xs">
        <div className="flex items-center justify-between">
          <div className="font-bold text-white flex items-center gap-1.5">
            <Bone className="w-4 h-4 text-cyan-400" />
            <span>Animador de Rig y Objeto 3D</span>
          </div>
          <button
            onClick={() => onReplaceRigTracks([])}
            className="p-1 rounded bg-studio-elevated hover:bg-slate-700 text-slate-400 hover:text-white"
            title="Limpiar keyframes 3D"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Target Selector: Root Object or Rig Bone */}
        <div className="space-y-1">
          <label className="text-[11px] text-slate-400 font-medium">
            Parte a animar (Objeto o Hueso del Rig)
          </label>
          <select
            value={selectedTarget}
            onChange={(e) => setSelectedTarget(e.target.value)}
            className="w-full bg-studio-bg border border-studio-border rounded-lg px-2.5 py-1.5 text-white font-mono text-xs"
          >
            <option value="__root__">📦 Objeto 3D Completo (Raíz)</option>
            {(modelInfo?.bones ?? []).map((b) => (
              <option key={b.name} value={b.name}>
                🦴 Hueso: {b.name}
              </option>
            ))}
          </select>
        </div>

        {/* Simple 1-Click Rig Presets */}
        <div className="space-y-1.5">
          <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold block">
            Animaciones Rápidas (1 clic)
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={() => applyQuickRigPreset('wave')}
              disabled={!modelInfo || modelInfo.bones.length === 0}
              className="py-1.5 px-2 rounded bg-studio-bg hover:bg-indigo-600/25 disabled:opacity-40 border border-studio-border text-[11px] text-slate-200 transition"
            >
              👋 Saludo
            </button>
            <button
              onClick={() => applyQuickRigPreset('idle')}
              disabled={!modelInfo || modelInfo.bones.length === 0}
              className="py-1.5 px-2 rounded bg-studio-bg hover:bg-indigo-600/25 disabled:opacity-40 border border-studio-border text-[11px] text-slate-200 transition"
            >
              🫁 Idle
            </button>
            <button
              onClick={() => applyQuickRigPreset('spin')}
              className="py-1.5 px-2 rounded bg-studio-bg hover:bg-indigo-600/25 border border-studio-border text-[11px] text-slate-200 transition"
            >
              🔄 Giro 360°
            </button>
          </div>
        </div>

        {/* Simple Sliders for Selected Bone or Root */}
        <div className="space-y-3 p-2.5 rounded-xl bg-studio-bg border border-studio-border">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-cyan-300 font-semibold">
              Pose en t={currentTime.toFixed(2)}s
            </span>
            <span className="font-mono text-[10px] text-slate-400">
              {selectedTarget === '__root__' ? 'Raíz' : selectedTarget}
            </span>
          </div>

          {(
            [
              ['Rotación X (°)', 'rotX', -180, 180, 1],
              ['Rotación Y (°)', 'rotY', -180, 180, 1],
              ['Rotación Z (°)', 'rotZ', -180, 180, 1],
              ['Posición X', 'posX', -3, 3, 0.05],
              ['Posición Y', 'posY', -3, 3, 0.05],
              ['Posición Z', 'posZ', -3, 3, 0.05],
              ['Escala', 'scale', 0.2, 2.5, 0.05],
            ] as [string, keyof RigKeyframeValues, number, number, number][]
          ).map(([label, key, min, max, step]) => (
            <div key={key} className="space-y-0.5">
              <div className="flex justify-between text-[10px]">
                <span className="text-slate-400">{label}</span>
                <span className="font-mono text-white">{currentValues[key]}</span>
              </div>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={currentValues[key]}
                onChange={(e) => updateSlider(key, parseFloat(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
          ))}

          {activeRigTrack && (
            <ul aria-label="Keyframes 3D" className="space-y-1">
              {activeRigTrack.keyframes.map((k) => (
                <li key={k.id} className="flex items-center justify-between rounded border border-studio-border px-2 py-0.5 text-[11px]">
                  <span className="font-mono text-slate-200">{k.time.toFixed(2)}s</span>
                  <button
                    className="text-slate-500 hover:text-rose-400"
                    onClick={() => onReplaceRigTracks(rigTracks
                      .map((t) => (t === activeRigTrack ? { ...t, keyframes: t.keyframes.filter((x) => x.id !== k.id) } : t))
                      .filter((t) => t.keyframes.length))}
                  >
                    Borrar
                  </button>
                </li>
              ))}
            </ul>
          )}

          <button
            onClick={() =>
              onUpsertRigKeyframe(
                selectedTarget,
                selectedTarget !== '__root__',
                currentValues,
                'ease-out',
                currentTime
              )
            }
            className="w-full py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold flex items-center justify-center gap-1.5 transition"
          >
            <Diamond className="w-3.5 h-3.5" />
            <span>Fijar Keyframe 3D en {currentTime.toFixed(2)}s</span>
          </button>
        </div>

        <div className="p-2.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-[11px] text-indigo-200 space-y-1">
          <div className="font-semibold flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-indigo-400" />
            Exportable a .TS y .TSX
          </div>
          <p className="text-[10px] text-slate-300 leading-relaxed">
            Usa <strong>Exportar Animación</strong> arriba para generar código TypeScript (<code>.ts</code>) o React Three Fiber (<code>.tsx</code>) con todos los tracks de tus huesos.
          </p>
        </div>
      </div>
      </Panel>
    </div>
  );
};
