export const ACTIONS = {
  save: { label: 'Guardar', combo: 'Mod+S' },
  delete: { label: 'Borrar elemento', combo: 'Delete' },
  toggleLayout: { label: 'Ocultar o mostrar layout', combo: 'Alt+L' },
  addKeyframe: { label: 'Agregar keyframe', combo: 'Alt+K' },
};
export type ActionId = keyof typeof ACTIONS;
const KEY = 'mf-shortcuts';

const custom = (): Partial<Record<ActionId, string>> => {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; }
};
export const comboFor = (id: ActionId) => custom()[id] ?? ACTIONS[id].combo;
export const setCombo = (id: ActionId, combo: string) => {
  try { localStorage.setItem(KEY, JSON.stringify({ ...custom(), [id]: combo })); } catch { /* sin almacenamiento */ }
};
export const resetCombos = () => {
  try { localStorage.removeItem(KEY); } catch { /* sin almacenamiento */ }
};
export const comboFrom = (e: KeyboardEvent) => {
  const key = e.code.startsWith('Key') ? e.code.slice(3) : e.key === 'Backspace' ? 'Delete' : e.key === ' ' ? 'Space' : e.key;
  return [(e.ctrlKey || e.metaKey) && 'Mod', e.altKey && 'Alt', e.shiftKey && 'Shift', key].filter(Boolean).join('+');
};
export const matches = (e: KeyboardEvent, id: ActionId) => comboFrom(e) === comboFor(id);
export const isTyping = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement;
  return !!el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
};
