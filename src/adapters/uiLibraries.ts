import type { UiLibraryId, UiLibrarySpec } from '../types/studio';

export const UI_LIBRARIES: Record<UiLibraryId, UiLibrarySpec> = {
  tailwind: {
    id: 'tailwind',
    label: 'Tailwind CSS',
    status: 'active',
    description: 'Utilidades atómicas en vivo (v3/v4).',
    quickClasses: {
      padding: ['p-2', 'p-4', 'p-6', 'p-8', 'px-6 py-3'],
      background: [
        'bg-slate-900',
        'bg-indigo-600',
        'bg-emerald-600',
        'bg-rose-600',
        'bg-white',
        'bg-gradient-to-r from-indigo-500 to-purple-600',
      ],
      text: [
        'text-white',
        'text-slate-200',
        'text-slate-900',
        'text-sm',
        'text-xl font-bold',
        'text-3xl font-extrabold',
      ],
      radius: ['rounded-none', 'rounded-md', 'rounded-xl', 'rounded-2xl', 'rounded-full'],
      shadow: ['shadow-none', 'shadow-md', 'shadow-xl', 'shadow-2xl'],
      layout: ['flex flex-col gap-4', 'flex items-center gap-3', 'grid grid-cols-2 gap-4', 'block'],
    },
    defaultButtonClasses:
      'px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl shadow-lg cursor-pointer inline-flex items-center justify-center',
    defaultCardClasses:
      'p-6 bg-slate-800/90 border border-slate-700 rounded-2xl shadow-xl flex flex-col gap-3 max-w-md',
    defaultHeadingClasses: 'text-2xl font-bold text-white tracking-tight',
    defaultBoxClasses:
      'p-4 bg-indigo-500/20 border border-indigo-400/40 rounded-xl text-indigo-100',
    defaultInputClasses:
      'w-full px-3.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-sm focus:outline-none focus:border-indigo-500',
    defaultAlertClasses:
      'p-4 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-200 text-sm',
  },

  bootstrap: {
    id: 'bootstrap',
    label: 'Bootstrap 5+',
    status: 'active',
    description: 'Componentes y utilidades Bootstrap 5.3+.',
    previewCdnCss: 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css',
    quickClasses: {
      padding: ['p-2', 'p-3', 'p-4', 'p-5', 'px-4 py-2'],
      background: ['bg-dark', 'bg-primary', 'bg-success', 'bg-danger', 'bg-light', 'bg-secondary'],
      text: ['text-white', 'text-light', 'text-dark', 'fs-6', 'fs-4 fw-bold', 'fs-2 fw-bold'],
      radius: ['rounded-0', 'rounded-2', 'rounded-4', 'rounded-pill'],
      shadow: ['shadow-none', 'shadow-sm', 'shadow', 'shadow-lg'],
      layout: ['d-flex flex-column gap-3', 'd-flex align-items-center gap-3', 'row g-3', 'd-block'],
      variants: ['btn btn-primary', 'btn btn-outline-light', 'badge text-bg-success', 'alert alert-info'],
    },
    defaultButtonClasses: 'btn btn-primary px-4 py-2 rounded-3 shadow-sm fw-semibold',
    defaultCardClasses: 'card bg-dark text-white border-secondary p-4 rounded-4 shadow-lg',
    defaultHeadingClasses: 'h3 fw-bold text-white mb-2',
    defaultBoxClasses: 'p-3 bg-primary bg-opacity-25 border border-primary rounded-3 text-white',
    defaultInputClasses: 'form-control bg-dark text-white border-secondary',
    defaultAlertClasses: 'alert alert-primary mb-0 rounded-3',
  },

  mui: {
    id: 'mui',
    label: 'Material-UI (MUI)',
    status: 'active',
    description: 'Sistema Material Design con tokens y clases MUI.',
    quickClasses: {
      padding: ['mui-p-2', 'mui-p-3', 'mui-p-4', 'mui-px-3 mui-py-2'],
      background: ['mui-bg-surface', 'mui-bg-primary', 'mui-bg-secondary', 'mui-bg-success', 'mui-bg-paper'],
      text: ['mui-text-white', 'mui-text-muted', 'mui-h5', 'mui-h4', 'mui-body1'],
      radius: ['mui-rounded-sm', 'mui-rounded-md', 'mui-rounded-lg', 'mui-rounded-pill'],
      shadow: ['mui-elev-0', 'mui-elev-2', 'mui-elev-4', 'mui-elev-8'],
      layout: ['mui-stack-col', 'mui-stack-row', 'mui-grid-2'],
      variants: ['mui-btn mui-btn-contained', 'mui-btn mui-btn-outlined', 'mui-paper', 'mui-alert'],
    },
    defaultButtonClasses: 'mui-btn mui-btn-contained mui-bg-primary mui-rounded-md mui-elev-2',
    defaultCardClasses: 'mui-paper mui-bg-surface mui-p-4 mui-rounded-lg mui-elev-4 mui-stack-col',
    defaultHeadingClasses: 'mui-h4 mui-text-white',
    defaultBoxClasses: 'mui-box mui-bg-paper mui-p-3 mui-rounded-md mui-elev-2',
    defaultInputClasses: 'mui-input mui-rounded-sm',
    defaultAlertClasses: 'mui-alert mui-rounded-md',
  },

  bulma: {
    id: 'bulma',
    label: 'Bulma CSS (v1.0)',
    status: 'active',
    description: 'Framework CSS moderno basado en Flexbox/Grid con tema claro/oscuro nativo.',
    previewCdnCss: 'https://cdn.jsdelivr.net/npm/bulma@1.0.2/css/bulma.min.css',
    quickClasses: {
      padding: ['p-2', 'p-4', 'p-5', 'p-6', 'px-5 py-3'],
      background: [
        'has-background-dark',
        'has-background-primary',
        'has-background-link',
        'has-background-info',
        'has-background-success',
        'has-background-warning',
        'has-background-danger',
      ],
      text: [
        'title is-3',
        'title is-4',
        'subtitle is-6',
        'has-text-white',
        'has-text-grey-light',
        'has-text-weight-bold',
      ],
      radius: ['is-radiusless', 'is-rounded'],
      shadow: ['is-shadowless', 'box'],
      layout: ['is-flex is-flex-direction-column', 'is-flex is-align-items-center', 'columns is-variable is-4', 'buttons'],
      variants: [
        'button is-primary',
        'button is-link is-outlined',
        'button is-info is-light',
        'button is-rounded',
        'tag is-success is-medium',
        'notification is-link is-light',
        'card',
      ],
    },
    defaultButtonClasses: 'button is-primary is-rounded has-text-weight-semibold',
    defaultCardClasses: 'box p-5 is-flex is-flex-direction-column',
    defaultHeadingClasses: 'title is-4 mb-2',
    defaultBoxClasses: 'notification is-link is-light mb-0 p-3',
    defaultInputClasses: 'input is-rounded',
    defaultAlertClasses: 'notification is-warning is-light mb-0',
  },

  shadcn: {
    id: 'shadcn',
    label: 'shadcn/ui',
    status: 'active',
    description: 'Tokens semánticos Radix + Tailwind CSS con variables HSL (Claro/Oscuro).',
    quickClasses: {
      padding: ['p-2', 'p-4', 'p-6', 'px-4 py-2', 'px-6 py-3'],
      background: [
        'bg-background text-foreground',
        'bg-card text-card-foreground',
        'bg-primary text-primary-foreground',
        'bg-secondary text-secondary-foreground',
        'bg-muted text-muted-foreground',
        'bg-accent text-accent-foreground',
        'bg-destructive text-destructive-foreground',
      ],
      text: [
        'text-2xl font-semibold tracking-tight',
        'text-lg font-semibold',
        'text-sm text-muted-foreground',
        'text-xs font-medium',
      ],
      radius: ['rounded-sm', 'rounded-md', 'rounded-lg', 'rounded-xl', 'rounded-full'],
      shadow: ['shadow-none', 'shadow-sm', 'shadow-md', 'shadow-lg'],
      layout: ['flex flex-col space-y-3', 'flex items-center gap-3', 'grid grid-cols-2 gap-4'],
      variants: [
        'sh-btn-primary',
        'sh-btn-secondary',
        'sh-btn-outline',
        'sh-btn-ghost',
        'sh-btn-destructive',
        'sh-badge',
        'sh-card',
        'sh-alert',
      ],
    },
    defaultButtonClasses:
      'sh-btn-primary inline-flex items-center justify-center rounded-md text-sm font-medium bg-primary text-primary-foreground px-4 py-2 shadow-sm transition-colors cursor-pointer',
    defaultCardClasses:
      'sh-card rounded-xl border border-border bg-card text-card-foreground shadow-sm p-6 flex flex-col gap-3 max-w-md',
    defaultHeadingClasses: 'text-2xl font-semibold leading-none tracking-tight text-card-foreground',
    defaultBoxClasses:
      'rounded-lg border border-border bg-muted text-muted-foreground px-4 py-3 text-sm',
    defaultInputClasses:
      'sh-input flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring',
    defaultAlertClasses:
      'sh-alert relative w-full rounded-lg border border-border bg-card text-card-foreground p-4 text-sm',
  },
};

