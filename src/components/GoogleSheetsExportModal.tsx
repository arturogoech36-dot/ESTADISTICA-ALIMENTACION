import React, { useState } from 'react';
import {
  X,
  FileSpreadsheet,
  Download,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  PlusCircle,
  Link2,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Table,
  Code2,
  Terminal,
  Zap,
  Globe,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { InventoryItem } from '../types';
import { MASTER_CATALOG } from '../data/masterCatalog';
import { useGoogleSheets } from '../lib/useGoogleSheets';
import { compilePurchaseOrders } from '../lib/purchaseOrderHelpers';

interface GoogleSheetsExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  inventory: InventoryItem[];
  googleSheets: ReturnType<typeof useGoogleSheets>;
}

export const GoogleSheetsExportModal: React.FC<GoogleSheetsExportModalProps> = ({
  isOpen,
  onClose,
  inventory,
  googleSheets,
}) => {
  const [copied, setCopied] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [inputSheetId, setInputSheetId] = useState('');
  const [inputGasUrl, setInputGasUrl] = useState(googleSheets.appsScriptUrl || '');
  const [isTestingGas, setIsTestingGas] = useState(false);
  const [gasTestResult, setGasTestResult] = useState<{ success: boolean; message: string } | null>(
    null
  );
  const [isCreating, setIsCreating] = useState(false);
  const [isLinking, setIsLinking] = useState(false);
  const [activeTab, setActiveTab] = useState<'appsscript' | 'auto' | 'manual'>('appsscript');

  if (!isOpen) return null;

  const {
    user,
    isAuthenticated,
    spreadsheetId,
    spreadsheetUrl,
    appsScriptUrl,
    saveAppsScriptUrl,
    testAppsScriptConnection,
    autoSync,
    toggleAutoSync,
    syncStatus,
    lastSyncedAt,
    errorMessage,
    login,
    logout,
    reconnect,
    createNewSheet,
    linkExistingSheet,
    syncNow,
  } = googleSheets;

  const handleSaveAndTestGas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputGasUrl.trim()) return;

    setIsTestingGas(true);
    setGasTestResult(null);

    try {
      const cleanUrl = inputGasUrl.trim();
      saveAppsScriptUrl(cleanUrl);
      const res = await testAppsScriptConnection(cleanUrl);
      setGasTestResult({
        success: true,
        message: res.message || 'Conexión exitosa con Google Apps Script.',
      });
      await syncNow(inventory);
    } catch (err: any) {
      setGasTestResult({
        success: false,
        message:
          err.message ||
          'No se pudo conectar con Apps Script. Verifica que esté implementado para "Cualquier usuario".',
      });
    } finally {
      setIsTestingGas(false);
    }
  };

  const handleCopyAppsScriptCode = async () => {
    try {
      const res = await fetch('/Codigo.gs');
      const text = await res.text();
      await navigator.clipboard.writeText(text);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 3000);
    } catch (err) {
      console.error('Error copiando código Apps Script:', err);
    }
  };

  const handleConnectAndCreate = async () => {
    setIsCreating(true);
    try {
      if (!isAuthenticated) {
        await login();
      }
      await createNewSheet(inventory);
    } catch (err: any) {
      console.error('Error al crear planilla:', err);
    } finally {
      setIsCreating(false);
    }
  };

  const handleLinkSheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputSheetId.trim()) return;

    setIsLinking(true);
    try {
      let cleanId = inputSheetId.trim();
      if (cleanId.includes('/d/')) {
        const match = cleanId.match(/\/d\/([a-zA-Z0-9-_]+)/);
        if (match) cleanId = match[1];
      }
      if (!isAuthenticated) {
        await login();
      }
      await linkExistingSheet(cleanId, inventory);
      setInputSheetId('');
    } catch (err: any) {
      console.error('Error al vincular planilla:', err);
    } finally {
      setIsLinking(false);
    }
  };

  const recepcionesHoja1 = inventory.filter((item) => item.tipoDocumento !== 'ORDEN_COMPRA');
  const formattedHoja1 = recepcionesHoja1.map((item) => ({
    'FECHA DE RECEPCIÓN': item.fecha,
    'TIPO DOCUMENTO': item.tipoDocumento === 'GUIA' ? 'GUÍA DE DESPACHO' : 'FACTURA',
    'N° FOLIO DOCUMENTO': item.numeroDocumento || 'S/N',
    'N° ORDEN DE COMPRA': item.numeroOrdenCompra || 'Sin OC',
    PROVEEDOR: item.proveedor,
    'PRODUCTO O ALIMENTO': item.producto,
    'UNIDAD DE MEDIDA': item.unidadMedida,
    'CANTIDAD RECIBIDA': item.cantidad,
    'QUIEN RECIBE (RESPONSABLE)': item.quienRecibe,
    'FECHA DE VENCIMIENTO': item.fechaVencimiento || 'N/A',
    'VALOR UNITARIO ($ CLP)': item.valorUnitario,
    '% IVA': `${item.porcentajeIva}%`,
    'VALOR TOTAL ($ CLP)': item.valorTotal,
    OBSERVACIONES: item.observaciones || '',
  }));

  const purchaseOrders = compilePurchaseOrders(inventory);
  const formattedHoja2: Array<Record<string, any>> = [];
  purchaseOrders.forEach((oc) => {
    oc.items.forEach((item) => {
      const vinculadas = item.recepciones
        .map(
          (r) =>
            `${r.tipoDocumento === 'GUIA' ? 'Guía' : 'Factura'} ${r.numeroDocumento} (${r.cantidad} ${item.unidadMedida})`
        )
        .join(', ');
      formattedHoja2.push({
        'N° ORDEN DE COMPRA': oc.numeroOrdenCompra,
        'FECHA EMISIÓN': oc.fechaEmision,
        PROVEEDOR: oc.proveedor,
        'PRODUCTO O ALIMENTO': item.producto,
        'UNIDAD DE MEDIDA': item.unidadMedida,
        'CANTIDAD SOLICITADA (OC)': item.cantidadSolicitada,
        'CANTIDAD RECEPCIONADA (REBAJADA)': item.cantidadRecibida,
        'SALDO PENDIENTE': item.cantidadPendiente,
        'VALOR UNITARIO ($ CLP)': item.valorUnitario,
        'VALOR TOTAL SOLICITADO ($ CLP)':
          item.valorTotalSolicitado || Math.round(item.cantidadSolicitada * item.valorUnitario),
        'ESTADO DE CUMPLIMIENTO': item.estado,
        'FACTURAS / GUÍAS VINCULADAS': vinculadas || 'Sin recepciones aún',
      });
    });
  });

  const productRankingMap = new Map<string, { cant: number; val: number; freq: number }>();
  recepcionesHoja1.forEach((item) => {
    const p = item.producto.trim();
    if (!p) return;
    const existing = productRankingMap.get(p) || { cant: 0, val: 0, freq: 0 };
    productRankingMap.set(p, {
      cant: existing.cant + item.cantidad,
      val: existing.val + item.valorTotal,
      freq: existing.freq + 1,
    });
  });

  const formattedRanking = Array.from(productRankingMap.entries())
    .map(([prod, stats]) => ({
      'PRODUCTO O ALIMENTO': prod,
      'CANTIDAD TOTAL CONSUMIDA': stats.cant,
      'VALOR TOTAL ACUMULADO ($ CLP)': stats.val,
      'FRECUENCIA DE RECEPCIONES': stats.freq,
    }))
    .sort((a, b) => b['CANTIDAD TOTAL CONSUMIDA'] - a['CANTIDAD TOTAL CONSUMIDA']);

  const formattedCatalog = MASTER_CATALOG.map((item) => ({
    'CÓDIGO / ID': item.codigo || `ALIM-${item.id.toString().padStart(3, '0')}`,
    'CATEGORÍA DE ALIMENTO': item.categoria || 'Alimento',
    'PRODUCTO O ALIMENTO': item.producto,
    'FORMATO SOLICITADO OFICIAL': item.formatoSolicitado,
  }));

  const handleDownloadXlsx = () => {
    const wb = XLSX.utils.book_new();

    const ws1 = XLSX.utils.json_to_sheet(formattedHoja1);
    ws1['!autofilter'] = { ref: `A1:N${Math.max(2, formattedHoja1.length + 1)}` };
    ws1['!cols'] = [
      { wch: 14 }, { wch: 18 }, { wch: 16 }, { wch: 18 }, { wch: 22 },
      { wch: 32 }, { wch: 14 }, { wch: 12 }, { wch: 26 }, { wch: 16 },
      { wch: 16 }, { wch: 10 }, { wch: 16 }, { wch: 30 },
    ];
    XLSX.utils.book_append_sheet(wb, ws1, 'Hoja 1 - Facturas y Guías');

    const ws2 = XLSX.utils.json_to_sheet(
      formattedHoja2.length > 0
        ? formattedHoja2
        : [{ MENSAJE: 'Sin Órdenes de Compra ingresadas aún' }]
    );
    ws2['!autofilter'] = { ref: `A1:L${Math.max(2, formattedHoja2.length + 1)}` };
    ws2['!cols'] = [
      { wch: 18 }, { wch: 14 }, { wch: 22 }, { wch: 32 }, { wch: 14 },
      { wch: 16 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 18 },
      { wch: 16 }, { wch: 34 },
    ];
    XLSX.utils.book_append_sheet(wb, ws2, 'Hoja 2 - Órdenes de Compra');

    const ws3 = XLSX.utils.json_to_sheet(formattedRanking);
    ws3['!autofilter'] = { ref: `A1:D${Math.max(2, formattedRanking.length + 1)}` };
    ws3['!cols'] = [{ wch: 34 }, { wch: 26 }, { wch: 24 }, { wch: 24 }];
    XLSX.utils.book_append_sheet(wb, ws3, 'Ranking Consumo');

    const ws4 = XLSX.utils.json_to_sheet(formattedCatalog);
    ws4['!autofilter'] = { ref: `A1:D${Math.max(2, formattedCatalog.length + 1)}` };
    ws4['!cols'] = [{ wch: 14 }, { wch: 22 }, { wch: 36 }, { wch: 30 }];
    XLSX.utils.book_append_sheet(wb, ws4, 'Catálogo Maestro');

    XLSX.writeFile(
      wb,
      `INVENTARIO_ALIMENTACION_HAH_${new Date().toISOString().split('T')[0]}.xlsx`
    );
  };

  const handleCopyToClipboard = () => {
    if (formattedHoja1.length === 0) return;

    const headers = Object.keys(formattedHoja1[0]).join('\t');
    const rows = formattedHoja1.map((row) => Object.values(row).join('\t')).join('\n');
    const fullText = `${headers}\n${rows}`;

    navigator.clipboard.writeText(fullText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    });
  };

  return (
    <div className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4 z-50">
      <div className="bg-white dark:bg-[#1C1C1E] rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-black/[0.08] dark:border-white/[0.12] space-y-6 max-h-[92vh] overflow-y-auto text-[#1D1D1F] dark:text-[#F5F5F7]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-black/[0.08] dark:border-white/[0.10]">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] text-lg tracking-[-0.02em]">
                Google Sheets y Exportación
              </h3>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                Sincronización automática de las 4 pestañas oficiales HAH
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] hover:bg-[#E8E8ED] dark:hover:bg-[#3A3A3C] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Apple Segmented Tab Switcher */}
        <div className="flex bg-[#F5F5F7] dark:bg-[#242426] p-1 rounded-full gap-1 border border-black/[0.06] dark:border-white/[0.08]">
          <button
            type="button"
            onClick={() => setActiveTab('appsscript')}
            className={`flex-1 py-2 px-3 text-xs font-medium rounded-full transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'appsscript'
                ? 'bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Apps Script</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('auto')}
            className={`flex-1 py-2 px-3 text-xs font-medium rounded-full transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'auto'
                ? 'bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Google OAuth</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('manual')}
            className={`flex-1 py-2 px-3 text-xs font-medium rounded-full transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              activeTab === 'manual'
                ? 'bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>Excel (.XLSX)</span>
          </button>
        </div>

        {/* TAB 1: GOOGLE APPS SCRIPT */}
        {activeTab === 'appsscript' && (
          <div className="space-y-4">
            <div className="p-4 bg-[#F5F5F7] dark:bg-[#242426] rounded-2xl text-xs space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                <Zap className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
                <span>Sincronización directa recomendada para HAH</span>
              </div>
              <p className="text-[#6E6E73] dark:text-[#A1A1A6] leading-relaxed">
                Google Apps Script opera en tu propia cuenta de Google sin renovar tokens ni abrir ventanas emergentes. Cada movimiento se sincroniza directamente en tu planilla.
              </p>
            </div>

            {appsScriptUrl && (
              <div className="bg-white dark:bg-[#242426] border border-black/[0.12] dark:border-white/[0.12] rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="w-5 h-5 text-[#16A34A] dark:text-[#30D158] shrink-0" />
                    <div className="min-w-0">
                      <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-sm">
                        Apps Script Conectado
                      </h4>
                      <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] font-mono truncate">
                        {appsScriptUrl}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => syncNow(inventory)}
                    disabled={syncStatus === 'syncing'}
                    className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                    />
                    <span>{syncStatus === 'syncing' ? 'Sincronizando...' : 'Sincronizar'}</span>
                  </button>
                </div>

                <div className="pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 cursor-pointer font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                    <input
                      type="checkbox"
                      checked={autoSync}
                      onChange={(e) => toggleAutoSync(e.target.checked)}
                      className="w-4 h-4 accent-[#0071E3] rounded"
                    />
                    <span>Sincronización automática</span>
                  </label>

                  {lastSyncedAt && (
                    <span className="text-[11px] text-[#86868B] tabular-nums">
                      Última sinc.: {lastSyncedAt}
                    </span>
                  )}
                </div>
              </div>
            )}

            {gasTestResult && (
              <div
                className={`p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 ${
                  gasTestResult.success
                    ? 'bg-[#F0FDF4] dark:bg-[#30D158]/15 border-[#BBF7D0] dark:border-[#30D158]/30 text-[#166534] dark:text-[#30D158]'
                    : 'bg-[#FEF2F2] dark:bg-[#FF453A]/15 border-[#FECACA] dark:border-[#FF453A]/30 text-[#991B1B] dark:text-[#FF6961]'
                }`}
              >
                {gasTestResult.success ? (
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] dark:text-[#30D158] shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-[#D70015] dark:text-[#FF453A] shrink-0 mt-0.5" />
                )}
                <div className="flex-1 font-medium">{gasTestResult.message}</div>
              </div>
            )}

            <form
              onSubmit={handleSaveAndTestGas}
              className="bg-[#F5F5F7] dark:bg-[#242426] p-4 rounded-2xl space-y-3"
            >
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-1.5">
                  <Link2 className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
                  <span>URL de la Aplicación Web (/exec)</span>
                </label>
                {appsScriptUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      saveAppsScriptUrl('');
                      setInputGasUrl('');
                      setGasTestResult(null);
                    }}
                    className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#D70015] dark:hover:text-[#FF453A] font-medium cursor-pointer"
                  >
                    Desvincular
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  type="url"
                  placeholder="https://script.google.com/macros/s/.../exec"
                  value={inputGasUrl}
                  onChange={(e) => setInputGasUrl(e.target.value)}
                  className="flex-1 px-3 py-2 bg-white dark:bg-[#161617] border border-black/[0.1] dark:border-white/[0.10] rounded-xl text-xs text-[#1D1D1F] dark:text-[#F5F5F7] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/20 font-mono"
                  required
                />
                <button
                  type="submit"
                  disabled={isTestingGas || !inputGasUrl.trim()}
                  className="bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white text-white dark:text-[#1D1D1F] font-medium text-xs px-4 py-2 rounded-full transition-colors disabled:opacity-50 shrink-0 flex items-center gap-1.5 cursor-pointer"
                >
                  {isTestingGas ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Probando...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{appsScriptUrl ? 'Actualizar' : 'Conectar'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Quick Setup Steps */}
            <div className="bg-[#F5F5F7] dark:bg-[#242426] rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xs flex items-center gap-1.5">
                  <Terminal className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
                  <span>Instalación en Google Sheets</span>
                </h4>

                <div className="flex items-center gap-2">
                  <a
                    href="/Codigo.gs"
                    download="Codigo.gs"
                    className="text-[11px] font-medium text-[#1D1D1F] dark:text-[#F5F5F7] bg-white dark:bg-[#2C2C2E] hover:bg-[#E8E8ED] dark:hover:bg-[#3A3A3C] border border-black/[0.08] dark:border-white/[0.10] px-3 py-1 rounded-full flex items-center gap-1 transition-colors"
                  >
                    <Download className="w-3 h-3" />
                    <span>Código.gs</span>
                  </a>

                  <button
                    type="button"
                    onClick={handleCopyAppsScriptCode}
                    className="text-[11px] font-medium text-white dark:text-[#1D1D1F] bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white px-3 py-1 rounded-full flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3 h-3 text-[#34C759] dark:text-[#16A34A]" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copiar código</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-2 text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] leading-relaxed">
                {[
                  'Abre tu Google Sheet existente (o crea uno nuevo en Google Drive).',
                  'En el menú superior selecciona Extensiones > Apps Script.',
                  'Reemplaza el código inicial pegando Código.gs y guarda con Ctrl + S.',
                  'Presiona Implementar > Nueva implementación y elige tipo Aplicación web.',
                  'Ejecutar como: "Yo" · Quién tiene acceso: "Cualquier usuario" (Anyone).',
                  'Autoriza los permisos (Configuración avanzada > Ir a Proyecto > Permitir).',
                  'Copia la URL entregada (terminada en /exec) y pégala arriba.',
                ].map((step, i) => (
                  <div key={i} className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] font-semibold flex items-center justify-center text-[10px] shrink-0 tabular-nums">
                      {i + 1}
                    </span>
                    <p className="pt-0.5">{step}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: DIRECT OAUTH */}
        {activeTab === 'auto' && (
          <div className="space-y-4">
            {errorMessage && (
              <div className="p-3.5 bg-[#FEF2F2] dark:bg-[#FF453A]/15 border border-[#FECACA] dark:border-[#FF453A]/30 rounded-2xl text-xs text-[#991B1B] dark:text-[#FF6961] space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-[#D70015] dark:text-[#FF453A] shrink-0 mt-0.5" />
                  <div className="flex-1">{errorMessage}</div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => reconnect(inventory)}
                    className="bg-[#D70015] hover:bg-[#B80012] text-white font-medium text-xs px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Reconectar</span>
                  </button>
                </div>
              </div>
            )}

            {isAuthenticated ? (
              <div className="bg-[#F5F5F7] dark:bg-[#242426] rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] font-semibold flex items-center justify-center text-xs">
                    {user?.displayName ? user.displayName[0].toUpperCase() : 'G'}
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {user?.displayName || user?.email}
                    </p>
                    <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6]">Cuenta de Google vinculada</p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => reconnect(inventory)}
                    className="text-[#0071E3] dark:text-[#2997FF] hover:bg-[#0071E3]/10 dark:hover:bg-[#2997FF]/15 px-3 py-1.5 rounded-full text-xs flex items-center gap-1 font-medium cursor-pointer transition-colors"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Permisos</span>
                  </button>
                  <button
                    type="button"
                    onClick={logout}
                    className="text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] p-1.5 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer transition-colors"
                    title="Cerrar sesión"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-[#F5F5F7] dark:bg-[#242426] rounded-2xl p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                    Google Workspace no conectado
                  </p>
                  <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6]">
                    Inicia sesión para crear o vincular tu hoja directamente
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => login()}
                  className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs px-4 py-2 rounded-full transition-colors cursor-pointer shrink-0"
                >
                  Conectar
                </button>
              </div>
            )}

            {spreadsheetId && spreadsheetUrl && (
              <div className="bg-white dark:bg-[#242426] border border-black/[0.12] dark:border-white/[0.12] rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-[#16A34A] dark:text-[#30D158] shrink-0" />
                    <div>
                      <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-sm">
                        Planilla Conectada (HAH)
                      </h4>
                      <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] font-mono">
                        ID: {spreadsheetId.slice(0, 18)}...
                      </p>
                    </div>
                  </div>

                  <a
                    href={spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition-colors shrink-0"
                  >
                    <span>Abrir Sheet</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                <div className="pt-2.5 border-t border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                    <input
                      type="checkbox"
                      checked={autoSync}
                      onChange={(e) => toggleAutoSync(e.target.checked)}
                      className="w-4 h-4 accent-[#0071E3] rounded"
                    />
                    <span>Sincronización automática</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => syncNow(inventory)}
                    disabled={syncStatus === 'syncing'}
                    className="bg-[#F5F5F7] dark:bg-[#2C2C2E] hover:bg-[#E8E8ED] dark:hover:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium text-xs px-3.5 py-1.5 rounded-full flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin text-[#0071E3] dark:text-[#2997FF]' : ''}`}
                    />
                    <span>{syncStatus === 'syncing' ? 'Sincronizando...' : 'Sincronizar'}</span>
                  </button>
                </div>

                {lastSyncedAt && (
                  <p className="text-[11px] text-[#86868B] text-right tabular-nums">
                    Última actualización: {lastSyncedAt}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-3">
              <div className="bg-[#F5F5F7] dark:bg-[#242426] p-4 rounded-2xl space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] rounded-xl flex items-center justify-center shrink-0">
                    <PlusCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-sm">
                      Crear Planilla Oficial (4 Pestañas)
                    </h4>
                    <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5">
                      Hoja 1 (Facturas/Guías), Hoja 2 (Órdenes OC), Ranking y Catálogo Maestro.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleConnectAndCreate}
                  disabled={isCreating || syncStatus === 'syncing'}
                  className="w-full bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs py-2.5 px-4 rounded-full flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isCreating || syncStatus === 'syncing' ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Creando en Google Drive...</span>
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet className="w-4 h-4" />
                      <span>Crear Planilla en Google Sheets</span>
                    </>
                  )}
                </button>
              </div>

              <form onSubmit={handleLinkSheet} className="bg-[#F5F5F7] dark:bg-[#242426] p-4 rounded-2xl space-y-2.5">
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#1D1D1F] dark:text-[#F5F5F7]" />
                  <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xs">
                    Vincular Planilla Existente
                  </h4>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="URL o ID de Google Sheets"
                    value={inputSheetId}
                    onChange={(e) => setInputSheetId(e.target.value)}
                    className="flex-1 px-3 py-2 bg-white dark:bg-[#161617] border border-black/[0.1] dark:border-white/[0.10] rounded-xl text-xs text-[#1D1D1F] dark:text-[#F5F5F7] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none font-mono"
                  />
                  <button
                    type="submit"
                    disabled={isLinking || !inputSheetId.trim()}
                    className="bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white text-white dark:text-[#1D1D1F] font-medium text-xs px-4 py-2 rounded-full transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
                  >
                    {isLinking ? 'Vinculando...' : 'Vincular'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TAB 3: EXCEL (.XLSX) & COPY */}
        {activeTab === 'manual' && (
          <div className="space-y-4">
            <div className="bg-[#F5F5F7] dark:bg-[#242426] p-4 rounded-2xl space-y-2.5">
              <p className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-1.5">
                <Table className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
                <span>Estructura oficial de exportación (4 pestañas)</span>
              </p>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] leading-relaxed">
                Incluye Hoja 1 (Facturas y Guías), Hoja 2 (Órdenes de Compra y Saldos), Ranking de Consumo y Catálogo Maestro con filtros automáticos listos para Excel o Google Sheets.
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleDownloadXlsx}
                className="w-full bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs py-3 px-4 rounded-full flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Descargar Excel (.XLSX) con 4 Pestañas</span>
              </button>

              <button
                type="button"
                onClick={handleCopyToClipboard}
                className="w-full bg-[#F5F5F7] dark:bg-[#2C2C2E] hover:bg-[#E8E8ED] dark:hover:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium text-xs py-3 px-4 rounded-full flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-[#16A34A] dark:text-[#30D158]" />
                    <span className="text-[#16A34A] dark:text-[#30D158]">Copiado al portapapeles</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Copiar Hoja 1 para pegar directo (Ctrl+V)</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
