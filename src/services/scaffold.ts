export const TEMPLATES = { react: 'React + Vite', vue: 'Vue + Vite', astro: 'Astro', html: 'HTML + Vite', angular: 'Angular' };
export type TemplateId = keyof typeof TEMPLATES;

export const createCommand = (t: TemplateId, name: string) =>
  t === 'angular' ? `npx @angular/cli@latest new ${name}` :
  t === 'astro' ? `npm create astro@latest ${name}` : `npm create vite@latest ${name} -- --template ${t === 'html' ? 'vanilla' : t === 'react' ? 'react-ts' : 'vue-ts'}`;

const TW = '<script src="https://cdn.tailwindcss.com"></script>';
const page = (body: string) => `<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n${TW}\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
const hero = (attr: string) => `<section ${attr}="p-8">\n  <h1 ${attr}="text-3xl font-bold">Hola</h1>\n</section>`;
const shell = (slot: string, attr: string) => `<div ${attr}="min-h-screen">\n  <header ${attr}="p-4 border-b">Mi app</header>\n  ${slot}\n</div>`;

export function scaffold(t: TemplateId, name: string): Record<string, string> {
  const pkg = (deps: object, dev: object, run = 'vite') =>
    JSON.stringify({ name, private: true, type: 'module', scripts: { dev: run, build: `${run} build` }, dependencies: deps, devDependencies: dev }, null, 2);
  const config = (plugin: string, from: string) =>
    `import { defineConfig } from 'vite';\nimport ${plugin} from '${from}';\n\nexport default defineConfig({ plugins: [${plugin}()] });\n`;
  const common = { '.gitignore': 'node_modules\ndist\n' };

  if (t === 'react') return { ...common,
    'package.json': pkg({ react: '^18.3.1', 'react-dom': '^18.3.1' }, { vite: '^5.4.0', '@vitejs/plugin-react': '^4.3.0' }),
    'vite.config.js': config('react', '@vitejs/plugin-react'),
    'index.html': page('<div id="root"></div>\n<script type="module" src="/src/main.jsx"></script>'),
    'src/main.jsx': "import { createRoot } from 'react-dom/client';\nimport Layout from './layouts/Layout';\nimport App from './views/Home';\n\ncreateRoot(document.getElementById('root')).render(<Layout><App /></Layout>);\n",
    'src/layouts/Layout.jsx': `export default function Layout({ children }) {\n  return (\n    ${shell('{children}', 'className')}\n  );\n}\n`,
    'src/views/Home.jsx': `export default function Home() {\n  return (\n    ${hero('className')}\n  );\n}\n`,
  };
  if (t === 'vue') return { ...common,
    'package.json': pkg({ vue: '^3.5.0' }, { vite: '^5.4.0', '@vitejs/plugin-vue': '^5.2.0' }),
    'vite.config.js': config('vue', '@vitejs/plugin-vue'),
    'index.html': page('<div id="app"></div>\n<script type="module" src="/src/main.js"></script>'),
    'src/main.js': "import { createApp, h } from 'vue';\nimport Layout from './layouts/Layout.vue';\nimport Home from './views/Home.vue';\n\ncreateApp({ render: () => h(Layout, null, { default: () => h(Home) }) }).mount('#app');\n",
    'src/layouts/Layout.vue': `<template>\n${shell('<slot />', 'class')}\n</template>\n`,
    'src/views/Home.vue': `<template>\n${hero('class')}\n</template>\n`,
  };
  if (t === 'astro') return { ...common,
    'package.json': pkg({ astro: '^5.0.0' }, {}, 'astro'),
    'src/layouts/Layout.astro': `---\n---\n${page(shell('<slot />', 'class')).replace(TW, TW.replace('<script', '<script is:inline'))}`,
    'src/pages/index.astro': `---\nimport Layout from '../layouts/Layout.astro';\n---\n<Layout>\n${hero('class')}\n</Layout>\n`,
  };
  if (t === 'angular') return { ...common,
    '.gitignore': 'node_modules\ndist\n.angular\n',
    'package.json': JSON.stringify({ name, private: true, scripts: { dev: 'ng serve', build: 'ng build' },
      dependencies: { '@angular/common': '^22.0.0', '@angular/compiler': '^22.0.0', '@angular/core': '^22.0.0', '@angular/platform-browser': '^22.0.0', '@angular/router': '^22.0.0', rxjs: '^7.8.0', tslib: '^2.8.0' },
      devDependencies: { '@angular/build': '^22.0.0', '@angular/cli': '^22.0.0', '@angular/compiler-cli': '^22.0.0', typescript: '~6.0.0' } }, null, 2),
    'angular.json': JSON.stringify({ version: 1, projects: { [name]: { projectType: 'application', root: '', sourceRoot: 'src', architect: {
      build: { builder: '@angular/build:application', options: { browser: 'src/main.ts', index: 'src/index.html', tsConfig: 'tsconfig.json' } },
      serve: { builder: '@angular/build:dev-server', options: { buildTarget: `${name}:build` } },
    } } } }, null, 2),
    'tsconfig.json': JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'preserve', strict: true, skipLibCheck: true }, files: ['src/main.ts'], include: ['src/**/*.d.ts'] }, null, 2),
    'src/index.html': page('<app-root></app-root>'),
    'src/main.ts': "import { bootstrapApplication } from '@angular/platform-browser';\nimport { provideRouter } from '@angular/router';\nimport { AppComponent } from './app/app.component';\nimport { HomeComponent } from './app/views/home.component';\n\nbootstrapApplication(AppComponent, { providers: [provideRouter([{ path: '', component: HomeComponent }])] });\n",
    'src/app/app.component.ts': "import { Component } from '@angular/core';\nimport { RouterOutlet } from '@angular/router';\n\n@Component({ selector: 'app-root', imports: [RouterOutlet], templateUrl: './app.component.html' })\nexport class AppComponent {}\n",
    'src/app/app.component.html': `${shell('<router-outlet />', 'class')}\n`,
    'src/app/views/home.component.ts': "import { Component } from '@angular/core';\n\n@Component({ selector: 'app-home', templateUrl: './home.component.html' })\nexport class HomeComponent {}\n",
    'src/app/views/home.component.html': `${hero('class')}\n`,
  };
  return { ...common, 'package.json': pkg({}, { vite: '^5.4.0' }), 'index.html': page(hero('class')) };
}
