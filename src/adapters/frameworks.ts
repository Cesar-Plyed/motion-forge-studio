import type { FrameworkAdapter, FrameworkId, UiLibraryId } from '../types/studio';
import { UI_LIBRARIES } from './uiLibraries';

function buildStarterBody(uiLib: UiLibraryId, classAttr: 'class' | 'className'): string {
  const lib = UI_LIBRARIES[uiLib];
  const c = classAttr;

  if (uiLib === 'bulma') {
    return `<section ${c}="box p-5 is-flex is-flex-direction-column" ${classAttr === 'className' ? "style={{ maxWidth: '460px', gap: '12px' }}" : 'style="max-width: 460px; gap: 12px;"'} data-mf-id="node-hero-card">
  <span ${c}="tag is-success is-light is-rounded" ${classAttr === 'className' ? "style={{ width: 'fit-content' }}" : 'style="width: fit-content;"'} data-mf-id="node-badge">Bulma 1.0 + MotionForge</span>
  <h2 ${c}="title is-4 mb-0" data-mf-id="node-title">Diseña y anima con Bulma</h2>
  <p ${c}="subtitle is-6 mb-2" data-mf-id="node-desc">Arrastra o redimensiona cualquier capa directamente en el lienzo. Guarda con Ctrl+S.</p>
  <div ${c}="is-flex is-align-items-center" ${classAttr === 'className' ? "style={{ gap: '12px' }}" : 'style="gap: 12px;"'} data-mf-id="node-actions">
    <button ${c}="button is-primary is-rounded has-text-weight-semibold" data-mf-id="node-cta">Probar Animación</button>
    <div ${c}="notification is-link is-light mb-0 p-3" data-mf-id="node-box">Caja Animable</div>
  </div>
</section>`;
  }

  if (uiLib === 'shadcn') {
    return `<section ${c}="sh-card rounded-xl border border-border bg-card text-card-foreground shadow-sm p-6 flex flex-col gap-3 max-w-md" data-mf-id="node-hero-card">
  <span ${c}="sh-badge w-fit" data-mf-id="node-badge">shadcn/ui + MotionForge</span>
  <h2 ${c}="text-2xl font-semibold leading-none tracking-tight text-card-foreground" data-mf-id="node-title">Interfaz con tokens shadcn/ui</h2>
  <p ${c}="text-sm text-muted-foreground leading-relaxed" data-mf-id="node-desc">Alterna entre tema Oscuro/Claro en el lienzo, arrastra capas y sincroniza al guardar (Ctrl+S).</p>
  <div ${c}="flex items-center gap-3 pt-2" data-mf-id="node-actions">
    <button ${c}="sh-btn-primary inline-flex items-center justify-center rounded-md text-sm font-medium bg-primary text-primary-foreground px-4 py-2 shadow-sm cursor-pointer" data-mf-id="node-cta">Acción Principal</button>
    <div ${c}="rounded-lg border border-border bg-muted text-muted-foreground px-4 py-2 text-sm" data-mf-id="node-box">Caja Animable</div>
  </div>
</section>`;
  }

  const subTextClass =
    uiLib === 'tailwind'
      ? 'text-slate-300 text-sm leading-relaxed'
      : uiLib === 'bootstrap'
      ? 'text-light opacity-75 small mb-3'
      : 'mui-body1 mui-text-muted';
  const rowClass =
    uiLib === 'tailwind'
      ? 'flex items-center gap-3 pt-2'
      : uiLib === 'bootstrap'
      ? 'd-flex align-items-center gap-2 pt-2'
      : 'mui-stack-row';
  const badgeClass =
    uiLib === 'tailwind'
      ? 'px-3 py-1 bg-emerald-500/20 text-emerald-300 text-xs font-semibold rounded-full w-fit'
      : uiLib === 'bootstrap'
      ? 'badge rounded-pill text-bg-success mb-2 align-self-start'
      : 'mui-px-3 mui-py-2 mui-bg-success mui-rounded-pill mui-text-white';

  return `<section ${c}="${lib.defaultCardClasses}" data-mf-id="node-hero-card">
  <span ${c}="${badgeClass}" data-mf-id="node-badge">MotionForge Studio</span>
  <h2 ${c}="${lib.defaultHeadingClasses}" data-mf-id="node-title">Diseña y anima sin fricción</h2>
  <p ${c}="${subTextClass}" data-mf-id="node-desc">Arrastra o redimensiona en el lienzo. Los cambios solo se escriben en disco al guardar (Ctrl+S).</p>
  <div ${c}="${rowClass}" data-mf-id="node-actions">
    <button ${c}="${lib.defaultButtonClasses}" data-mf-id="node-cta">Probar Animación</button>
    <div ${c}="${lib.defaultBoxClasses}" data-mf-id="node-box">Caja Animable</div>
  </div>
</section>`;
}

