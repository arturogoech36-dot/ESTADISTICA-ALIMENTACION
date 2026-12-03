import React, { useMemo } from 'react';
import {
  FileSpreadsheet,
  ExternalLink,
  RefreshCw,
  Layers,
  Check,
  Moon,
  Sun,
} from 'lucide-react';
import { InventoryItem } from '../types';
import { useGoogleSheets } from '../lib/useGoogleSheets';
import { compilePurchaseOrders } from '../lib/purchaseOrderHelpers';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  activeTab: 'inventory' | 'orders' | 'scanner' | 'stats' | 'catalog' | 'reports';
  setActiveTab: (tab: 'inventory' | 'orders' | 'scanner' | 'stats' | 'catalog' | 'reports') => void;
  inventory: InventoryItem[];
  onOpenExportModal: () => void;
  googleSheets: ReturnType<typeof useGoogleSheets>;
  theme: 'dark' | 'light';
  onChangeTheme: (theme: 'dark' | 'light') => void;
}

const NAV_ITEMS: Array<{
  id: HeaderProps['activeTab'];
  label: string;
}> = [
  { id: 'inventory', label: 'Facturas y Guías' },
  { id: 'orders', label: 'Órdenes OC' },
  { id: 'scanner', label: 'Escáner IA' },
  { id: 'stats', label: 'Estadística' },
  { id: 'catalog', label: 'Catálogo' },
  { id: 'reports', label: 'Reportes' },
];

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  inventory,
  onOpenExportModal,
  googleSheets,
  theme,
  onChangeTheme,
}) => {
  const { isAuthenticated, spreadsheetId, spreadsheetUrl, appsScriptUrl, syncStatus } = googleSheets;

  const isConnected = Boolean(appsScriptUrl || (isAuthenticated && spreadsheetId));

  // Receptions in Hoja 1 (Facturas y Guías)
  const recepcionesHoja1 = useMemo(
    () => inventory.filter((item) => item.tipoDocumento !== 'ORDEN_COMPRA'),
    [inventory]
  );
  const totalRecepciones = recepcionesHoja1.length;
  const montoRecibidoHoja1 = recepcionesHoja1.reduce((acc, item) => acc + (item.valorTotal || 0), 0);
  const alimentosUnicosHoja1 = new Set(
    recepcionesHoja1.map((item) => item.producto.toLowerCase().trim())
  ).size;

  // Compile purchase orders for Hoja 2 stats
  const purchaseOrders = useMemo(() => compilePurchaseOrders(inventory), [inventory]);
  const totalOCs = purchaseOrders.length;
  const ocsPendientesOParciales = purchaseOrders.filter((o) => o.estado !== 'COMPLETADA').length;

  const hoy = new Date();
  const proximosVencimientos = recepcionesHoja1.filter((item) => {
    if (!item.fechaVencimiento) return false;
    const fechaVenc = new Date(item.fechaVencimiento);
    const diffDias = (fechaVenc.getTime() - hoy.getTime()) / (1000 * 3600 * 24);
    return diffDias >= 0 && diffDias <= 15;
  }).length;

  return (
    <div className="print:hidden">
      {/* 1. Sticky Frosted Apple Top Navigation Bar (Compact 56px, 3-Zone Contract) */}
      <header className="sticky top-0 z-40 h-14 bg-white/85 dark:bg-[#161617]/80 backdrop-blur-xl border-b border-black/[0.08] dark:border-white/[0.10] transition-colors">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-4">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('inventory')}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer group"
          >
            <div className="w-7 h-7 rounded-lg bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] flex items-center justify-center transition-colors group-hover:bg-black dark:group-hover:bg-white">
              <Layers className="w-4 h-4" />
            </div>
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap">
              Alimentos HAH
            </span>
          </button>

          {/* Zone 2: Single-Line Navigation Links */}
          <nav
            aria-label="Navegación principal"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`px-3 py-1.5 rounded-full text-[13px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] font-medium'
                      : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] hover:bg-black/[0.04] dark:hover:bg-white/[0.08] font-normal'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Sync Action */}
          <div className="flex items-center gap-1.5 shrink-0">
            {isConnected ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onOpenExportModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  {syncStatus === 'syncing' ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#0071E3] dark:text-[#2997FF]" />
                  ) : (
                    <Check className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#30D158]" />
                  )}
                  <span className="hidden sm:inline">Sheets Activo</span>
                  <span className="sm:hidden">Sheets</span>
                </button>
                {spreadsheetUrl && (
                  <a
                    href={spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-1.5 rounded-full text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
                    title="Abrir en Google Sheets"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenExportModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Google Sheets</span>
                <span className="sm:hidden">Sheets</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* 2. Non-Sticky Apple Executive Overview & Unified Tabular KPI Strip */}
      <section className="bg-white dark:bg-[#0A0A0B] border-b border-black/[0.08] dark:border-white/[0.10] transition-colors">
        <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] tracking-[-0.01em] mb-1">
                Servicio de Salud Tarapacá · Hospital Alto Hospicio · Bodega Tránsito · Arturo Gómez Echegoyen
              </p>
              <h1 className="text-2xl sm:text-[30px] font-bold tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
                Inventario Estadístico Unidad de Alimentación
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {/* Apple Segmented Appearance Switcher (Oscuro | Claro) */}
              <div
                role="group"
                aria-label="Apariencia de interfaz"
                className="inline-flex items-center p-1 rounded-full bg-[#F5F5F7] dark:bg-[#1C1C1E] border border-black/[0.06] dark:border-white/[0.10]"
              >
                <button
                  type="button"
                  onClick={() => onChangeTheme('dark')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                    theme === 'dark'
                      ? 'bg-white dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                      : 'text-[#6E6E73] dark:text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Oscuro</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTheme('light')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                    theme === 'light'
                      ? 'bg-white dark:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                      : 'text-[#6E6E73] dark:text-[#86868B] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>Claro</span>
                </button>
              </div>

              <PWAInstallButton appsScriptUrl={appsScriptUrl} />
            </div>
          </div>

          {/* Unified 4-Metric Hairline Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-black/[0.08] dark:border-white/[0.10] mt-6 pt-5 gap-y-5 gap-x-6 lg:gap-0 lg:divide-x lg:divide-black/[0.08] dark:lg:divide-white/[0.10]">
            <div className="lg:pr-6">
              <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">Recepciones Físicas</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl sm:text-[28px] font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">
                  {totalRecepciones}
                </span>
                <span className="text-xs text-[#6E6E73] dark:text-[#86868B] tabular-nums">
                  entradas · {alimentosUnicosHoja1} productos
                </span>
              </div>
            </div>

            <div className="lg:px-6">
              <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">Monto Recibido</p>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-2xl sm:text-[28px] font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">
                  ${montoRecibidoHoja1.toLocaleString('es-CL')}
                </span>
                <span className="text-xs font-medium text-[#6E6E73] dark:text-[#86868B]">CLP</span>
              </div>
            </div>

            <div className="lg:px-6">
              <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">Órdenes de Compra</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl sm:text-[28px] font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">
                  {totalOCs}
                </span>
                <span className="text-xs font-medium text-[#0071E3] dark:text-[#2997FF] tabular-nums">
                  {ocsPendientesOParciales} en curso
                </span>
              </div>
            </div>

            <div className="lg:pl-6">
              <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">Alertas Vencimiento</p>
              <div className="mt-1 flex items-baseline gap-2">
                <span
                  className={`text-2xl sm:text-[28px] font-semibold tracking-[-0.03em] tabular-nums ${
                    proximosVencimientos > 0
                      ? 'text-[#B45309] dark:text-[#FF9F0A]'
                      : 'text-[#1D1D1F] dark:text-[#F5F5F7]'
                  }`}
                >
                  {proximosVencimientos}
                </span>
                <span className="text-xs text-[#6E6E73] dark:text-[#86868B]">en los próximos 15 días</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
