import { useRef, type KeyboardEvent } from 'react';

export interface KeyOption<T extends string> {
  id: T;
  label: string;
  /** The black key (Custom). At most one. */
  black?: boolean;
}

/**
 * Signature element 1 (Summarize screen only): the time-window picker as a short
 * run of piano keys; the black key (Custom) sits between the last two ivory keys,
 * as on a real keyboard. The chosen key is "pressed": 2px down, less shadow, brass edge.
 * A radio group: arrow keys move, Space/Enter choose.
 */
export function KeyboardSelector<T extends string>({ options, value, onChange, label }: { options: KeyOption<T>[]; value: T; onChange: (v: T) => void; label: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const ivory = options.filter((o) => !o.black);
  const black = options.find((o) => o.black);
  const order = [...ivory, ...(black ? [black] : [])];

  function onKey(e: KeyboardEvent, i: number) {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const n = (i + step + order.length) % order.length;
    onChange(order[n].id);
    refs.current[n]?.focus();
  }

  const keyBase = 'transition-[transform,box-shadow] duration-[120ms] ease-out';
  return (
    // Keys start 4px under the top edge (as under a piano lid), so a pressed key never shows a gap.
    <div role="radiogroup" aria-label={label} className="relative flex overflow-hidden pb-2">
      {ivory.map((o, i) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.id)}
            onKeyDown={(e) => onKey(e, i)}
            className={`${keyBase} relative -mt-1 flex h-[104px] min-w-0 flex-1 items-end justify-center rounded-b-[6px] border border-divider bg-key-ivory pb-3 text-body font-semibold text-key-ivory-text first:rounded-bl-button ${
              on
                ? 'translate-y-[2px] border-b-[3px] border-b-accent shadow-[0_1px_0_rgba(0,0,0,0.25)]'
                : 'shadow-[0_4px_0_rgba(0,0,0,0.28)] hover:shadow-[0_3px_0_rgba(0,0,0,0.28)]'
            }`}
          >
            {o.label}
          </button>
        );
      })}
      {black &&
        (() => {
          const i = ivory.length;
          const on = black.id === value;
          return (
            <button
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onClick={() => onChange(black.id)}
              onKeyDown={(e) => onKey(e, i)}
              style={{ left: `calc(${((ivory.length - 1) / ivory.length) * 100}% - 34px)` }}
              className={`${keyBase} absolute -top-1 z-10 flex h-[44px] w-[68px] items-end justify-center rounded-b-[6px] bg-key-black pb-2 text-body font-semibold text-key-black-text ${
                on ? 'translate-y-[2px] border-b-[3px] border-b-accent shadow-[0_1px_0_rgba(0,0,0,0.4)]' : 'shadow-[0_4px_0_rgba(0,0,0,0.45)]'
              }`}
            >
              {black.label}
            </button>
          );
        })()}
    </div>
  );
}
