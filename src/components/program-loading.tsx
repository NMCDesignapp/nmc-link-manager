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
    <div className={`${overlay ? 'absolute inset-0 z-30 bg-slate-950/35' : 'min-h-[50vh] rounded-xl border'} ${tones[tone]} grid place-items-center p-6 text-center`} role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3"><LoaderCircle className="h-9 w-9 animate-spin" /><span className="text-sm font-bold">{message}</span></div>
    </div>
  );
}
