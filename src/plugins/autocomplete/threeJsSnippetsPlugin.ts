import type { AutocompletePlugin, AutocompleteSuggestion } from './types';

const THREE_SNIPPETS = [
  {
    label: 'three:mixer',
    insert:
      'const mixer = new THREE.AnimationMixer(model);\nconst action = mixer.clipAction(clip);\naction.play();',
    detail: 'Inicializa THREE.AnimationMixer para mallas o rigs 3D',
  },
  {
    label: 'three:gltf',
    insert:
      "const loader = new GLTFLoader();\nloader.load('/modelo.glb', (gltf) => {\n  scene.add(gltf.scene);\n});",
    detail: 'Carga un modelo .glb / .gltf con GLTFLoader',
  },
  {
    label: 'three:skeleton',
    insert: 'const skeletonHelper = new THREE.SkeletonHelper(model);\nscene.add(skeletonHelper);',
    detail: 'Visualiza los huesos (Rig) de un modelo 3D',
  },
  {
    label: 'r3f:useFrame',
    insert: 'useFrame((_, delta) => {\n  mixer?.update(delta);\n});',
    detail: 'Hook useFrame de React Three Fiber (.tsx)',
  },
];

export const threeJsSnippetsPlugin: AutocompletePlugin = {
  id: 'plugin-threejs-snippets',
  name: 'Three.js & React Three Fiber 3D',
  description: 'Snippets de AnimationMixer, GLTFLoader, SkeletonHelper y useFrame para 3D (.ts/.tsx).',
  version: '1.0.0',
  enabledByDefault: true,
  getSuggestions(ctx) {
    if (ctx.insideClassAttr) return [];
    const w = ctx.currentWord.toLowerCase();
    if (!w.startsWith('three') && !w.startsWith('r3f') && !w.startsWith('usef')) return [];

    return THREE_SNIPPETS.filter((s) => s.label.toLowerCase().includes(w)).map<AutocompleteSuggestion>(
      (s) => ({
        label: s.label,
        insertText: s.insert,
        detail: s.detail,
        kind: 'snippet',
        pluginId: 'plugin-threejs-snippets',
        replaceLength: ctx.currentWord.length,
      })
    );
  },
};
