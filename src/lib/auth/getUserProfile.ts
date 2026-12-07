import { SupabaseClient, User } from '@supabase/supabase-js';
import {
  normalizeUserRole,
  sanitizeAllowedTabs,
  UserProfile,
} from '@/lib/auth/roles';

interface PerfilRow {
  id: string;
  email: string | null;
  nombre_completo: string | null;
  rol: string | null;
  modulos_permitidos: unknown;
  activo: boolean | null;
}

/**
 * Carga el perfil y rol del usuario autenticado desde `public.perfiles_usuarios`.
 * Si la tabla aún no existe o el usuario no tiene fila, aplica el rol mínimo (`veedor`).
 */
export async function loadUserProfile(
  supabase: SupabaseClient,
  user: User
): Promise<UserProfile> {
  const email = user.email ?? '';
  const metaName =
    typeof user.user_metadata?.nombre_completo === 'string'
      ? user.user_metadata.nombre_completo
      : '';

  try {
    const { data, error } = await supabase
      .from('perfiles_usuarios')
      .select('id, email, nombre_completo, rol, modulos_permitidos, activo')
      .eq('id', user.id)
      .maybeSingle<PerfilRow>();

    if (error || !data) {
      const rol = normalizeUserRole(null);
      return {
        id: user.id,
        email,
        nombreCompleto: metaName,
        rol,
        modulosPermitidos: sanitizeAllowedTabs(null, rol),
        activo: true,
      };
    }

    const rol = normalizeUserRole(data.rol);
    return {
      id: data.id,
      email: data.email || email,
      nombreCompleto: data.nombre_completo || metaName,
      rol,
      modulosPermitidos: sanitizeAllowedTabs(data.modulos_permitidos, rol),
      activo: data.activo !== false,
    };
  } catch {
    const rol = normalizeUserRole(null);
    return {
      id: user.id,
      email,
      nombreCompleto: metaName,
      rol,
      modulosPermitidos: sanitizeAllowedTabs(null, rol),
      activo: true,
    };
  }
}
