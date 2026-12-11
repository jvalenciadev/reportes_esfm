import {
  AnioCorteEsfm,
  BalanceSimConfig,
  calcularBalanceDeptoEspecialidad,
  EspecialidadBalanceMin,
  MetricasEspMin,
} from '@/lib/balanceConfig';
import { getNivelEspecialidad, sortEspecialidadesPorNivel } from '@/lib/constants/especialidadNiveles';
import { getVariacionDemograficaPct, NivelDemografico } from '@/lib/demografiaProyeccion';
import { computeDistribucionExactaEgresados } from '@/lib/egresadosAllocation';

export const BALANCE_SERIES_ANIOS: readonly AnioCorteEsfm[] = [2027, 2028, 2029, 2030, 2031];

const BTH_SPECIALTY_IDS = new Set([7, 13, 14, 15, 16, 18, 21, 22]);

export interface EspecialidadBalanceCompleta extends EspecialidadBalanceMin {
  nivel_codigo?: string;
  nivel_nombre?: string;
  orden_jerarquia?: number;
}

export interface NecesidadAnualRow {
  anio: AnioCorteEsfm;
  necesidadBrutaArima: number;
  egresados: number;
  necesidadNeta: number;
  excedenteDeptosCubiertos?: number;
}

export interface EspecialidadNecesidadSeries {
  especialidadId: number;
  nombre: string;
  nivelCodigo: string;
  nivelNombre: string;
  ordenJerarquia: number;
  porAnio: Record<AnioCorteEsfm, NecesidadAnualRow>;
}

export interface DepartamentoNecesidadSeries {
  departamento: string;
  etiqueta: string;
  especialidades: EspecialidadNecesidadSeries[];
}

export interface BalanceNecesidadExcelPayload {
  config: BalanceSimConfig;
  anios: readonly AnioCorteEsfm[];
  nacional: DepartamentoNecesidadSeries;
  departamentos: DepartamentoNecesidadSeries[];
}

const DEPT_LABEL: Record<string, string> = {
  BENI: 'BENI',
  CHUQUISACA: 'CHUQUISACA',
  COCHABAMBA: 'COCHABAMBA',
  'LA PAZ': 'LA PAZ',
  ORURO: 'ORURO',
  PANDO: 'PANDO',
  POTOSI: 'POTOSÍ',
  'SANTA CRUZ': 'SANTA CRUZ',
  TARIJA: 'TARIJA',
};

function calcNacionalEspAnio(
  esp: EspecialidadBalanceCompleta,
  config: BalanceSimConfig,
  anio: AnioCorteEsfm,
  nacionalPorEsp: Record<number, number>
): NecesidadAnualRow {
  const m: MetricasEspMin = esp.nacional;
  const esBth = BTH_SPECIALTY_IDS.has(esp.especialidad_id);
  const nivelEsp = getNivelEspecialidad(esp.especialidad_id, esp.nombre).nivelCodigo as NivelDemografico;

  const itemsBthAbsorbidos = esBth ? Math.round((m.items_bth_bolsa || 0) * (config.pctAbsorcionBth / 100)) : 0;
  const deficitAjustado = m.deficit_materia + itemsBthAbsorbidos;
  const jubEfectiva = Math.round((m.jubilacion || 0) * (config.tasaJubilacion / 100));
  const prejubEfectiva = Math.round((m.prejubilacion || 0) * (config.tasaPrejubilacion / 100));
  const universoNoPert = config.reemplazarMedia ? m.media_a + m.baja_n + m.sin_pert : m.baja_n + m.sin_pert;
  const noPertAjustados = Math.round(universoNoPert * (config.tasaReemplazoNoPert / 100));

  const egresados = nacionalPorEsp[esp.especialidad_id] ?? 0;
  const tasaArima = config.aplicarArima
    ? getVariacionDemograficaPct('TODOS', anio, 'hibrido', nivelEsp)
    : 0;
  const subtotal = deficitAjustado + jubEfectiva + prejubEfectiva + noPertAjustados;
  const necesidadBrutaArima = Math.round(subtotal * (1 + tasaArima / 100));

  return {
    anio,
    necesidadBrutaArima,
    egresados,
    necesidadNeta: necesidadBrutaArima - egresados,
  };
}

/**
 * Construye las series anuales 2027-2031 (Necesidad Bruta ARIMA, Egresados acumulados y Necesidad Neta)
 * por departamento y especialidad usando exactamente las mismas reglas del Balance Predictivo.
 */
