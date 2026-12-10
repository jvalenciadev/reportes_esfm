import { SourceTab } from '@/types/stats';

export type UserRole = 'administrador' | 'veedor' | 'publico';

export const PUBLIC_TABS: readonly SourceTab[] = [
  'dashboard',
  'inscritos',
  'mapa',
] as const;

export const DASHBOARD_TABS_7: readonly SourceTab[] = [
  'dashboard',
  'balance',
  'resumen_depto',
  'inscritos',
  'convocatorias',
  'uie',
  'mapa',
] as const;

export const ALL_VALID_TABS: readonly SourceTab[] = [
  ...DASHBOARD_TABS_7,
  'pertinencia',
] as const;

export interface UserProfile {
  id: string;
  email: string;
  nombreCompleto: string;
  rol: UserRole;
  modulosPermitidos: SourceTab[];
  activo: boolean;
}

const VALID_TAB_SET = new Set<string>(ALL_VALID_TABS);

export function normalizeUserRole(value: unknown): UserRole {
  return value === 'administrador' ? 'administrador' : 'veedor';
}

export function sanitizeAllowedTabs(
  tabs: unknown,
  rol: UserRole
): SourceTab[] {
  if (rol === 'publico') {
    return [...PUBLIC_TABS];
  }
  if (rol === 'administrador') {
    return [...ALL_VALID_TABS];
  }
  if (!Array.isArray(tabs)) {
    return [...DASHBOARD_TABS_7];
  }
  const filtered = tabs.filter(
    (t): t is SourceTab =>
      typeof t === 'string' && VALID_TAB_SET.has(t) && t !== 'pertinencia'
  );
  return filtered.length > 0 ? Array.from(new Set(filtered)) : [...DASHBOARD_TABS_7];
}

export function canAccessTab(profile: UserProfile, tab: SourceTab): boolean {
  if (profile.rol === 'administrador') return true;
  return profile.modulosPermitidos.includes(tab);
}

export const PUBLIC_USER_PROFILE: UserProfile = {
  id: 'public',
  email: '',
  nombreCompleto: 'Acceso Público',
  rol: 'publico',
  modulosPermitidos: [...PUBLIC_TABS],
  activo: true,
};
