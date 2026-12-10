'use client';

import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { DashboardDataset, SourceTab } from '@/types/stats';
import { Sidebar } from './Sidebar';
import { UieDeficitView } from './views/UieDeficitView';
import PertinenciaView from './views/PertinenciaView';
import { BalancePredictivoView } from './views/BalancePredictivoView';
import MapaUeView from './views/MapaUeView';
import InscritosEsfmView from './views/InscritosEsfmView';
import { ResumenDepartamentalView } from './views/ResumenDepartamentalView';
import { ConvocatoriasEsfmView } from './views/ConvocatoriasEsfmView';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Menu, Sun, Moon, LogOut, LogIn } from 'lucide-react';
import { ExecutiveDashboardView } from './views/ExecutiveDashboardView';
import { useTheme } from '@/context/ThemeContext';
import { createClient } from '@/utils/supabase/client';
import { canAccessTab, UserProfile } from '@/lib/auth/roles';
import {
  BalanceSimConfig,
  DEFAULT_BALANCE_CONFIG,
  loadBalanceConfig,
  saveBalanceConfig,
} from '@/lib/balanceConfig';
import {
  DbSyncState,
  fetchRemoteConfig,
  sanitizeBalanceConfig,
  saveRemoteBalanceConfig,
} from '@/lib/configSync';

interface DashboardShellProps {
  initialData: DashboardDataset;
  userProfile: UserProfile;
}