export function buildBalanceNecesidadExcelPayload(
  especialidadesRaw: EspecialidadBalanceCompleta[],
  departamentosList: string[],
  config: BalanceSimConfig
): BalanceNecesidadExcelPayload {
  const especialidadesOrdenadas = sortEspecialidadesPorNivel(especialidadesRaw);

  const porAnioDepto: Record<AnioCorteEsfm, ReturnType<typeof calcularBalanceDeptoEspecialidad>> = {
    2027: {},
    2028: {},
    2029: {},
    2030: {},
    2031: {},
  };

  const distribucionesPorAnio: Record<AnioCorteEsfm, ReturnType<typeof computeDistribucionExactaEgresados>> = {
    2027: computeDistribucionExactaEgresados(config.factorTit, especialidadesOrdenadas, 2027),
    2028: computeDistribucionExactaEgresados(config.factorTit, especialidadesOrdenadas, 2028),
    2029: computeDistribucionExactaEgresados(config.factorTit, especialidadesOrdenadas, 2029),
    2030: computeDistribucionExactaEgresados(config.factorTit, especialidadesOrdenadas, 2030),
    2031: computeDistribucionExactaEgresados(config.factorTit, especialidadesOrdenadas, 2031),
  };

  for (const anio of BALANCE_SERIES_ANIOS) {
    porAnioDepto[anio] = calcularBalanceDeptoEspecialidad(
      especialidadesOrdenadas,
      departamentosList,
      { ...config, anioCorte: anio },
      distribucionesPorAnio[anio]
    );
  }

  const nacionalEsps: EspecialidadNecesidadSeries[] = especialidadesOrdenadas.map((esp) => {
    const nivel = getNivelEspecialidad(esp.especialidad_id, esp.nombre);
    const porAnio = {} as Record<AnioCorteEsfm, NecesidadAnualRow>;
    for (const anio of BALANCE_SERIES_ANIOS) {
      let sumaDemandaDeptos = 0;
      let sumaEgresadosDeptos = 0;
      let sumaDeficitDeptos = 0;
      let sumaExcedentesDeptos = 0;
      for (const depto of departamentosList) {
        const item = porAnioDepto[anio][`${depto}__${esp.nombre}`];
        if (!item) continue;
        sumaDemandaDeptos += item.demandaTotal;
        sumaEgresadosDeptos += item.egresados;
        if (item.brechaNeta > 0) {
          sumaDeficitDeptos += item.brechaNeta;
        } else if (item.brechaNeta < 0) {
          sumaExcedentesDeptos += Math.abs(item.brechaNeta);
        }
      }
      porAnio[anio] = {
        anio,
        necesidadBrutaArima: sumaDemandaDeptos,
        egresados: sumaEgresadosDeptos,
        necesidadNeta: sumaDeficitDeptos,
        excedenteDeptosCubiertos: sumaExcedentesDeptos,
      };
    }
    return {
      especialidadId: esp.especialidad_id,
      nombre: esp.nombre,
      nivelCodigo: nivel.nivelCodigo,
      nivelNombre: nivel.nivelNombre,
      ordenJerarquia: nivel.ordenJerarquia,
      porAnio,
    };
  });

  const departamentos: DepartamentoNecesidadSeries[] = departamentosList.map((depto) => {
    const esps: EspecialidadNecesidadSeries[] = especialidadesOrdenadas.map((esp) => {
      const nivel = getNivelEspecialidad(esp.especialidad_id, esp.nombre);
      const porAnio = {} as Record<AnioCorteEsfm, NecesidadAnualRow>;
      for (const anio of BALANCE_SERIES_ANIOS) {
        const item = porAnioDepto[anio][`${depto}__${esp.nombre}`];
        porAnio[anio] = {
          anio,
          necesidadBrutaArima: item?.demandaTotal ?? 0,
          egresados: item?.egresados ?? 0,
          necesidadNeta: item?.brechaNeta ?? 0,
        };
      }
      return {
        especialidadId: esp.especialidad_id,
        nombre: esp.nombre,
        nivelCodigo: nivel.nivelCodigo,
        nivelNombre: nivel.nivelNombre,
        ordenJerarquia: nivel.ordenJerarquia,
        porAnio,
      };
    });

    return {
      departamento: depto,
      etiqueta: DEPT_LABEL[depto] ?? depto,
      especialidades: esps,
    };
  });

  return {
    config,
    anios: BALANCE_SERIES_ANIOS,
    nacional: {
      departamento: 'NACIONAL',
      etiqueta: 'NACIONAL (BOLIVIA)',
      especialidades: nacionalEsps,
    },
    departamentos,
  };
}
