-- Tabla relacional para almacenar las necesidades 2027-2031 y el plan de apertura de plazas por departamento y especialidad
-- (Opcional: la API también persiste automáticamente en public.esfm_configuraciones bajo id = 'plan_plazas_2027_2031')

CREATE TABLE IF NOT EXISTS public.esfm_plan_plazas (
  departamento TEXT NOT NULL,
  especialidad_id INTEGER NOT NULL,
  especialidad_nombre TEXT NOT NULL,
  necesidad_neta_2031 INTEGER NOT NULL DEFAULT 0,
  plazas_2027 INTEGER NOT NULL DEFAULT 0,
  plazas_2028 INTEGER NOT NULL DEFAULT 0,
  plazas_2029 INTEGER NOT NULL DEFAULT 0,
  plazas_2030 INTEGER NOT NULL DEFAULT 0,
  plazas_2031 INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (departamento, especialidad_id)
);

ALTER TABLE public.esfm_plan_plazas ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir lectura publica plan_plazas" ON public.esfm_plan_plazas;
CREATE POLICY "Permitir lectura publica plan_plazas"
  ON public.esfm_plan_plazas FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "Permitir escritura publica plan_plazas" ON public.esfm_plan_plazas;
CREATE POLICY "Permitir escritura publica plan_plazas"
  ON public.esfm_plan_plazas FOR INSERT
  WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir actualizacion publica plan_plazas" ON public.esfm_plan_plazas;
CREATE POLICY "Permitir actualizacion publica plan_plazas"
  ON public.esfm_plan_plazas FOR UPDATE
  USING (true)
  WITH CHECK (true);

NOTIFY pgrst, 'reload schema';
