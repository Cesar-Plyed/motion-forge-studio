import fs from 'node:fs/promises';
import path from 'node:path';

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'release',
  '.next',
  '.nuxt',
  'vendor',
  '.angular',
  'target',
  'storage',
  'src-tauri',
]);

const isJsView = (p) =>
  !/\.(config|test|spec)\.js$/.test(p) &&
  /((^|\/)(components|pages|views|layouts|screens)\/.*|(^|\/)[A-Z][\w-]*)\.js$/.test(p);

const VIEW_EXTENSIONS = [
  '.tsx',
  '.jsx',
  '.vue',
  '.astro',
  '.component.html',
  '.html',
];

async function scanFiles(rootDir, currentDir, maxFiles = 2000) {
  const results = [];
  async function walk(dir) {
    if (results.length >= maxFiles) return;
    let entries;
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
          await walk(path.join(dir, entry.name));
        }
      } else if (entry.isFile()) {
        const lower = entry.name.toLowerCase();
        if (VIEW_EXTENSIONS.some((ext) => lower.endsWith(ext)) || isJsView(path.relative(rootDir, path.join(dir, entry.name)).split(path.sep).join('/'))) {
          results.push(path.relative(rootDir, path.join(dir, entry.name)).replace(/\\/g, '/'));
        }
      }
    }
  }
  await walk(currentDir);
  return results.sort();
}

export async function detectProject(dirPath) {
  const resolved = path.resolve(dirPath);
  const stat = await fs.stat(resolved);
  if (!stat.isDirectory()) {
    throw new Error('La ruta indicada no es una carpeta válida.');
  }

  let detectedFramework = 'html';
  let detectedUiLib = 'tailwind';
  const signals = [];

  const checkExists = async (name) => {
    try {
      await fs.access(path.join(resolved, name));
      return true;
    } catch {
      return false;
    }
  };

  let pkg = null;
  if (await checkExists('package.json')) {
    try {
      const raw = await fs.readFile(path.join(resolved, 'package.json'), 'utf-8');
      pkg = JSON.parse(raw);
    } catch {
      pkg = null;
    }
  }

  const allDeps = {
    ...(pkg?.dependencies ?? {}),
    ...(pkg?.devDependencies ?? {}),
  };
  const depKeys = Object.keys(allDeps);


  if (detectedFramework === 'html') {
    if (
      allDeps['astro'] ||
      (await checkExists('astro.config.mjs')) ||
      (await checkExists('astro.config.ts'))
    ) {
      detectedFramework = 'astro';
      signals.push('Astro detectado en package.json / astro.config');
    } else if (allDeps['@angular/core'] || (await checkExists('angular.json'))) {
      detectedFramework = 'angular';
      signals.push('Angular detectado (@angular/core / angular.json)');
    } else if (allDeps['vue'] || allDeps['nuxt']) {
      detectedFramework = 'vue';
      signals.push('Vue detectado en package.json');
    } else if (allDeps['react'] || allDeps['next']) {
      detectedFramework = 'react';
      signals.push('React detectado en package.json');
    }
  }

  const hasComponentsJson = await checkExists('components.json');
  const hasRadix = depKeys.some((k) => k.startsWith('@radix-ui/'));
  const hasCvaOrTwMerge = Boolean(allDeps['class-variance-authority'] || allDeps['tailwind-merge']);

  if (hasComponentsJson || (hasRadix && hasCvaOrTwMerge)) {
    detectedUiLib = 'shadcn';
    signals.push(
      hasComponentsJson
        ? 'shadcn/ui detectado (components.json)'
        : 'shadcn/ui detectado (@radix-ui + class-variance-authority/tailwind-merge)'
    );
  } else if (allDeps['bulma'] || allDeps['buefy']) {
    detectedUiLib = 'bulma';
    signals.push('Bulma CSS detectado en package.json');
  } else if (allDeps['@mui/material']) {
    detectedUiLib = 'mui';
    signals.push('Material-UI (@mui/material) detectado');
  } else if (allDeps['bootstrap']) {
    detectedUiLib = 'bootstrap';
    signals.push('Bootstrap 5+ detectado en package.json');
  } else if (
    allDeps['tailwindcss'] ||
    (await checkExists('tailwind.config.js')) ||
    (await checkExists('tailwind.config.ts'))
  ) {
    detectedUiLib = 'tailwind';
    signals.push('Tailwind CSS detectado');
  }

  const files = await scanFiles(resolved, resolved);
  if (signals.length === 0) {
    signals.push('No se detectó framework específico; se sugiere HTML puro.');
  }

  return {
    rootPath: resolved,
    projectName: path.basename(resolved),
    detectedFramework,
    detectedUiLib,
    signals,
    files,
  };
}

export async function readLocalFile(filePath) {
  const resolved = path.resolve(String(filePath || ''));
  const content = await fs.readFile(resolved, 'utf-8');
  return { filePath: resolved, content };
}

export async function writeLocalFile(filePath, content, encoding) {
  const resolved = path.resolve(String(filePath || ''));
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(resolved, String(content ?? ''), encoding === 'base64' ? 'base64' : 'utf-8');
  return { ok: true, filePath: resolved, savedAt: new Date().toISOString() };
}
