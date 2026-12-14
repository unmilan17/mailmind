import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/**
 * primary: brass, ONE per screen. Presses down like a key (2px, 120ms).
 * text:    quiet secondary action.
 * danger:  red felt, destructive confirmations only.
 */
export type ButtonVariant = 'primary' | 'text' | 'danger';

const BASE =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-button px-4 text-body font-semibold ' +
  'transition-[transform,box-shadow,opacity] duration-[120ms] ease-out disabled:opacity-50 disabled:pointer-events-none select-none';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent-fill text-on-accent shadow-[0_2px_0_rgba(0,0,0,0.35)] active:translate-y-[2px] active:shadow-[0_0_0_rgba(0,0,0,0)]',
  text: 'text-text hover:bg-surface-raised active:translate-y-px',
  danger: 'bg-danger text-on-danger shadow-[0_2px_0_rgba(0,0,0,0.35)] active:translate-y-[2px] active:shadow-none',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  icon?: LucideIcon;
  /** Stretch to the full width of the container. */
  block?: boolean;
  children: ReactNode;
}

export function Button({ variant = 'text', icon: Icon, block, className = '', type = 'button', children, ...rest }: ButtonProps) {
  return (
    <button type={type} className={`${BASE} ${VARIANTS[variant]} ${block ? 'w-full' : ''} ${className}`} {...rest}>
      {Icon && <Icon size={20} strokeWidth={1.5} aria-hidden />}
      {children}
    </button>
  );
}

/** Icon-only action. Always has an accessible label; 48×48 target. */
export function IconButton({ icon: Icon, label, spin, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; spin?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid size-12 shrink-0 place-items-center rounded-full text-text-muted transition-colors duration-150 hover:bg-surface-raised hover:text-text disabled:opacity-50 ${className}`}
      {...rest}
    >
      <Icon size={20} strokeWidth={1.5} aria-hidden className={spin ? 'animate-spin' : ''} />
    </button>
  );
}
