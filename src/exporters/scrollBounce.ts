import type { FrameworkId } from '../types/studio';
export interface ScrollOptions { hitsX: number; hitsY: number; startX?: number; startY?: number; colors: string[] }

/** Onda triangular: va de una pared a la otra y regresa. */
export const wave = (t: number) => 1 - Math.abs((t % 2) - 1);
export const colorAt = (p: number, colors: string[]) => {
  const seg = p * (colors.length - 1);
  const i = Math.min(Math.floor(seg), colors.length - 2);
  return `color-mix(in srgb, ${colors[i + 1]} ${Math.round((seg - i) * 100)}%, ${colors[i]})`;
};

export const scrollFile = (fw: FrameworkId, lang: 'ts' | 'js') =>
  ({ react: `useScrollBounce.${lang}`, vue: `useScrollBounce.${lang}`, angular: 'scroll-bounce.directive.ts', astro: 'ScrollBounce.astro', html: 'scroll-bounce.html' })[fw];

/** Envuelve la función en la forma propia de cada framework. */
export function scrollCode(nodeId: string, o: ScrollOptions, lang: 'ts' | 'js', fw: FrameworkId = 'react'): string {
  if (fw === 'angular') lang = 'ts';
  if (fw === 'html') lang = 'js';
  const core = scrollCore(nodeId, o, lang);
  if (fw === 'react') return `import { useEffect } from 'react';\n\n${core}\n// En tu componente: useScrollBounce();\nexport function useScrollBounce() {\n  useEffect(() => scrollBounce(), []);\n}\n`;
  if (fw === 'vue') return `import { onBeforeUnmount, onMounted } from 'vue';\n\n${core}\n// En <script setup>: useScrollBounce();\nexport function useScrollBounce() {\n  let stop${lang === 'ts' ? ': (() => void) | undefined' : ''};\n  onMounted(() => { stop = scrollBounce(); });\n  onBeforeUnmount(() => stop?.());\n}\n`;
  if (fw === 'angular') return `import { AfterViewInit, Directive, ElementRef, OnDestroy, inject } from '@angular/core';\n\n${core}\n// Agrégala en imports y usa <div appScrollBounce>.\n@Directive({ selector: '[appScrollBounce]' })\nexport class ScrollBounceDirective implements AfterViewInit, OnDestroy {\n  private host = inject<ElementRef<HTMLElement>>(ElementRef);\n  private stop = () => {};\n  ngAfterViewInit() { this.stop = scrollBounce(this.host.nativeElement); }\n  ngOnDestroy() { this.stop(); }\n}\n`;
  return `<script>\n${core.replace('export function', 'function')}\nscrollBounce();\n</script>\n`;
}

function scrollCore(nodeId: string, o: ScrollOptions, lang: 'ts' | 'js'): string {
  const ts = (type: string) => (lang === 'ts' ? type : '');
  return `// Efecto scroll: rebota en los bordes de la ventana y cambia el fondo.
export function scrollBounce(target${ts(': string | HTMLElement')} = '[data-mf-id="${nodeId}"]') {
  const el = typeof target === 'string' ? document.querySelector${ts('<HTMLElement>')}(target) : target;
  if (!el) return () => {};
  const colors = ${JSON.stringify(o.colors)};
  const wave = (t${ts(': number')}) => 1 - Math.abs((t % 2) - 1);
  const before = el.getAttribute('style');
  const { background, minHeight } = document.body.style;
  Object.assign(el.style, { position: 'fixed', left: '0', top: '0', margin: '0', zIndex: '10' });
  document.body.style.minHeight = '400vh';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame = 0;

  const update = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    const seg = p * (colors.length - 1);
    const i = Math.min(Math.floor(seg), colors.length - 2);
    document.body.style.background = \`color-mix(in srgb, \${colors[i + 1]} \${(seg - i) * 100}%, \${colors[i]})\`;
    if (still) return;
    const x = wave(${o.startX ?? 0} + p * ${o.hitsX}) * (innerWidth - el.offsetWidth);
    const y = wave(${o.startY ?? 0} + p * ${o.hitsY}) * (innerHeight - el.offsetHeight);
    el.style.translate = \`\${x}px \${y}px\`; // no pisa las animaciones de transform
    if (el.tagName === 'MODEL-VIEWER') el.setAttribute('camera-orbit', \`\${p * 360}deg 75deg auto\`);
  };
  const onScroll = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  update();

  return () => {
    removeEventListener('scroll', onScroll);
    removeEventListener('resize', onScroll);
    cancelAnimationFrame(frame);
    if (before === null) el.removeAttribute('style');
    else el.setAttribute('style', before);
    Object.assign(document.body.style, { background, minHeight });
  };
}
`;
}
