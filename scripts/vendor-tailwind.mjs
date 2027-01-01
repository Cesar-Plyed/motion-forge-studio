// Descarga una vez Tailwind para que el lienzo funcione sin conexión.
import { mkdir, writeFile } from 'node:fs/promises';
const res = await fetch('https://cdn.tailwindcss.com/3.4.17');
if (!res.ok) throw new Error(`Descarga fallida: ${res.status}`);
await mkdir('public/vendor', { recursive: true });
await writeFile('public/vendor/tailwind.js', await res.text());
console.log('Listo: public/vendor/tailwind.js');
