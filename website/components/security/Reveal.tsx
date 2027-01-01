// CSS-only on purpose: framer-motion cost about 50 KB gzipped on the critical path
import type { CSSProperties, ReactNode } from 'react';

import { cn } from '@/lib/utils';

export function Reveal({
  index = 0,
  className,
  children,
}: {
  index?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('reveal', className)} style={{ '--reveal-index': index } as CSSProperties}>
      {children}
    </div>
  );
}
