// Guardar solo se permite en la app de escritorio o ejecutándola en tu equipo.
export const CAN_SAVE =
  typeof window !== 'undefined' &&
  ('__TAURI_INTERNALS__' in window || ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname));