export const FRAMEWORK_ADAPTERS: Record<FrameworkId, FrameworkAdapter> = {
  html: {
    id: 'html',
    label: 'HTML Puro',
    extension: '.html',
    badgeColor: 'bg-orange-500/20 text-orange-300 border-orange-500/30',
    classAttr: 'class',
    createStarterTemplate: (uiLib) => buildStarterBody(uiLib, 'class'),
    extractMarkup: (fullCode) => {
      const bodyMatch = fullCode.match(/([\s\S]*?<body[^>]*>)([\s\S]*?)(<\/body>[\s\S]*)/i);
      if (bodyMatch) {
        return {
          wrapperBefore: bodyMatch[1] + '\n',
          markup: bodyMatch[2].trim(),
          wrapperAfter: '\n' + bodyMatch[3],
          bladeTokens: {},
        };
      }
      return { wrapperBefore: '', markup: fullCode, wrapperAfter: '', bladeTokens: {} };
    },
    injectMarkup: (markup, before, after) => `${before}${markup}${after}`,
  },

  react: {
    id: 'react',
    label: 'React (JSX/TSX)',
    extension: '.tsx',
    badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    classAttr: 'className',
    createStarterTemplate: (uiLib) => `import React from 'react';

export function HeroView() {
  return (
${buildStarterBody(uiLib, 'className')
  .split('\n')
  .map((l) => '    ' + l)
  .join('\n')}
  );
}
`,
    extractMarkup: (fullCode) => {
      const match = fullCode.match(/([\s\S]*?return\s*\(\s*\n?)([\s\S]*?)(\n?\s*\)\s*;[\s\S]*)/);
      if (match) {
        return {
          wrapperBefore: match[1],
          markup: match[2].replace(/\bclassName=/g, 'class=').trim(),
          wrapperAfter: match[3],
          bladeTokens: {},
        };
      }
      return {
        wrapperBefore: '',
        markup: fullCode.replace(/\bclassName=/g, 'class='),
        wrapperAfter: '',
        bladeTokens: {},
      };
    },
    injectMarkup: (markup, before, after) => {
      const jsx = markup.replace(/\bclass=/g, 'className=');
      const indented = before
        ? jsx
            .split('\n')
            .map((l) => '    ' + l)
            .join('\n')
        : jsx;
      // La sangría que quedó en `before` se quita para que no crezca en cada guardado.
      return `${before.replace(/(\n)[ \t]+$/, '$1')}${indented}${after}`;
    },
  },

  vue: {
    id: 'vue',
    label: 'Vue (SFC)',
    extension: '.vue',
    badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    classAttr: 'class',
    createStarterTemplate: (uiLib) => `<template>
${buildStarterBody(uiLib, 'class')
  .split('\n')
  .map((l) => '  ' + l)
  .join('\n')}
</template>

<script setup lang="ts">
// Lógica del componente Vue
</script>
`,
    extractMarkup: (fullCode) => {
      const match = fullCode.match(
        /([\s\S]*?<template[^>]*>\s*\n?)([\s\S]*?)(\n?\s*<\/template>[\s\S]*)/i
      );
      if (match) {
        return {
          wrapperBefore: match[1],
          markup: match[2].trim(),
          wrapperAfter: match[3],
          bladeTokens: {},
        };
      }
      return { wrapperBefore: '', markup: fullCode, wrapperAfter: '', bladeTokens: {} };
    },
    injectMarkup: (markup, before, after) => {
      const indented = before
        ? markup
            .split('\n')
            .map((l) => '  ' + l)
            .join('\n')
        : markup;
      return `${before}${indented}${after}`;
    },
  },

  astro: {
    id: 'astro',
    label: 'Astro',
    extension: '.astro',
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    classAttr: 'class',
    createStarterTemplate: (uiLib) => `---
const title = "MotionForge Astro View";
---

${buildStarterBody(uiLib, 'class')}
`,
    extractMarkup: (fullCode) => {
      const match = fullCode.match(/^(---[\s\S]*?---\s*\n?)([\s\S]*)$/);
      if (match) {
        return {
          wrapperBefore: match[1],
          markup: match[2].trim(),
          wrapperAfter: '\n',
          bladeTokens: {},
        };
      }
      return { wrapperBefore: '', markup: fullCode, wrapperAfter: '', bladeTokens: {} };
    },
    injectMarkup: (markup, before, after) => `${before}${markup}${after}`,
  },

  angular: {
    id: 'angular',
    label: 'Angular',
    extension: '.component.html',
    badgeColor: 'bg-red-500/20 text-red-300 border-red-500/30',
    classAttr: 'class',
    createStarterTemplate: (uiLib) => `<!-- Angular Component Template -->
${buildStarterBody(uiLib, 'class')}
`,
    extractMarkup: (fullCode) => ({
      wrapperBefore: '',
      markup: fullCode,
      wrapperAfter: '',
      bladeTokens: {},
    }),
    injectMarkup: (markup, before, after) => `${before}${markup}${after}`,
  },
};

export const FRAMEWORK_LIST: FrameworkAdapter[] = Object.values(FRAMEWORK_ADAPTERS);
