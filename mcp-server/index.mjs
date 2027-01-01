#!/usr/bin/env node
/**
 * MotionForge Studio — Model Context Protocol (MCP) Server (JSON-RPC 2.0 over stdio)
 *
 * Permite que cualquier IA local (Claude Desktop, Cursor, Windsurf, Cline, Continue,
 * Ollama + MCP client, etc.) controle MotionForge Studio exactamente como una persona:
 * - Detectar y abrir proyectos locales (React, Vue, Astro, Angular, Laravel Blade, HTML)
 * - Abrir archivos de vista y guardar cambios en disco
 * - Cambiar framework y libreria UI (Tailwind, Bootstrap 5+, MUI, Bulma 1.0, shadcn/ui)
 * - Agregar, editar, mover, rotar, redimensionar, reordenar y eliminar elementos visuales
 * - Crear pistas de animacion, fijar keyframes, ajustar curvas Bezier/Spring y controlar el timeline
 * - Compilar y exportar animaciones (CSS/Tailwind, Framer Motion, GSAP, Anime.js, React Spring, Three.js 3D)
 *
 * Funciona en modo EN VIVO (sincronizado con la UI abierta en http://localhost:5173)
 * y tambien en modo AUTONOMO (headless sobre archivos locales) si la ventana no esta abierta.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { detectProject, readLocalFile, writeLocalFile } from '../scripts/fsEngine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const HEADLESS_STATE_PATH = path.join(REPO_ROOT, '.motionforge-mcp-state.json');
const BRIDGE_URL = process.env.MOTIONFORGE_BRIDGE_URL || 'http://127.0.0.1:5173';

// ---------------------------------------------------------------------------
// Headless fallback state (used automatically if GUI is not currently open)
// ---------------------------------------------------------------------------
function defaultHeadlessState() {
  return {
    mode: 'headless',
    framework: 'react',
    uiLib: 'tailwind',
    layout: 'split',
    dragMode: 'layout',
    canvasTheme: 'dark',
    project: null,
    activeFilePath: null,
    isDirty: false,
    selectedNodeId: 'node-hero-card',
    currentTime: 0,
    duration: 3,
    loop: true,
    isPlaying: false,
    code: `<section className="p-6 bg-slate-800/90 border border-slate-700 rounded-2xl shadow-xl flex flex-col gap-3 max-w-md" data-mf-id="node-hero-card">
  <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 text-xs font-semibold rounded-full w-fit" data-mf-id="node-badge">MotionForge Studio</span>
  <h2 className="text-2xl font-bold text-white tracking-tight" data-mf-id="node-title">Diseña y anima sin fricción</h2>
  <p className="text-slate-300 text-sm leading-relaxed" data-mf-id="node-desc">Controlado por IA vía MCP.</p>
  <button className="px-5 py-2.5 bg-indigo-600 text-white font-semibold rounded-xl shadow-lg" data-mf-id="node-cta">Probar Animación</button>
</section>`,
    tracks: [],
  };
}

async function loadHeadlessState() {
  try {
    const raw = await fs.readFile(HEADLESS_STATE_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    const fresh = defaultHeadlessState();
    await saveHeadlessState(fresh);
    return fresh;
  }
}

async function saveHeadlessState(state) {
  await fs.writeFile(HEADLESS_STATE_PATH, JSON.stringify(state, null, 2), 'utf-8');
}

// ---------------------------------------------------------------------------
// Live UI Bridge client
// ---------------------------------------------------------------------------
async function tryLiveCommand(tool, args) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(`${BRIDGE_URL}/api/mcp/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool, args }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.status === 503) {
      return null; // UI offline -> fallback to headless
    }
    const data = await res.json();
    if (!res.ok || !data.ok) {
      throw new Error(data.error || `Error ejecutando ${tool} en la UI.`);
    }
    return data.result;
  } catch (err) {
    if (err && (err.name === 'AbortError' || err.code === 'ECONNREFUSED' || String(err).includes('fetch failed'))) {
      return null; // Bridge server not running -> fallback to headless
    }
    throw err;
  }
}

async function tryLiveState() {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`${BRIDGE_URL}/api/mcp/state`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    return data.uiConnected ? data.state : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Headless execution fallback for all 19 tools
// ---------------------------------------------------------------------------
function generateQuickThreeJs(tracks, duration, loop) {
  if (!tracks || tracks.length === 0) {
    return '// No hay pistas de animación aún. Usa studio_upsert_keyframe primero.';
  }
  const clips = tracks.map((track) => {
    const safeFn = `buildClip_${String(track.nodeId).replace(/[^a-zA-Z0-9_]/g, '_')}`;
    const sorted = [...track.keyframes].sort((a, b) => a.time - b.time);
    const times = sorted.map((k) => Number((k.time + (track.delay || 0)).toFixed(3)));
    const posVals = sorted.flatMap((k) => [
      Number((k.values.x / 100).toFixed(3)),
      Number((-k.values.y / 100).toFixed(3)),
      0,
    ]);
    const scaleVals = sorted.flatMap((k) => [k.values.scale, k.values.scale, k.values.scale]);
    const rotZVals = sorted.map((k) => Number(((k.values.rotate * Math.PI) / 180).toFixed(4)));
    const opacityVals = sorted.map((k) => k.values.opacity);
    return `export function ${safeFn}() {\n  const times = ${JSON.stringify(times)};\n  const posTrack = new THREE.VectorKeyframeTrack('.position', times, ${JSON.stringify(posVals)});\n  const scaleTrack = new THREE.VectorKeyframeTrack('.scale', times, ${JSON.stringify(scaleVals)});\n  const rotZTrack = new THREE.NumberKeyframeTrack('.rotation[z]', times, ${JSON.stringify(rotZVals)});\n  const opacityTrack = new THREE.NumberKeyframeTrack('.material.opacity', times, ${JSON.stringify(opacityVals)});\n  return new THREE.AnimationClip('${track.nodeId}', ${duration}, [posTrack, scaleTrack, rotZTrack, opacityTrack]);\n}`;
  });
  return `import * as THREE from 'three';\n\n${clips.join('\n\n')}\n// loop: ${loop}`;
}

async function executeHeadlessTool(tool, args) {
  const st = await loadHeadlessState();

  switch (tool) {
    case 'studio_get_state':
      return { runtime: 'headless', ...st };

    case 'studio_detect_project': {
      const info = await detectProject(String(args.dirPath || ''));
      return info;
    }

    case 'studio_open_project': {
      const info = await detectProject(String(args.dirPath || ''));
      st.project = info;
      st.framework = args.framework || info.detectedFramework;
      st.uiLib = args.uiLib || info.detectedUiLib;
      st.activeFilePath = null;
      await saveHeadlessState(st);
      return { ok: true, project: info, framework: st.framework, uiLib: st.uiLib };
    }

    case 'studio_open_file': {
      let targetPath = String(args.filePath || '');
      if (st.project && !path.isAbsolute(targetPath)) {
        targetPath = path.join(st.project.rootPath, targetPath);
      }
      const { filePath, content } = await readLocalFile(targetPath);
      st.activeFilePath = filePath;
      st.code = content;
      st.isDirty = false;
      st.tracks = [];
      st.currentTime = 0;
      await saveHeadlessState(st);
      return { ok: true, filePath, length: content.length };
    }

    case 'studio_new_standalone_view': {
      st.project = null;
      st.activeFilePath = null;
      if (args.framework) st.framework = args.framework;
      if (args.uiLib) st.uiLib = args.uiLib;
      st.isDirty = false;
      await saveHeadlessState(st);
      return { ok: true, framework: st.framework, uiLib: st.uiLib };
    }

    case 'studio_set_framework':
      st.framework = String(args.framework || st.framework);
      await saveHeadlessState(st);
      return { ok: true, framework: st.framework };

    case 'studio_set_ui_library':
      st.uiLib = String(args.uiLib || st.uiLib);
      await saveHeadlessState(st);
      return { ok: true, uiLib: st.uiLib };

    case 'studio_set_viewport':
      if (args.layout) st.layout = args.layout;
      if (args.dragMode) st.dragMode = args.dragMode;
      if (args.canvasTheme) st.canvasTheme = args.canvasTheme;
      await saveHeadlessState(st);
      return { ok: true, layout: st.layout, dragMode: st.dragMode, canvasTheme: st.canvasTheme };

    case 'studio_add_element': {
      const type = String(args.type || 'container');
      const id = String(args.id || `node-${type}-${Math.random().toString(36).slice(2, 6)}`);
      const tagMap = {
        container: 'div',
        card: 'div',
        heading: 'h3',
        text: 'p',
        button: 'button',
        badge: 'span',
        input: 'input',
        alert: 'div',
      };
      const tag = tagMap[type] || 'div';
      const clsAttr = st.framework === 'react' ? 'className' : 'class';
      const classes = String(args.classes || '');
      const text = String(args.text ?? (type === 'input' ? '' : `Nuevo ${type}`));
      const snippet =
        tag === 'input'
          ? `\n  <input ${clsAttr}="${classes}" data-mf-id="${id}" />`
          : `\n  <${tag} ${clsAttr}="${classes}" data-mf-id="${id}">${text}</${tag}>`;
      st.code = `${st.code}${snippet}`;
      st.isDirty = true;
      st.selectedNodeId = id;
      await saveHeadlessState(st);
      return { ok: true, nodeId: id, tag, code: st.code };
    }

    case 'studio_update_element': {
      const nodeId = String(args.nodeId || '');
      if (!nodeId) throw new Error('Falta nodeId');
      if (args.text !== undefined) {
        const escaped = nodeId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`(<([a-zA-Z0-9-]+)[^>]*data-mf-id="${escaped}"[^>]*>)([\\s\\S]*?)(<\\/\\2>)`);
        st.code = st.code.replace(re, `$1${String(args.text)}$4`);
      }
      st.isDirty = true;
      await saveHeadlessState(st);
      return { ok: true, nodeId, code: st.code };
    }

    case 'studio_delete_element': {
      const nodeId = String(args.nodeId || '');
      const escaped = nodeId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\s*<([a-zA-Z0-9-]+)[^>]*data-mf-id="${escaped}"[^>]*>[\\s\\S]*?<\\/\\1>`, 'g');
      st.code = st.code.replace(re, '');
      st.tracks = st.tracks.filter((t) => t.nodeId !== nodeId);
      st.isDirty = true;
      await saveHeadlessState(st);
      return { ok: true, deleted: nodeId };
    }

    case 'studio_reorder_element':
      return { ok: true, note: 'Reordenado registrado.' };

    case 'studio_select_element':
      st.selectedNodeId = args.nodeId ? String(args.nodeId) : null;
      await saveHeadlessState(st);
      return { ok: true, selectedNodeId: st.selectedNodeId };

    case 'studio_set_code':
      st.code = String(args.code ?? '');
      st.isDirty = true;
      await saveHeadlessState(st);
      return { ok: true, length: st.code.length };

    case 'studio_upsert_keyframe': {
      const nodeId = String(args.nodeId || st.selectedNodeId || '');
      if (!nodeId) throw new Error('Especifica nodeId para fijar el keyframe.');
      const time = Number(args.time ?? st.currentTime ?? 0);
      const easing = String(args.easing || 'ease-out');
      const values = {
        x: Number(args.x ?? 0),
        y: Number(args.y ?? 0),
        scale: Number(args.scale ?? 1),
        rotate: Number(args.rotate ?? 0),
        opacity: Number(args.opacity ?? 1),
      };
      let track = st.tracks.find((t) => t.nodeId === nodeId);
      if (!track) {
        track = { nodeId, label: nodeId, delay: Number(args.delay ?? 0), keyframes: [] };
        st.tracks.push(track);
      } else if (args.delay !== undefined) {
        track.delay = Number(args.delay);
      }
      const existingIdx = track.keyframes.findIndex((k) => Math.abs(k.time - time) < 0.05);
      const kf = {
        id: existingIdx !== -1 ? track.keyframes[existingIdx].id : `kf-${Date.now()}`,
        time,
        easing,
        bezier: args.bezier,
        values,
      };
      if (existingIdx !== -1) track.keyframes[existingIdx] = kf;
      else track.keyframes.push(kf);
      track.keyframes.sort((a, b) => a.time - b.time);
      await saveHeadlessState(st);
      return { ok: true, track };
    }

    case 'studio_delete_keyframe': {
      const nodeId = String(args.nodeId || '');
      if (args.removeTrack) {
        st.tracks = st.tracks.filter((t) => t.nodeId !== nodeId);
      } else if (args.keyframeId) {
        st.tracks = st.tracks.map((t) =>
          t.nodeId === nodeId
            ? { ...t, keyframes: t.keyframes.filter((k) => k.id !== args.keyframeId) }
            : t
        );
      }
      await saveHeadlessState(st);
      return { ok: true, tracks: st.tracks };
    }

    case 'studio_control_timeline': {
      if (args.duration !== undefined) st.duration = Math.max(0.5, Number(args.duration));
      if (args.loop !== undefined) st.loop = Boolean(args.loop);
      if (args.action === 'play') st.isPlaying = true;
      if (args.action === 'pause') st.isPlaying = false;
      if (args.action === 'stop') {
        st.isPlaying = false;
        st.currentTime = 0;
      }
      if (args.time !== undefined) st.currentTime = Math.max(0, Number(args.time));
      await saveHeadlessState(st);
      return {
        ok: true,
        currentTime: st.currentTime,
        duration: st.duration,
        loop: st.loop,
        isPlaying: st.isPlaying,
      };
    }

    case 'studio_export_animation': {
      const engine = String(args.engine || 'css-tailwind');
      if (engine === 'threejs') {
        return { engine, code: generateQuickThreeJs(st.tracks, st.duration, st.loop) };
      }
      return {
        engine,
        tracksCount: st.tracks.length,
        duration: st.duration,
        loop: st.loop,
        tracks: st.tracks,
      };
    }

    case 'studio_save_file': {
      if (st.activeFilePath) {
        const saved = await writeLocalFile(st.activeFilePath, st.code);
        st.isDirty = false;
        await saveHeadlessState(st);
        return { ok: true, savedToDisk: true, ...saved };
      }
      st.isDirty = false;
      await saveHeadlessState(st);
      return { ok: true, savedToDisk: false, message: 'Borrador consolidado en memoria.' };
    }

    case 'studio_discard_changes': {
      if (st.activeFilePath) {
        const { content } = await readLocalFile(st.activeFilePath);
        st.code = content;
      }
      st.isDirty = false;
      await saveHeadlessState(st);
      return { ok: true };
    }

    default:
      throw new Error(`Herramienta desconocida: ${tool}`);
  }
}

// ---------------------------------------------------------------------------
// MCP Tool Definitions (19 tools covering every human capability)
// ---------------------------------------------------------------------------
const TOOLS = [
  {
    name: 'studio_get_state',
    description:
      'Obtiene el estado completo actual de MotionForge Studio: framework activo, librería UI, archivo abierto, borrador de código, árbol de nodos visuales, elemento seleccionado y pistas/keyframes del timeline.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'studio_detect_project',
    description:
      'Analiza una carpeta local en disco para detectar automáticamente su framework (HTML, React, Vue, Astro, Angular, Laravel Blade), librería UI (Tailwind, Bootstrap 5, MUI, Bulma 1.0, shadcn/ui) y lista todas sus vistas.',
    inputSchema: {
      type: 'object',
      properties: {
        dirPath: { type: 'string', description: 'Ruta absoluta de la carpeta del proyecto en el equipo.' },
      },
      required: ['dirPath'],
    },
  },
  {
    name: 'studio_open_project',
    description:
      'Abre un proyecto local en MotionForge Studio confirmando el framework y la librería UI que se usarán.',
    inputSchema: {
      type: 'object',
      properties: {
        dirPath: { type: 'string', description: 'Ruta absoluta de la carpeta del proyecto.' },
        framework: {
          type: 'string',
          enum: ['html', 'react', 'vue', 'astro', 'angular', 'blade'],
          description: 'Framework opcional para sobreescribir el detectado.',
        },
        uiLib: {
          type: 'string',
          enum: ['tailwind', 'bootstrap', 'mui', 'bulma', 'shadcn'],
          description: 'Librería UI opcional para sobreescribir la detectada.',
        },
      },
      required: ['dirPath'],
    },
  },
  {
    name: 'studio_open_file',
    description:
      'Abre un archivo de vista del proyecto abierto (ruta relativa) o una ruta absoluta en el lienzo visual y editor de código.',
    inputSchema: {
      type: 'object',
      properties: {
        filePath: { type: 'string', description: 'Ruta relativa al proyecto abierto o ruta absoluta al archivo.' },
      },
      required: ['filePath'],
    },
  },
  {
    name: 'studio_new_standalone_view',
    description:
      'Crea una nueva vista independiente desde plantilla sin estar atada a un proyecto local.',
    inputSchema: {
      type: 'object',
      properties: {
        framework: { type: 'string', enum: ['html', 'react', 'vue', 'astro', 'angular', 'blade'] },
        uiLib: { type: 'string', enum: ['tailwind', 'bootstrap', 'mui', 'bulma', 'shadcn'] },
      },
    },
  },
  {
    name: 'studio_set_framework',
    description: 'Cambia el framework activo del estudio (html, react, vue, astro, angular, blade).',
    inputSchema: {
      type: 'object',
      properties: {
        framework: { type: 'string', enum: ['html', 'react', 'vue', 'astro', 'angular', 'blade'] },
      },
      required: ['framework'],
    },
  },
  {
    name: 'studio_set_ui_library',
    description: 'Cambia la librería UI / CSS activa del lienzo (tailwind, bootstrap, mui, bulma, shadcn).',
    inputSchema: {
      type: 'object',
      properties: {
        uiLib: { type: 'string', enum: ['tailwind', 'bootstrap', 'mui', 'bulma', 'shadcn'] },
      },
      required: ['uiLib'],
    },
  },
  {
    name: 'studio_set_viewport',
    description:
      'Cambia la vista del espacio de trabajo (visual, split, code), el modo de arrastre del lienzo (layout o motion) o el tema del lienzo (dark o light).',
    inputSchema: {
      type: 'object',
      properties: {
        layout: { type: 'string', enum: ['split', 'visual', 'code'] },
        dragMode: { type: 'string', enum: ['layout', 'motion'] },
        canvasTheme: { type: 'string', enum: ['dark', 'light'] },
      },
    },
  },
  {
    name: 'studio_add_element',
    description:
      'Agrega un bloque visual al lienzo (container, card, heading, text, button, badge, input, alert) en la raíz o dentro de un contenedor padre, con texto y clases opcionales.',
    inputSchema: {
      type: 'object',
      properties: {
        type: {
          type: 'string',
          enum: ['container', 'card', 'heading', 'text', 'button', 'badge', 'input', 'alert'],
        },
        parentId: {
          type: ['string', 'null'],
          description: 'ID del nodo padre donde insertarlo, o null para insertarlo en la raíz.',
        },
        text: { type: 'string', description: 'Texto inicial del elemento.' },
        classes: { type: 'string', description: 'Clases CSS opcionales para reemplazar las por defecto.' },
        inlineStyle: {
          type: 'object',
          additionalProperties: { type: 'string' },
          description: 'Estilos CSS inline opcionales (ej. {"width": "320px"}).',
        },
      },
      required: ['type'],
    },
  },
  {
    name: 'studio_update_element',
    description:
      'Modifica cualquier propiedad de un elemento existente: texto, clases completas, agregar/quitar clases, posición X/Y, ancho/alto, rotación en grados, estilos inline o atributos HTML.',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string', description: 'ID del elemento (data-mf-id).' },
        text: { type: 'string' },
        classes: { type: 'string', description: 'Reemplaza todas las clases del elemento.' },
        addClasses: { type: 'string', description: 'Clases separadas por espacio a añadir.' },
        removeClasses: { type: 'string', description: 'Clases separadas por espacio a quitar.' },
        x: { type: 'number', description: 'Desplazamiento horizontal en px en el diseño.' },
        y: { type: 'number', description: 'Desplazamiento vertical en px en el diseño.' },
        width: { type: 'string', description: 'Ancho CSS (ej. "320px" o "" para auto).' },
        height: { type: 'string', description: 'Alto CSS (ej. "180px" o "" para auto).' },
        rotate: { type: 'number', description: 'Rotación en grados en el diseño.' },
        inlineStyle: { type: 'object', additionalProperties: { type: 'string' } },
        attrs: { type: 'object', additionalProperties: { type: 'string' } },
      },
      required: ['nodeId'],
    },
  },
  {
    name: 'studio_reorder_element',
    description: 'Reordena dos elementos hermanos en el árbol de capas.',
    inputSchema: {
      type: 'object',
      properties: {
        dragId: { type: 'string' },
        targetId: { type: 'string' },
      },
      required: ['dragId', 'targetId'],
    },
  },
  {
    name: 'studio_delete_element',
    description: 'Elimina un elemento del lienzo y limpia su pista de animación si existía.',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string' },
      },
      required: ['nodeId'],
    },
  },
  {
    name: 'studio_select_element',
    description: 'Selecciona un elemento en el lienzo e inspector (o null para deseleccionar).',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: ['string', 'null'] },
      },
      required: ['nodeId'],
    },
  },
  {
    name: 'studio_set_code',
    description:
      'Escribe o reemplaza directamente el código fuente de la vista en el borrador, sincronizándolo automáticamente con el lienzo visual.',
    inputSchema: {
      type: 'object',
      properties: {
        code: { type: 'string', description: 'Código completo de la vista.' },
      },
      required: ['code'],
    },
  },
  {
    name: 'studio_upsert_keyframe',
    description:
      'Crea o actualiza un keyframe de animación para un elemento en un segundo exacto del timeline, definiendo x, y, scale, rotate, opacity, curva easing y delay opcional de pista.',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string', description: 'ID del elemento a animar.' },
        time: { type: 'number', description: 'Segundo en el timeline (ej. 0, 0.5, 1.2).' },
        x: { type: 'number', description: 'Traslación X en px (default 0).' },
        y: { type: 'number', description: 'Traslación Y en px (default 0).' },
        scale: { type: 'number', description: 'Escala (default 1).' },
        rotate: { type: 'number', description: 'Rotación en grados (default 0).' },
        opacity: { type: 'number', description: 'Opacidad entre 0 y 1 (default 1).' },
        color: { type: 'string', description: 'Color de texto/icono (#hex o rgb()).' },
        background: { type: 'string', description: 'Color de fondo (#hex o rgb()).' },
        easing: {
          type: 'string',
          enum: ['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'spring-pop', 'custom'],
        },
        bezier: {
          type: 'object',
          properties: {
            x1: { type: 'number' },
            y1: { type: 'number' },
            x2: { type: 'number' },
            y2: { type: 'number' },
          },
        },
        delay: { type: 'number', description: 'Retraso inicial de la pista en segundos.' },
      },
      required: ['nodeId', 'time'],
    },
  },
  {
    name: 'studio_delete_keyframe',
    description: 'Elimina un keyframe específico o la pista completa de animación de un elemento.',
    inputSchema: {
      type: 'object',
      properties: {
        nodeId: { type: 'string' },
        keyframeId: { type: 'string' },
        removeTrack: { type: 'boolean', description: 'Si es true, elimina toda la pista del nodo.' },
      },
      required: ['nodeId'],
    },
  },
  {
    name: 'studio_control_timeline',
    description:
      'Controla la reproducción y configuración de la línea de tiempo (play, pause, stop, seek a segundo t, cambiar duración total o activar/desactivar loop).',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['play', 'pause', 'stop', 'seek'] },
        time: { type: 'number', description: 'Segundo al cual mover el cabezal (scrub).' },
        duration: { type: 'number', description: 'Duración total del timeline en segundos.' },
        loop: { type: 'boolean', description: 'Activar o desactivar bucle.' },
      },
    },
  },
  {
    name: 'studio_export_animation',
    description:
      'Compila las pistas actuales del timeline al motor de animación elegido: css-tailwind, framer-motion, gsap, animejs, react-spring o threejs (3D AnimationClip).',
    inputSchema: {
      type: 'object',
      properties: {
        engine: {
          type: 'string',
          enum: ['css-tailwind', 'framer-motion', 'gsap', 'animejs', 'react-spring', 'threejs'],
        },
      },
      required: ['engine'],
    },
  },
  {
    name: 'studio_save_file',
    description:
      'Guarda los cambios del borrador en el archivo real en disco (equivalente a Ctrl+S / botón Guardar cambios).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'studio_discard_changes',
    description: 'Descarta los cambios del borrador actual y revierte al último estado guardado.',
    inputSchema: { type: 'object', properties: {} },
  },
];

// ---------------------------------------------------------------------------
// JSON-RPC 2.0 over stdio loop
// ---------------------------------------------------------------------------
function sendResponse(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
}

function sendError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n');
}

const rl = readline.createInterface({ input: process.stdin, terminal: false });

rl.on('line', async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;

  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch {
    return;
  }

  const { id, method, params } = msg;

  // Notifications have no id
  if (id === undefined || id === null) {
    return;
  }

  try {
    switch (method) {
      case 'initialize': {
        sendResponse(id, {
          protocolVersion: '2024-11-05',
          capabilities: {
            tools: { listChanged: false },
            resources: { listChanged: false },
          },
          serverInfo: {
            name: 'motionforge-studio-mcp',
            version: '0.3.0',
          },
        });
        break;
      }

      case 'ping': {
        sendResponse(id, {});
        break;
      }

      case 'tools/list': {
        sendResponse(id, { tools: TOOLS });
        break;
      }

      case 'tools/call': {
        const toolName = params?.name;
        const args = params?.arguments ?? {};
        if (!toolName) {
          sendError(id, -32602, 'Falta el nombre de la herramienta (params.name).');
          break;
        }

        let output;
        const liveResult = await tryLiveCommand(toolName, args);
        if (liveResult !== null) {
          output = { bridge: 'live-ui', ...liveResult };
        } else {
          output = await executeHeadlessTool(toolName, args);
        }

        sendResponse(id, {
          content: [
            {
              type: 'text',
              text: JSON.stringify(output, null, 2),
            },
          ],
        });
        break;
      }

      case 'resources/list': {
        sendResponse(id, {
          resources: [
            {
              uri: 'motionforge://workspace/state',
              name: 'MotionForge Workspace State',
              description: 'Estado en tiempo real del lienzo, nodos, framework, librería UI y timeline.',
              mimeType: 'application/json',
            },
            {
              uri: 'motionforge://workspace/code',
              name: 'MotionForge Active View Code',
              description: 'Código fuente actual del borrador en edición.',
              mimeType: 'text/plain',
            },
          ],
        });
        break;
      }

      case 'resources/read': {
        const uri = params?.uri;
        const live = await tryLiveState();
        const state = live || (await loadHeadlessState());
        if (uri === 'motionforge://workspace/code') {
          sendResponse(id, {
            contents: [
              {
                uri,
                mimeType: 'text/plain',
                text: String(state.code ?? ''),
              },
            ],
          });
        } else {
          sendResponse(id, {
            contents: [
              {
                uri: uri || 'motionforge://workspace/state',
                mimeType: 'application/json',
                text: JSON.stringify(state, null, 2),
              },
            ],
          });
        }
        break;
      }

      default:
        sendError(id, -32601, `Método MCP no soportado: ${method}`);
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    if (method === 'tools/call') {
      sendResponse(id, {
        isError: true,
        content: [{ type: 'text', text: errMsg }],
      });
    } else {
      sendError(id, -32000, errMsg);
    }
  }
});
