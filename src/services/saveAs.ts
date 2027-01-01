import { isDesktopRuntime, writeLocalFile } from './localFs';

/** Crea un archivo real: diálogo del sistema, selector de Chrome/Edge o descarga. Null si se cancela. */
export async function saveAs(code: string, name: string): Promise<{ path?: string; kind: 'desktop' | 'picker' | 'download' } | null> {
  if (isDesktopRuntime()) {
    const { save } = await import('@tauri-apps/plugin-dialog');
    const path = await save({ defaultPath: name });
    if (!path) return null;
    await writeLocalFile(path, code);
    return { path, kind: 'desktop' };
  }
  const picker = (window as any).showSaveFilePicker;
  if (picker) {
    try {
      const writable = await (await picker({ suggestedName: name })).createWritable();
      await writable.write(code);
      await writable.close();
      return { kind: 'picker' };
    } catch (e) {
      if ((e as Error).name === 'AbortError') return null;
      throw e;
    }
  }
  const url = URL.createObjectURL(new Blob([code], { type: 'text/plain;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  URL.revokeObjectURL(url);
  return { kind: 'download' };
}
