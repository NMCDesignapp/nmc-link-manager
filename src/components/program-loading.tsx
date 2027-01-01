'use client';

import { LoadingSurface } from '@/components/loading-surface';

export type ProgramLoadingTone = 'emerald' | 'amber' | 'blue' | 'teal';

export function ProgramLoading({ message, overlay = false }: { message: string; tone?: ProgramLoadingTone; overlay?: boolean }) {
  return (
    <div className={`nmc-program-loading${overlay ? ' nmc-program-loading--overlay' : ''}`}>
      <LoadingSurface message={message} compact />
    </div>
  );
}
