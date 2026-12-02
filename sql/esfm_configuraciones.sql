-- Tabla de configuración global persistente para Balance Predictivo y Convocatorias ESFM
-- Ejecutar este script en el SQL Editor de Supabase

CREATE TABLE IF NOT EXISTS public.esfm_configuraciones (
  id TEXT PRIMARY KEY,
  balance_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  convocatorias_state JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.esfm_configuraciones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir lectura publica configuracion" ON public.esfm_configuraciones;
CREATE POLICY "Permitir lectura publica configuracion"
  ON public.esfm_configuraciones FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Permitir escritura publica configuracion" ON public.esfm_configuraciones;
CREATE POLICY "Permitir escritura publica configuracion"
  ON public.esfm_configuraciones FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir actualizacion publica configuracion" ON public.esfm_configuraciones;
CREATE POLICY "Permitir actualizacion publica configuracion"
  ON public.esfm_configuraciones FOR UPDATE
  USING (true)
  WITH CHECK (true);

-- Registro inicial por defecto
INSERT INTO public.esfm_configuraciones (id, balance_config, convocatorias_state)
VALUES ('default', '{}'::jsonb, '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- Recargar caché de esquema de PostgREST
NOTIFY pgrst, 'reload schema';
