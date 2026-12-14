import { useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { IconButton } from './Button';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Actions pinned at the bottom (at most one primary). */
  footer?: ReactNode;
}

/**
 * Detail sheet (progressive disclosure). A native <dialog>: focus is trapped,
 * Esc closes it, the page behind is inert. Slides up 250ms, down 200ms.
 */
export function Sheet({ open, onClose, title, children, footer }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setClosing(false);
      d.showModal();
    } else if (!open && d.open) {
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduce) return d.close();
      setClosing(true);
      const t = setTimeout(() => {
        d.close();
        setClosing(false);
      }, 200);
      return () => clearTimeout(t);
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // tap on the backdrop
      }}
      className={`mm-sheet m-0 mt-auto mx-auto max-h-[85dvh] w-full max-w-xl overflow-hidden rounded-t-card bg-surface-raised p-0 text-text shadow-card ${closing ? 'mm-closing' : ''}`}
    >
      <div className="flex max-h-[85dvh] flex-col">
        <header className="flex items-start justify-between gap-2 px-5 pt-4">
          <h2 className="pt-2 text-heading font-semibold text-text">{title}</h2>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </header>
        <div className="overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <footer className="flex flex-wrap gap-2 border-t border-divider px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</footer>}
      </div>
    </dialog>
  );
}
