import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

export interface IconSelectOption {
  value: string;
  label: string;
  /** Optional secondary text shown on the right of the row (e.g. balance). */
  hint?: string;
  /** Optional leading visual (coin icon, chain badge, ...). */
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface IconSelectProps {
  value: string;
  options: IconSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  menuClassName?: string;
  ariaLabel?: string;
  /** Which edge the menu is anchored to. Defaults to the left edge. */
  align?: 'left' | 'right';
}

/**
 * A compact dropdown that can render a leading icon per option.
 *
 * Native <select> elements cannot show coin artwork, so the coin/network
 * pickers use this accessible custom listbox instead.
 */
export const IconSelect: React.FC<IconSelectProps> = ({
  value,
  options,
  onChange,
  placeholder = 'Select…',
  className = '',
  menuClassName = '',
  ariaLabel,
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value) || options[0];

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('touchstart', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('touchstart', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div className="relative max-w-full shrink-0" ref={rootRef}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        title={selected?.label}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex items-center justify-between gap-2 text-left focus:outline-none ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selected?.icon && <span className="shrink-0">{selected.icon}</span>}
          <span className="min-w-0 truncate">{selected?.label || placeholder}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute z-50 mt-2 max-h-64 w-full min-w-[220px] overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-1.5 shadow-2xl ${
            align === 'right' ? 'right-0' : 'left-0'
          } ${menuClassName}`}
        >
          {options.map((option) => {
            const active = option.value === value;
            return (
              <button
                type="button"
                key={option.value}
                role="option"
                aria-selected={active}
                disabled={option.disabled}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition ${
                  option.disabled
                    ? 'cursor-not-allowed opacity-40'
                    : active
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'text-slate-200 hover:bg-slate-800'
                }`}
              >
                {option.icon && <span className="shrink-0">{option.icon}</span>}
                <span className="min-w-0 flex-1 truncate font-semibold">{option.label}</span>
                {option.hint && (
                  <span className="shrink-0 font-mono text-[11px] text-slate-400">{option.hint}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
