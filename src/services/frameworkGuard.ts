const NAMES: Record<string, string> = { react: 'React', vue: 'Vue', astro: 'Astro', angular: 'Angular', html: 'HTML' };

/** En un proyecto abierto, usar otro framework requiere el permiso de la persona. */
export const allowFramework = (current: string, next: string) =>
  current === next ||
  window.confirm(
    `Este proyecto es de ${NAMES[current] ?? current}. El código de ${NAMES[next] ?? next} no es compatible y podría romper tus archivos.\n\n¿Autorizas el cambio?`
  );
