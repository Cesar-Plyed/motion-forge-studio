/** Relaciona la ruta que se guarda en el código (/models/x.glb) con el archivo importado. */
const urls = new Map<string, string>();
export const MODEL_EXT = /\.(glb|gltf|fbx|obj)$/i;
export const modelPath = (name: string) => `/models/${name.replace(/[^\w.-]/g, '-')}`;

const store = (mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest) =>
  new Promise<any>((resolve) => {
    try {
      const open = indexedDB.open('mf-models', 1);
      open.onupgradeneeded = () => { open.result.createObjectStore('files'); };
      open.onsuccess = () => {
        const req = run(open.result.transaction('files', mode).objectStore('files'));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(undefined);
      };
      open.onerror = () => resolve(undefined);
    } catch { resolve(undefined); }
  });

export function registerModel(name: string, url: string): string {
  const path = modelPath(name);
  urls.set(path, url);
  // Copia en el navegador para que el modelo siga ahí al recargar.
  fetch(url).then((r) => r.blob()).then((blob) => store('readwrite', (s) => s.put(blob, path))).catch(() => {});
  return path;
}

export const peekModel = (path: string) => urls.get(path) ?? path;

export async function loadModel(path: string): Promise<string> {
  if (!urls.has(path)) {
    const blob = await store('readonly', (s) => s.get(path));
    if (blob) urls.set(path, URL.createObjectURL(blob));
  }
  return peekModel(path);
}
