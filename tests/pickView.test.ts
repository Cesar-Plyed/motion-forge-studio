import { describe, expect, it } from 'vitest';
import { pickInitialFile } from '../src/services/pickView';

describe('vista inicial', () => {
  it('abre la página y no index.html ni el layout', () => {
    expect(pickInitialFile(['index.html', 'src/layouts/Layout.jsx', 'src/main.jsx', 'src/views/Home.jsx'], 'react')).toBe('src/views/Home.jsx');
    expect(pickInitialFile(['index.html', 'src/App.js'], 'react')).toBe('src/App.js');
    expect(pickInitialFile(['src/app/app.component.html', 'src/app/views/home.component.html', 'src/index.html'], 'angular')).toBe('src/app/views/home.component.html');
    expect(pickInitialFile(['src/pages/index.astro', 'src/layouts/Layout.astro'], 'astro')).toBe('src/pages/index.astro');
  });
});