export function DashboardShell({ initialData, userProfile }: DashboardShellProps) {
  const router = useRouter();
  const initialTab: SourceTab = userProfile.modulosPermitidos.includes('dashboard')
    ? 'dashboard'
    : (userProfile.modulosPermitidos[0] ?? 'dashboard');
  const [currentTab, setCurrentTab] = useState<SourceTab>(initialTab);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const { theme, toggleTheme } = useTheme();
  const isAdmin = userProfile.rol === 'administrador';
  const isPublic = userProfile.rol === 'publico';

  const handleSelectTab = useCallback(
    (tab: SourceTab) => {
      if (!canAccessTab(userProfile, tab)) return;
      setCurrentTab(tab);
    },
    [userProfile]
  );

  const handleLogout = useCallback(async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace('/login');
    router.refresh();
  }, [router]);

  // Estado compartido y persistente de simulación (localStorage + Supabase) entre Balance, Resumen y Convocatorias
  const [balanceConfig, setBalanceConfig] = useState<BalanceSimConfig>(DEFAULT_BALANCE_CONFIG);
  const [configHydrated, setConfigHydrated] = useState(false);
  const [dbSyncState, setDbSyncState] = useState<DbSyncState>({ status: 'idle' });
  const hasUserEditedRef = useRef(false);

  useEffect(() => {
    setBalanceConfig(loadBalanceConfig());
    setConfigHydrated(true);
    if (isPublic) return;

    fetchRemoteConfig().then((res) => {
      if (!res.ok) {
        if (res.error) setDbSyncState({ status: 'error', error: res.error });
        return;
      }
      const remoteCfg = sanitizeBalanceConfig(res.data?.balance_config);
      if (remoteCfg && !hasUserEditedRef.current) {
        setBalanceConfig(remoteCfg);
        saveBalanceConfig(remoteCfg);
        setDbSyncState({
          status: 'saved',
          time: new Date().toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        });
      }
    });
  }, []);

  useEffect(() => {
    if (!configHydrated) return;
    saveBalanceConfig(balanceConfig);

    if (!hasUserEditedRef.current || !isAdmin) return;

    setDbSyncState({ status: 'saving' });
    const timer = window.setTimeout(async () => {
      const res = await saveRemoteBalanceConfig(balanceConfig);
      if (res.ok) {
        setDbSyncState({
          status: 'saved',
          time: new Date().toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        });
      } else {
        setDbSyncState({ status: 'error', error: res.error || 'No se pudo guardar en Supabase' });
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [balanceConfig, configHydrated, isAdmin]);

  const updateBalanceConfig = useCallback((patch: Partial<BalanceSimConfig>) => {
    hasUserEditedRef.current = true;
    setBalanceConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const tasaJubilacion = balanceConfig.tasaJubilacion;
  const setTasaJubilacion = useCallback((v: number) => updateBalanceConfig({ tasaJubilacion: v }), [updateBalanceConfig]);
  const tasaPrejubilacion = balanceConfig.tasaPrejubilacion;
  const setTasaPrejubilacion = useCallback((v: number) => updateBalanceConfig({ tasaPrejubilacion: v }), [updateBalanceConfig]);

  // Conteos consolidados
  const counts = useMemo(() => {
    const uie = 17274;
    const total = 168758 + uie;
    return { uie, total };
  }, []);

  const titles: Record<SourceTab, { title: string; subtitle: string; tag: string }> = {
    dashboard: {
      title: 'Panel Ejecutivo',
      subtitle: '',
      tag: 'PANEL GENERAL',
    },
    uie: {
      title: 'UIE · Déficit de Carga Horaria',
      subtitle: 'Balance de horas aula trabajadas vs planilla fiscal y requerimiento de ítems',
      tag: 'DÉFICIT HORARIO',
    },
    pertinencia: {
      title: 'Pertinencia Curricular Docente',
      subtitle: 'Padrón oficial de 168.758 docentes: evaluación de especialidad de egreso y prejubilación',
      tag: 'PERTINENCIA SEP',
    },
    mapa: {
      title: 'Cartografía Oficial de Unidades Educativas',
      subtitle: '16.204 establecimientos georreferenciados con capas de pertinencia, prejubilación y jubilación',
      tag: 'GEO-PORTAL',
    },
    balance: {
      title: 'Balance Predictivo de Admisión ESFM 2031',
      subtitle: '',
      tag: 'DECISIÓN ESFM',
    },
    inscritos: {
      title: 'Matrícula Histórica ESFM (2022–2026)',
      subtitle: 'Desglose dinámico por Departamento, ESFM/UA habilitada, Especialidad y Año de formación',
      tag: 'MATRÍCULA ESFM',
    },
    resumen_depto: {
      title: 'Resumen Departamental: Jubilación, Prejubilados y Proyección ARIMA',
      subtitle: '',
      tag: 'RESUMEN DEPTO',
    },
    convocatorias: {
      title: 'Convocatorias Habilitadas ESFM (2022–2026)',
      subtitle: '',
      tag: 'CONVOCATORIAS',
    },
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 flex transition-colors duration-200">
      {/* Sidebar mejorado colapsable */}
      <Sidebar
        currentTab={currentTab}
        onSelectTab={handleSelectTab}
        allowedTabs={userProfile.modulosPermitidos}
        counts={counts}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Contenido principal con transición fluida de ancho */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-300 ease-in-out ${isSidebarOpen ? 'lg:pl-80' : 'lg:pl-0'
          }`}
      >
        {/* Barra Superior Institucional Minimalista con Modo Oscuro/Claro */}
        <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200/90 dark:border-slate-800 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-4 shadow-2xs transition-colors duration-200">
          {/* Lado izquierdo: Botón Menú + Identidad Institucional + Módulo actual */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
              aria-label={isSidebarOpen ? 'Ocultar menú lateral' : 'Mostrar menú lateral'}
              title={isSidebarOpen ? 'Ocultar menú lateral' : 'Mostrar menú lateral'}
            >
              <Menu className="w-4 h-4" />
              {!isSidebarOpen && (
                <span className="hidden md:inline-block text-xs font-bold text-slate-700 dark:text-slate-200">Módulos</span>
              )}
            </button>

            <div className="flex items-center gap-2.5 min-w-0">
              <Image
                src="/minedu_2025.png"
                alt="MINEDU"
                width={72}
                height={28}
                className="hidden sm:inline-block h-6 w-auto object-contain shrink-0 drop-shadow-xs"
              />
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-[#c9a751]/15 dark:bg-[#c9a751]/25 text-[#937527] dark:text-[#f1d07c] border border-[#c9a751]/40 tracking-wider shrink-0">
                {titles[currentTab]?.tag || 'SEP'}
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <div className="min-w-0">
                <h1 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                  {titles[currentTab]?.title || 'Sistema'}
                </h1>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate hidden md:block">
                  {titles[currentTab]?.subtitle}
                </p>
              </div>
            </div>
          </div>

          {/* Lado derecho: Rol de usuario + Switch Tema + Sesión */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${
                isPublic
                  ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300'
                  : isAdmin
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                    : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
              }`}
              title={userProfile.email || 'Consulta pública de estadísticas'}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>
                {isPublic ? 'Vista Pública' : isAdmin ? 'Administrador' : 'Veedor · Lectura'}
              </span>
              {!isPublic && userProfile.email && (
                <span className="hidden xl:inline text-[10px] opacity-75 font-normal truncate max-w-[140px]">
                  ({userProfile.email})
                </span>
              )}
            </div>

            {/* Botón Switch Modo Oscuro / Modo Claro */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 sm:px-3 sm:py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
              title={theme === 'dark' ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
              aria-label="Alternar tema visual"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" />
                  <span className="hidden sm:inline text-xs font-bold text-slate-200">Claro</span>
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-slate-700" />
                  <span className="hidden sm:inline text-xs font-bold text-slate-700">Oscuro</span>
                </>
              )}
            </button>

            {isPublic ? (
              <button
                type="button"
                onClick={() => router.push('/login')}
                className="p-2 sm:px-3 sm:py-1.5 rounded-xl border border-[#0f2942] bg-[#0f2942] hover:bg-[#173b5e] text-white transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                title="Iniciar sesión con cuenta institucional"
                aria-label="Iniciar sesión"
              >
                <LogIn className="w-4 h-4 text-[#c9a751]" />
                <span className="hidden sm:inline text-xs font-bold">Ingresar</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                className="p-2 sm:px-3 sm:py-1.5 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 transition-all cursor-pointer flex items-center gap-1.5 shadow-2xs"
                title="Cerrar sesión"
                aria-label="Cerrar sesión"
              >
                <LogOut className="w-4 h-4" />
                <span className="hidden sm:inline text-xs font-bold">Salir</span>
              </button>
            )}
          </div>
        </header>

        {/* Cuerpo de la vista seleccionada */}
        <main
          className={`flex-1 w-full ${currentTab === 'mapa'
            ? 'p-0 h-[calc(100vh-53px)] overflow-hidden max-w-none'
            : 'p-3 sm:p-6 lg:p-8 max-w-[1850px] mx-auto'
            }`}
        >
          {currentTab === 'dashboard' && canAccessTab(userProfile, 'dashboard') && <ExecutiveDashboardView data={initialData} />}
          {currentTab === 'uie' && canAccessTab(userProfile, 'uie') && <UieDeficitView data={initialData} />}
          {currentTab === 'pertinencia' && canAccessTab(userProfile, 'pertinencia') && <PertinenciaView />}
          {currentTab === 'mapa' && canAccessTab(userProfile, 'mapa') && <MapaUeView />}
          {currentTab === 'balance' && canAccessTab(userProfile, 'balance') && (
            <BalancePredictivoView
              onOpenResumenDepto={() => handleSelectTab('resumen_depto')}
              tasaJubilacion={tasaJubilacion}
              setTasaJubilacion={setTasaJubilacion}
              tasaPrejubilacion={tasaPrejubilacion}
              setTasaPrejubilacion={setTasaPrejubilacion}
              balanceConfig={balanceConfig}
              updateBalanceConfig={updateBalanceConfig}
              dbSyncState={dbSyncState}
            />
          )}
          {currentTab === 'inscritos' && canAccessTab(userProfile, 'inscritos') && <InscritosEsfmView />}
          {currentTab === 'resumen_depto' && canAccessTab(userProfile, 'resumen_depto') && (
            <ResumenDepartamentalView
              onBackToBalance={() => handleSelectTab('balance')}
              tasaJubilacion={tasaJubilacion}
              setTasaJubilacion={setTasaJubilacion}
              tasaPrejubilacion={tasaPrejubilacion}
              setTasaPrejubilacion={setTasaPrejubilacion}
              balanceConfig={balanceConfig}
            />
          )}
          {currentTab === 'convocatorias' && canAccessTab(userProfile, 'convocatorias') && (
            <ConvocatoriasEsfmView
              balanceConfig={balanceConfig}
              onOpenBalance={() => handleSelectTab('balance')}
            />
          )}
        </main>
      </div>
    </div>
  );
}
export default DashboardShell;
