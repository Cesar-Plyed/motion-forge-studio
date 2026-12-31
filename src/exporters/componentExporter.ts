import type { AnimationTrack, CanvasNode, ExportEngineId, FrameworkId, UiLibraryId } from '../types/studio';
import { serializeNodesToCode, type ParsedDocument } from '../engine/domParser';
import { MUI_RUNTIME_CSS, SHADCN_RUNTIME_CSS } from '../adapters/uiLibraries';
import { bezierToCss } from '../engine/animator';

export const modelNodes = (nodes: CanvasNode[]): CanvasNode[] =>
  nodes.flatMap((n) => [...(n.attrs['data-model3d'] ? [n] : []), ...modelNodes(n.children)]);
export const modelFile = (n: CanvasNode) => n.attrs['data-model3d'].split('/').pop()!;

const toViewer = (n: CanvasNode): CanvasNode =>
  n.attrs['data-model3d']
    ? { ...n, tag: 'model-viewer', attrs: { src: `/models/${modelFile(n)}`, 'camera-controls': '' } }
    : { ...n, children: n.children.map(toViewer) };

/** Cada tramo usa el easing del keyframe de destino, igual que el editor. */
export function trackToCss(t: AnimationTrack, duration: number, loop: boolean, holds = true): string {
  const k = [...t.keyframes].sort((a, b) => a.time - b.time);
  if (!k.length) return '';
  const name = `mf-${t.nodeId.replace(/[^\w-]/g, '-')}`;
  const pct = (time: number) => Math.min(100, Number(((time / duration) * 100).toFixed(2)));
  const step = (p: number, i: number) => {
    const v = k[i].values;
    const next = k[i + 1];
    const ease = next ? ` animation-timing-function: ${bezierToCss(next.easing, next.bezier)};` : '';
    return `  ${p}% { transform: translate(${v.x}px, ${v.y}px) scale(${v.scale}) rotate(${v.rotate}deg); opacity: ${v.opacity};${ease} }`;
  };
  const steps = k.map((kf, i) => step(pct(kf.time), i));
  if (holds && pct(k[0].time) > 0) steps.unshift(step(0, 0).replace(/ animation-timing-function:[^;]+;/, ''));
  if (holds && pct(k[k.length - 1].time) < 100) steps.push(step(100, k.length - 1));
  return `@keyframes ${name} {\n${steps.join('\n')}\n}\n[data-mf-id="${t.nodeId}"] { animation: ${name} ${duration}s ${t.delay || 0}s ${loop ? 'infinite' : '1'} both; }`;
}

const styleToJsx = (code: string) =>
  code.replace(/style="([^"]*)"/g, (_, css: string) => {
    const obj = Object.fromEntries(
      css.split(';').filter((d) => d.includes(':')).map((d) => {
        const i = d.indexOf(':');
        const key = d.slice(0, i).trim();
        return [key.startsWith('--') ? key : key.replace(/-(\w)/g, (_m, c) => c.toUpperCase()), d.slice(i + 1).trim()];
      })
    );
    return `style={${JSON.stringify(obj)}}`;
  });

export function buildComponent(
  doc: ParsedDocument, framework: FrameworkId, uiLib: UiLibraryId,
  tracks: AnimationTrack[], duration: number, loop: boolean
): string {
  const markup = serializeNodesToCode(doc.nodes.map(toViewer), framework, { ...doc, wrapperBefore: '', wrapperAfter: '' });
  const has3d = modelNodes(doc.nodes).length > 0;
  const runtime = uiLib === 'mui' ? MUI_RUNTIME_CSS : uiLib === 'shadcn' ? SHADCN_RUNTIME_CSS : '';
  const css = [runtime.trim(), ...tracks.map((t) => trackToCss(t, Math.max(0.1, duration), loop))]
    .filter(Boolean).join('\n\n');
  const imp = "import '@google/model-viewer';";
  const style = `<style>\n${css}\n</style>`;

  if (framework === 'react') {
    return `${has3d ? imp + '\n\n' : ''}const css = ${JSON.stringify(css)};\n\nexport default function MotionForgeComponent() {\n  return (\n    <>\n      <style>{css}</style>\n${styleToJsx(markup)}\n    </>\n  );\n}\n`;
  }
  if (framework === 'vue') {
    return `${has3d ? `<script setup>\n${imp}\n</script>\n\n` : ''}<template>\n${markup}\n</template>\n\n${style}\n`;
  }
  const script = !has3d || framework === 'angular' ? ''
    : framework === 'astro' ? `<script>\n  ${imp}\n</script>\n`
    : '<script type="module" src="https://cdn.jsdelivr.net/npm/@google/model-viewer@4.0.0/dist/model-viewer.min.js"></script>\n';
  return `${style}\n${markup}\n${script}`;
}

export const COMPONENT_EXT: Record<FrameworkId, string> = {
  react: 'jsx', vue: 'vue', astro: 'astro', angular: 'component.html', html: 'html',
};

export function requiredLibs(
  engine: ExportEngineId | 'markup', framework: FrameworkId, uiLib: UiLibraryId, has3d: boolean
): string[] {
  const ui: Record<UiLibraryId, string[]> = {
    tailwind: ['tailwindcss'], bootstrap: ['bootstrap (importa su CSS)'], bulma: ['bulma (importa su CSS)'],
    mui: [], shadcn: ['tailwindcss, con los tokens de tema de shadcn/ui'],
  };
  const anim: Partial<Record<ExportEngineId, string[]>> = {
    'framer-motion': ['framer-motion'], gsap: ['gsap'], animejs: ['animejs (versión 4)'],
    'react-spring': ['@react-spring/web'], 'threejs-ts': ['three'],
    'threejs-tsx': ['three', '@react-three/fiber'],
  };
  const list = [...ui[uiLib], ...(anim[engine as ExportEngineId] ?? [])];
  if (has3d && (engine === 'component' || engine === 'markup')) {
    list.push('@google/model-viewer (solo GLB/GLTF; convierte FBX u OBJ a GLB)');
    if (framework === 'vue') list.push('Vue: declara model-viewer en compilerOptions.isCustomElement');
    if (framework === 'angular') list.push('Angular: agrega CUSTOM_ELEMENTS_SCHEMA e importa @google/model-viewer');
  }
  return list;
}
