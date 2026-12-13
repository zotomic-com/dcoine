import React, { useEffect, useRef } from 'react';

interface PinInputProps {
  /** Current digits (max `length`). */
  value: string;
  onChange: (value: string) => void;
  length?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  invalid?: boolean;
  /** Show the digits in plain text instead of masking them. */
  reveal?: boolean;
}

/**
 * Six-box numeric code input used for the wallet PIN.
 *
 * Keeps a single string value so every caller verifies/hashes exactly what is
 * displayed. Only digits are accepted; paste is distributed across the boxes.
 */
export const PinInput: React.FC<PinInputProps> = ({
  value,
  onChange,
  length = 6,
  autoFocus = false,
  disabled = false,
  ariaLabel = 'Wallet PIN',
  invalid = false,
  reveal = false,
}) => {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] || '');

  useEffect(() => {
    if (!autoFocus) return;
    const focusIndex = Math.min(value.length, length - 1);
    const timer = setTimeout(() => refs.current[focusIndex]?.focus(), 30);
    return () => clearTimeout(timer);
    // Only run when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoFocus]);

  const commit = (next: string[]) => {
    onChange(next.join('').replace(/\D/g, '').slice(0, length));
  };

  const handleChange = (index: number, raw: string) => {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      commit(next);
      return;
    }
    if (clean.length > 1) {
      const next = [...digits];
      for (let i = 0; i < clean.length && index + i < length; i += 1) {
        next[index + i] = clean[i];
      }
      commit(next);
      refs.current[Math.min(index + clean.length, length - 1)]?.focus();
      return;
    }
    const next = [...digits];
    next[index] = clean;
    commit(next);
    if (index < length - 1) refs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !digits[index] && index > 0) {
      event.preventDefault();
      const next = [...digits];
      next[index - 1] = '';
      commit(next);
      refs.current[index - 1]?.focus();
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      refs.current[index - 1]?.focus();
    }
    if (event.key === 'ArrowRight' && index < length - 1) {
      event.preventDefault();
      refs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;
    event.preventDefault();
    onChange(pasted);
    refs.current[Math.min(pasted.length, length - 1)]?.focus();
  };

  return (
    <div className="flex items-center justify-center gap-1.5 sm:gap-2" role="group" aria-label={ariaLabel}>
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(element) => {
            refs.current[index] = element;
          }}
          type={reveal ? 'text' : 'password'}
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={1}
          value={digit}
          disabled={disabled}
          aria-label={`${ariaLabel} digit ${index + 1}`}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          onFocus={(event) => event.target.select()}
          className={`h-11 w-8 rounded-lg border bg-slate-950 text-center text-base font-bold text-white outline-none transition focus:border-amber-500 disabled:opacity-50 sm:h-12 sm:w-11 sm:rounded-xl sm:text-lg ${
            invalid ? 'border-rose-500/60' : 'border-slate-800'
          }`}
        />
      ))}
    </div>
  );
};
