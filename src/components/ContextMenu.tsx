import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight, AlertTriangle, X } from 'lucide-react';

export interface ContextMenuItem {
  id: string;
  label: string;
  description?: string;
  shortcut?: string;
  icon?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
  onClick?: () => void;
  children?: ContextMenuItem[];
}

interface ContextMenuProps {
  x: number;
  y: number;
  title?: string;
  items: ContextMenuItem[];
  onClose: () => void;
}

export const ContextMenu: React.FC<ContextMenuProps> = ({
  x,
  y,
  title,
  items,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [openSubId, setOpenSubId] = useState<string | null>(null);

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - rect.width - 12);
    const maxTop = Math.max(8, window.innerHeight - rect.height - 12);
    setPos({
      left: Math.min(x, maxLeft),
      top: Math.min(y, maxTop),
    });
  }, [x, y]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      role="menu"
      style={{ left: pos.left, top: pos.top }}
      onContextMenu={(e) => e.preventDefault()}
      className="fixed z-[100] min-w-[248px] max-w-[310px] bg-[#141923]/98 backdrop-blur-md border border-slate-700/90 rounded-xl shadow-2xl shadow-black/70 py-1.5 text-xs text-slate-200 select-none"
    >
      {title && (
        <div className="px-3 py-1.5 border-b border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-400 truncate">
          {title}
        </div>
      )}

      {items.map((item) => {
        const hasSub = Boolean(item.children && item.children.length > 0);
        const isSubOpen = openSubId === item.id;

        return (
          <React.Fragment key={item.id}>
            {item.separatorBefore && <div className="my-1 border-t border-slate-800" />}
            <div
              className="relative px-1"
              onMouseEnter={() => setOpenSubId(hasSub ? item.id : null)}
            >
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  if (item.disabled) return;
                  if (hasSub) {
                    setOpenSubId(isSubOpen ? null : item.id);
                    return;
                  }
                  item.onClick?.();
                  onClose();
                }}
                className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-3 text-left transition ${
                  item.disabled
                    ? 'opacity-40 cursor-not-allowed'
                    : item.danger
                    ? 'text-rose-300 hover:bg-rose-500/20 hover:text-rose-100'
                    : 'text-slate-200 hover:bg-indigo-600/25 hover:text-white'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {item.icon && <span className="mt-0.5 shrink-0">{item.icon}</span>}
                  <div className="min-w-0">
                    <div className="font-medium leading-tight">{item.label}</div>
                    {item.description && (
                      <div className="text-[10px] text-slate-400 leading-snug mt-0.5">
                        {item.description}
                      </div>
                    )}
                  </div>
                </div>

                {hasSub ? (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : item.shortcut ? (
                  <span className="text-[10px] font-mono text-slate-500 shrink-0">
                    {item.shortcut}
                  </span>
                ) : null}
              </button>

              {hasSub && isSubOpen && item.children && (
                <div
                  style={{
                    left: pos.left + 490 > window.innerWidth ? undefined : 'calc(100% - 4px)',
                    right: pos.left + 490 > window.innerWidth ? 'calc(100% - 4px)' : undefined,
                  }}
                  className="fixed sm:absolute top-0 z-[110] min-w-[235px] bg-[#141923]/98 backdrop-blur-md border border-slate-700/90 rounded-xl shadow-2xl shadow-black/70 py-1.5"
                >
                  {item.children.map((sub) => (
                    <div key={sub.id} className="px-1">
                      <button
                        type="button"
                        role="menuitem"
                        disabled={sub.disabled}
                        onClick={() => {
                          if (sub.disabled) return;
                          sub.onClick?.();
                          onClose();
                        }}
                        className="w-full px-2.5 py-2 rounded-lg flex items-start gap-2.5 text-left text-slate-200 hover:bg-indigo-600/25 hover:text-white transition"
                      >
                        {sub.icon && <span className="mt-0.5 shrink-0">{sub.icon}</span>}
                        <div className="min-w-0">
                          <div className="font-medium leading-tight">{sub.label}</div>
                          {sub.description && (
                            <div className="text-[10px] text-slate-400 leading-snug mt-0.5">
                              {sub.description}
                            </div>
                          )}
                        </div>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  details?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  details,
  confirmLabel = 'Eliminar',
  cancelLabel = 'Cancelar',
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onConfirm();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onConfirm, onCancel]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md bg-studio-panel border border-slate-700 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="px-5 py-3.5 border-b border-studio-border flex items-center justify-between">
          <div className="flex items-center gap-2 text-rose-300 font-bold text-sm">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            <span>{title}</span>
          </div>
          <button
            onClick={onCancel}
            className="p-1 rounded-lg hover:bg-studio-elevated text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs">
          <p className="text-slate-200 leading-relaxed">{message}</p>
          {details && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-200 font-mono text-[11px]">
              {details}
            </div>
          )}
          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-3.5 py-2 rounded-lg bg-studio-elevated hover:bg-slate-700 text-slate-200 border border-studio-border font-medium transition"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold shadow-lg shadow-rose-600/20 transition"
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