export const MUI_RUNTIME_CSS = `
.mui-paper { border: 1px solid rgba(255,255,255,0.12); font-family: Roboto, system-ui, sans-serif; transition: all 0.2s ease; }
.mui-box { border: 1px solid rgba(144,202,249,0.28); font-family: Roboto, system-ui, sans-serif; }
.mui-btn { display: inline-flex; align-items: center; justify-content: center; border: none; padding: 10px 20px; font-weight: 600; font-size: 0.875rem; letter-spacing: 0.03em; text-transform: uppercase; cursor: pointer; color: #fff; font-family: Roboto, system-ui, sans-serif; }
.mui-btn-contained { background: #1976d2; }
.mui-btn-outlined { background: transparent; border: 1px solid rgba(144,202,249,0.6); color: #90caf9; }
.mui-input { width: 100%; padding: 10px 12px; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.23); color: #fff; font-size: 0.9rem; outline: none; }
.mui-input:focus { border-color: #90caf9; }
.mui-alert { padding: 12px 16px; background: rgba(2, 136, 209, 0.16); border: 1px solid rgba(41, 182, 246, 0.45); color: #b3e5fc; font-size: 0.875rem; }
.mui-bg-surface { background: #1e2433; color: #f8fafc; }
.mui-bg-paper { background: #262f42; color: #f8fafc; }
.mui-bg-primary { background: #1976d2; color: #fff; }
.mui-bg-secondary { background: #9c27b0; color: #fff; }
.mui-bg-success { background: #2e7d32; color: #fff; }
.mui-p-2 { padding: 12px; }
.mui-p-3 { padding: 18px; }
.mui-p-4 { padding: 24px; }
.mui-px-3 { padding-left: 18px; padding-right: 18px; }
.mui-py-2 { padding-top: 10px; padding-bottom: 10px; }
.mui-rounded-sm { border-radius: 4px; }
.mui-rounded-md { border-radius: 8px; }
.mui-rounded-lg { border-radius: 16px; }
.mui-rounded-pill { border-radius: 9999px; }
.mui-elev-0 { box-shadow: none; }
.mui-elev-2 { box-shadow: 0 3px 6px rgba(0,0,0,0.3); }
.mui-elev-4 { box-shadow: 0 8px 20px rgba(0,0,0,0.4); }
.mui-elev-8 { box-shadow: 0 14px 32px rgba(0,0,0,0.55); }
.mui-stack-col { display: flex; flex-direction: column; gap: 14px; }
.mui-stack-row { display: flex; flex-direction: row; align-items: center; gap: 12px; }
.mui-grid-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.mui-text-white { color: #ffffff; }
.mui-text-muted { color: #94a3b8; }
.mui-h4 { font-size: 1.75rem; font-weight: 700; margin: 0; }
.mui-h5 { font-size: 1.25rem; font-weight: 600; margin: 0; }
.mui-body1 { font-size: 0.95rem; line-height: 1.5; margin: 0; }
`;

