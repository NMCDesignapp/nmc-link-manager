'use client';

import { LoaderCircle } from 'lucide-react';

export type ProgramLoadingTone = 'emerald' | 'amber' | 'blue' | 'teal';

const tones: Record<ProgramLoadingTone, string> = {
  emerald: 'border-emerald-400/35 bg-emerald-950/90 text-emerald-100',
  amber: 'border-amber-400/35 bg-amber-950/90 text-amber-100',
  blue: 'border-blue-400/35 bg-blue-950/90 text-blue-100',
  teal: 'border-teal-400/35 bg-teal-950/90 text-teal-100',
};

export function ProgramLoading({ message, tone = 'emerald', overlay = false }: { message: string; tone?: ProgramLoadingTone; overlay?: boolean }) {
  return (
    <div className={`${overlay ? 'absolute inset-0 z-[9999] bg-slate-950/30 p-3 backdrop-blur-[3px]' : `min-h-[50vh] rounded-xl border ${tones[tone]} p-6`} grid place-items-center text-center`} role="status" aria-live="polite">
      {overlay ? (
        <div className={`inline-flex max-w-[calc(100vw-32px)] items-center gap-2 rounded-xl border px-3 py-2.5 shadow-xl ${tones[tone]}`}>
          <LoaderCircle className="h-5 w-5 shrink-0 animate-spin" />
          <span className="text-xs font-bold sm:text-sm">{message}</span>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3"><LoaderCircle className="h-9 w-9 animate-spin" /><span className="text-sm font-bold">{message}</span></div>
      )}
    </div>
  );
}
