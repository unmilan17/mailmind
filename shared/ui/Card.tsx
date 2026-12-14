import type { HTMLAttributes, ReactNode } from 'react';

/** Lacquer card: ebony surface, soft shadow, faint sheen on the top third. */
export function Card({ children, className = '', padded = true, ...rest }: HTMLAttributes<HTMLDivElement> & { padded?: boolean; children: ReactNode }) {
  return (
    <div className={`mm-sheen rounded-card bg-surface shadow-card ${padded ? 'p-4' : ''} ${className}`} {...rest}>
      {children}
    </div>
  );
}