export const SHADCN_RUNTIME_CSS = `
.mf-canvas-stage.mf-theme-dark {
  --background: 240 10% 3.9%;
  --foreground: 0 0% 98%;
  --card: 240 10% 6%;
  --card-foreground: 0 0% 98%;
  --primary: 0 0% 98%;
  --primary-foreground: 240 5.9% 10%;
  --secondary: 240 3.7% 15.9%;
  --secondary-foreground: 0 0% 98%;
  --muted: 240 3.7% 15.9%;
  --muted-foreground: 240 5% 64.9%;
  --accent: 240 3.7% 15.9%;
  --accent-foreground: 0 0% 98%;
  --destructive: 0 62.8% 45.6%;
  --destructive-foreground: 0 0% 98%;
  --border: 240 3.7% 18%;
  --input: 240 3.7% 20%;
  --ring: 240 4.9% 83.9%;
  --radius: 0.5rem;
}

.mf-canvas-stage.mf-theme-light {
  --background: 0 0% 100%;
  --foreground: 240 10% 3.9%;
  --card: 0 0% 100%;
  --card-foreground: 240 10% 3.9%;
  --primary: 240 5.9% 10%;
  --primary-foreground: 0 0% 98%;
  --secondary: 240 4.8% 95.9%;
  --secondary-foreground: 240 5.9% 10%;
  --muted: 240 4.8% 95.9%;
  --muted-foreground: 240 3.8% 46.1%;
  --accent: 240 4.8% 95.9%;
  --accent-foreground: 240 5.9% 10%;
  --destructive: 0 84.2% 60.2%;
  --destructive-foreground: 0 0% 98%;
  --border: 240 5.9% 90%;
  --input: 240 5.9% 90%;
  --ring: 240 5.9% 10%;
  --radius: 0.5rem;
}

.mf-canvas-stage .bg-background { background-color: hsl(var(--background)); }
.mf-canvas-stage .text-foreground { color: hsl(var(--foreground)); }
.mf-canvas-stage .bg-card { background-color: hsl(var(--card)); }
.mf-canvas-stage .text-card-foreground { color: hsl(var(--card-foreground)); }
.mf-canvas-stage .bg-primary { background-color: hsl(var(--primary)); }
.mf-canvas-stage .text-primary-foreground { color: hsl(var(--primary-foreground)); }
.mf-canvas-stage .bg-secondary { background-color: hsl(var(--secondary)); }
.mf-canvas-stage .text-secondary-foreground { color: hsl(var(--secondary-foreground)); }
.mf-canvas-stage .bg-muted { background-color: hsl(var(--muted)); }
.mf-canvas-stage .text-muted-foreground { color: hsl(var(--muted-foreground)); }
.mf-canvas-stage .bg-accent { background-color: hsl(var(--accent)); }
.mf-canvas-stage .text-accent-foreground { color: hsl(var(--accent-foreground)); }
.mf-canvas-stage .bg-destructive { background-color: hsl(var(--destructive)); }
.mf-canvas-stage .text-destructive-foreground { color: hsl(var(--destructive-foreground)); }
.mf-canvas-stage .border-border { border-color: hsl(var(--border)); }
.mf-canvas-stage .border-input { border-color: hsl(var(--input)); }

.mf-canvas-stage .sh-btn-primary {
  background-color: hsl(var(--primary));
  color: hsl(var(--primary-foreground));
  border: 1px solid transparent;
}
.mf-canvas-stage .sh-btn-primary:hover { opacity: 0.9; }
.mf-canvas-stage .sh-btn-secondary {
  background-color: hsl(var(--secondary));
  color: hsl(var(--secondary-foreground));
  border: 1px solid transparent;
}
.mf-canvas-stage .sh-btn-outline {
  background-color: transparent;
  color: hsl(var(--foreground));
  border: 1px solid hsl(var(--input));
}
.mf-canvas-stage .sh-btn-outline:hover { background-color: hsl(var(--accent)); }
.mf-canvas-stage .sh-btn-ghost {
  background-color: transparent;
  color: hsl(var(--foreground));
  border: 1px solid transparent;
}
.mf-canvas-stage .sh-btn-ghost:hover { background-color: hsl(var(--accent)); }
.mf-canvas-stage .sh-btn-destructive {
  background-color: hsl(var(--destructive));
  color: hsl(var(--destructive-foreground));
}
.mf-canvas-stage .sh-badge {
  display: inline-flex;
  align-items: center;
  border-radius: 9999px;
  border: 1px solid hsl(var(--border));
  background-color: hsl(var(--secondary));
  color: hsl(var(--secondary-foreground));
  padding: 2px 10px;
  font-size: 0.75rem;
  font-weight: 600;
}
.mf-canvas-stage .sh-card {
  background-color: hsl(var(--card));
  color: hsl(var(--card-foreground));
  border: 1px solid hsl(var(--border));
}
.mf-canvas-stage .sh-alert {
  background-color: hsl(var(--card));
  color: hsl(var(--card-foreground));
  border: 1px solid hsl(var(--border));
}
`;

export const STUDIO_CDN_GUARD_CSS = `
html, body {
  background-color: #0d0f14 !important;
  color: #f1f5f9 !important;
  overflow: hidden !important;
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
}
`;
