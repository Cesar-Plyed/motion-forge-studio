// @vitest-environment jsdom
import { expect, test, vi } from 'vitest';
import ts from 'typescript';
import { angularComponent, writeProjectFiles } from '../src/services/projectFiles';
import { addModelToProject } from '../src/services/addModel';

const disk = new Map<string, any>();
const dir = (prefix: string): any => ({
  getDirectoryHandle: async (n: string) => dir(`${prefix}${n}/`),
  getFileHandle: async (n: string, o: { create: boolean }) => {
    if (!o.create && !disk.has(prefix + n)) throw new Error('no existe');
    return { createWritable: async () => ({ write: async (d: any) => disk.set(prefix + n, d), close: async () => {} }) };
  },
});
vi.mock('../src/services/localFs', () => ({
  browserDirectory: async () => dir(''),
  registerHandle() {}, writeLocalFile: vi.fn(), isDesktopRuntime: () => false,
  readLocalFile: async (p: string) => ({ content: disk.get(p.replace('browser://app/', '')) ?? (() => { throw new Error(); })() }),
}));
const project = { rootPath: 'browser://app', projectName: 'app', detectedFramework: 'angular' as const, detectedUiLib: 'tailwind' as const, signals: [], files: [] };

test('crea un componente Angular y no sobrescribe', async () => {
  const files = angularComponent('src/app/shared/miTarjeta');
  await writeProjectFiles(project, files);
  expect(disk.get('src/app/shared/mi-tarjeta/mi-tarjeta.component.ts')).toContain('class MiTarjetaComponent');
  await expect(writeProjectFiles(project, files)).rejects.toThrow('Ya existe');
  await expect(writeProjectFiles(project, { '../fuera.ts': '' })).rejects.toThrow('Ruta no válida');
});

test('agrega el modelo animado al proyecto Angular', async () => {
  disk.set('package.json', '{"dependencies":{}}');
  disk.set('angular.json', '{"assets":[{"input":"public"}]}');
  vi.stubGlobal('fetch', async () => ({ arrayBuffer: async () => new Uint8Array([1, 2]).buffer }));
  const values = { posX: 0, posY: 0, posZ: 0, rotX: 20, rotY: 0, rotZ: 0, scale: 1 };
  await addModelToProject(project, 'angular', { name: 'mi robot.glb', format: 'glb', url: 'blob:x', bones: [], embeddedClips: [] },
    { tracks: [], duration: 2, loop: true, rigTracks: [{ targetName: '__root__', isBone: false, keyframes: [{ id: 'k', time: 0, easing: 'ease', values }] }] });
  expect(disk.has('public/models/mi-robot.glb')).toBe(true);
  expect(disk.get('package.json')).toContain('"three"');
  for (const f of ['modelo-clip.ts', 'montar-modelo.ts', 'modelo-3d.component.ts']) {
    const out = ts.transpileModule(disk.get(`src/app/motionforge/${f}`), { reportDiagnostics: true, compilerOptions: { experimentalDecorators: true } });
    expect(out.diagnostics).toEqual([]);
  }
});
