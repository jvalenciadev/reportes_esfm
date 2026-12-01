export type NivelEspecialidad = 'INICIAL' | 'PRIMARIA' | 'SECUNDARIA' | 'TECNICA' | 'ESPECIAL';

export const NIVEL_ORDER: NivelEspecialidad[] = ['INICIAL', 'PRIMARIA', 'SECUNDARIA', 'TECNICA', 'ESPECIAL'];

export const NIVEL_WEIGHT: Record<NivelEspecialidad, number> = {
  INICIAL: 1,
  PRIMARIA: 2,
  SECUNDARIA: 3,
  TECNICA: 4,
  ESPECIAL: 5,
};

export const NIVEL_META: Record<
  NivelEspecialidad,
  {
    label: string;
    shortLabel: string;
    pillActive: string;
    badge: string;
    cardHeader: string;
    chipActive: string;
    dot: string;
  }
> = {
  INICIAL: {
    label: 'Educación Inicial',
    shortLabel: 'Inicial',
    pillActive: 'bg-emerald-600 text-white border-emerald-600',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
    cardHeader: 'bg-emerald-50/90 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800',
    chipActive: 'bg-emerald-600 text-white border-emerald-600',
    dot: 'bg-emerald-500',
  },
  PRIMARIA: {
    label: 'Educación Primaria',
    shortLabel: 'Primaria',
    pillActive: 'bg-blue-600 text-white border-blue-600',
    badge: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
    cardHeader: 'bg-blue-50/90 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 border-blue-200 dark:border-blue-800',
    chipActive: 'bg-blue-600 text-white border-blue-600',
    dot: 'bg-blue-500',
  },
  SECUNDARIA: {
    label: 'Educación Secundaria',
    shortLabel: 'Secundaria',
    pillActive: 'bg-[#0f2942] text-white border-[#0f2942]',
    badge: 'bg-slate-100 text-[#0f2942] border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    cardHeader: 'bg-[#0f2942]/5 dark:bg-slate-800/80 text-[#0f2942] dark:text-white border-slate-200 dark:border-slate-700',
    chipActive: 'bg-[#0f2942] text-white border-[#0f2942]',
    dot: 'bg-[#0f2942] dark:bg-sky-400',
  },
  TECNICA: {
    label: 'Técnica Tecnológica (BTH)',
    shortLabel: 'Técnica',
    pillActive: 'bg-[#c9a751] text-[#0f172a] border-[#c9a751] font-black',
    badge: 'bg-[#faf5e8] text-[#937527] border-[#e5d4a4] dark:bg-amber-950/50 dark:text-[#c9a751] dark:border-[#c9a751]/40',
    cardHeader: 'bg-[#faf5e8] dark:bg-amber-950/30 text-[#937527] dark:text-[#c9a751] border-[#e5d4a4] dark:border-[#c9a751]/40',
    chipActive: 'bg-[#c9a751] text-[#0f172a] border-[#c9a751] font-black',
    dot: 'bg-[#c9a751]',
  },
  ESPECIAL: {
    label: 'Educación Especial',
    shortLabel: 'Especial',
    pillActive: 'bg-purple-600 text-white border-purple-600',
    badge: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-800',
    cardHeader: 'bg-purple-50/90 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200 border-purple-200 dark:border-purple-800',
    chipActive: 'bg-purple-600 text-white border-purple-600',
    dot: 'bg-purple-500',
  },
};

const TECNICA_SET = new Set([
  'AGROPECUARIA',
  'CARPINTERÍA INDUSTRIAL EN MADERA Y METAL',
  'ELECTRICIDAD Y ELECTRÓNICA',
  'ELECTROMECÁNICA',
  'INDUSTRIA TEXTIL Y CONFECCIÓN',
  'MECÁNICA AUTOMOTRIZ',
  'MECÁNICA INDUSTRIAL',
  'TRANSFORMACIÓN DE ALIMENTOS Y GASTRONOMÍA',
]);

export function getNivelEspecialidad(especialidad: string): NivelEspecialidad {
  const s = especialidad.trim().toUpperCase();
  if (s.includes('INICIAL')) return 'INICIAL';
  if (s.includes('PRIMARIA')) return 'PRIMARIA';
  if (s.includes('ESPECIAL') || s.includes('DISCAPACIDAD')) return 'ESPECIAL';
  if (TECNICA_SET.has(s)) return 'TECNICA';
  return 'SECUNDARIA';
}
