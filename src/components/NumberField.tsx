import React, { useState } from 'react';

interface Props {
  value: number | null;
  onChange: (n: number | null) => void;
  step?: number;
  min?: number;
  max?: number;
  label: string;
  className?: string;
  /** Permite dejarlo vacío (por ejemplo, ancho automático). */
  allowEmpty?: boolean;
  placeholder?: string;
}

/** Número editable con el teclado: escribir, ↑/↓ (Shift = ×10), Enter y Esc. */
export const NumberField: React.FC<Props> = ({ value, onChange, step = 1, min = -Infinity, max = Infinity, label, className = '', allowEmpty, placeholder }) => {
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number) => Math.min(max, Math.max(min, n));

  const type = (text: string) => {
    setDraft(text);
    if (!text.trim()) return allowEmpty ? onChange(null) : undefined;
    const n = Number(text.replace(',', '.'));
    if (Number.isFinite(n)) onChange(clamp(n));
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      placeholder={placeholder}
      value={draft ?? (value === null ? '' : String(value))}
      onFocus={(e) => e.target.select()}
      onChange={(e) => type(e.target.value)}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const delta = step * (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
          const next = clamp(Number(((value ?? 0) + delta).toFixed(3)));
          setDraft(null);
          onChange(next);
        } else if (e.key === 'Enter' || e.key === 'Escape') {
          e.currentTarget.blur();
        }
      }}
      className={`bg-studio-bg border border-studio-border rounded px-1.5 py-1 font-mono text-[11px] text-white focus:outline-none focus:border-indigo-500 ${className}`}
    />
  );
};
