import React, { useState, useMemo } from 'react';
import {
  Printer,
  Mail,
  Copy,
  Check,
  FileSpreadsheet,
  Calendar,
  Send,
  ShieldCheck,
  Package,
  Wheat,
  Carrot,
  Apple,
  Milk,
  Fish,
  FileText,
  ExternalLink,
  ChevronRight,
  X,
  Download,
  Globe,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { InventoryItem } from '../types';
import {
  CategoryKey,
  CATEGORY_OPTIONS,
  filterInventoryByCategory,
  generateEmailSubject,
  generateEmailBody,
} from '../lib/reportHelpers';
import { generateReportPDF, openPrintableWindow } from '../lib/pdfGenerator';
import { useGoogleSheets } from '../lib/useGoogleSheets';

interface ReportsViewProps {
  inventory: InventoryItem[];
  googleSheets: ReturnType<typeof useGoogleSheets>;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ inventory }) => {
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>('TODOS');
  const [dateFilterMode, setDateFilterMode] = useState<'ALL' | 'THIS_MONTH' | 'LAST_15' | 'CUSTOM'>(
    'ALL'
  );
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  const [sendToHahUnidad, setSendToHahUnidad] = useState(true);
  const [sendToJefatura, setSendToJefatura] = useState(true);
  const [sendToBodega, setSendToBodega] = useState(false);
  const [customEmail, setCustomEmail] = useState('');

  const [reportNotes, setReportNotes] = useState('');

  const [copiedText, setCopiedText] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [showEmailModal, setShowEmailModal] = useState(false);

  const dateBoundaries = useMemo(() => {
    const today = new Date();
    if (dateFilterMode === 'THIS_MONTH') {
      const year = today.getFullYear();
      const month = String(today.getMonth() + 1).padStart(2, '0');
      return {
        start: `${year}-${month}-01`,
        end: `${year}-${month}-31`,
        label: `Mes Actual (${month}/${year})`,
      };
    }
    if (dateFilterMode === 'LAST_15') {
      const past = new Date();
      past.setDate(today.getDate() - 15);
      const startStr = past.toISOString().split('T')[0];
      const endStr = today.toISOString().split('T')[0];
      return {
        start: startStr,
        end: endStr,
        label: `Últimos 15 días (${startStr} a ${endStr})`,
      };
    }
    if (dateFilterMode === 'CUSTOM' && customStartDate) {
      return {
        start: customStartDate,
        end: customEndDate || '2099-12-31',
        label: `Rango: ${customStartDate} a ${customEndDate || 'Hoy'}`,
      };
    }
    return {
      start: '',
      end: '',
      label: 'Histórico Completo',
    };
  }, [dateFilterMode, customStartDate, customEndDate]);

  const filteredItems = useMemo(() => {
    return filterInventoryByCategory(
      inventory,
      selectedCategory,
      dateBoundaries.start,
      dateBoundaries.end
    );
  }, [inventory, selectedCategory, dateBoundaries]);

  const stats = useMemo(() => {
    const totalMonto = filteredItems.reduce((sum, item) => sum + (item.valorTotal || 0), 0);
    const totalCantidad = filteredItems.reduce((sum, item) => sum + (item.cantidad || 0), 0);
    const totalEntradas = filteredItems.length;

    const today = new Date();
    const proximosVencer = filteredItems.filter((item) => {
      if (!item.fechaVencimiento) return false;
      const v = new Date(item.fechaVencimiento);
      const diff = (v.getTime() - today.getTime()) / (1000 * 3600 * 24);
      return diff >= 0 && diff <= 15;
    }).length;

    return { totalMonto, totalCantidad, totalEntradas, proximosVencer };
  }, [filteredItems]);

  const activeRecipients = useMemo(() => {
    const list: string[] = [];
    if (sendToHahUnidad) list.push('correo@hah.gob.cl');
    if (sendToJefatura) list.push('jefaturas.alimentacion@hah.gob.cl');
    if (sendToBodega) list.push('bodega.alimentos@hah.gob.cl');
    if (customEmail.trim()) list.push(customEmail.trim());
    return list.length > 0 ? list : ['correo@hah.gob.cl'];
  }, [sendToHahUnidad, sendToJefatura, sendToBodega, customEmail]);

  const emailSubject = useMemo(() => {
    return generateEmailSubject(selectedCategory, dateBoundaries.label);
  }, [selectedCategory, dateBoundaries]);

  const emailBodyText = useMemo(() => {
    return generateEmailBody(filteredItems, selectedCategory, activeRecipients, reportNotes);
  }, [filteredItems, selectedCategory, activeRecipients, reportNotes]);

  const handleOpenMailClient = () => {
    setShowEmailModal(true);
  };

  const handleCopyEmailText = () => {
    navigator.clipboard.writeText(emailBodyText).then(() => {
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 3000);
    });
  };

  const handlePrintReport = () => {
    try {
      generateReportPDF(
        filteredItems,
        selectedCategory,
        dateBoundaries.label,
        activeRecipients,
        reportNotes
      );
    } catch (err) {
      console.error('PDF Generation Error:', err);
    }
    setShowPrintModal(true);
  };

  const handleExportCategoryXlsx = () => {
    const formattedData = filteredItems.map((item) => ({
      'FECHA DE RECEPCIÓN': item.fecha,
      'PRODUCTO O ALIMENTO': item.producto,
      'UNIDAD DE MEDIDA': item.unidadMedida,
      CANTIDAD: item.cantidad,
      'QUIEN RECIBE (RESPONSABLE)': item.quienRecibe,
      'FECHA DE VENCIMIENTO': item.fechaVencimiento || 'N/A',
      'VALOR UNITARIO ($ CLP)': item.valorUnitario,
      '% IVA': `${item.porcentajeIva}%`,
      'VALOR TOTAL ($ CLP)': item.valorTotal,
      OBSERVACIONES: item.observaciones || '',
    }));

    const catOption = CATEGORY_OPTIONS.find((c) => c.key === selectedCategory);
    const sheetName = catOption?.label.slice(0, 30) || 'Respaldo';

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(formattedData);
    ws['!autofilter'] = { ref: `A1:J${Math.max(2, formattedData.length + 1)}` };
    ws['!cols'] = [
      { wch: 18 }, { wch: 34 }, { wch: 20 }, { wch: 12 }, { wch: 28 },
      { wch: 20 }, { wch: 18 }, { wch: 10 }, { wch: 18 }, { wch: 32 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, sheetName);

    XLSX.writeFile(
      wb,
      `RESPALDO_HAH_${selectedCategory}_${new Date().toISOString().split('T')[0]}.xlsx`
    );
  };

  const renderCategoryIcon = (iconName: string) => {
    switch (iconName) {
      case 'Wheat':
        return <Wheat className="w-4 h-4" />;
      case 'Carrot':
        return <Carrot className="w-4 h-4" />;
      case 'Apple':
        return <Apple className="w-4 h-4" />;
      case 'Milk':
        return <Milk className="w-4 h-4" />;
      case 'Fish':
        return <Fish className="w-4 h-4" />;
      default:
        return <Package className="w-4 h-4" />;
    }
  };

  const docCode = useMemo(() => `HAH-ALIM-${Date.now().toString().slice(-6)}`, [selectedCategory, dateFilterMode]);

  return (
    <div className="space-y-6">
      {/* SCREEN CONTROLS — HIDDEN IN PRINT */}
      <div className="print:hidden space-y-6">
        {/* High-Contrast Apple Hero */}
        <div className="bg-[#000000] dark:bg-[#161617] dark:border dark:border-white/[0.12] text-white p-7 sm:p-8 rounded-3xl flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-white/60 dark:text-[#A1A1A6]">
              Hospital Alto Hospicio · Bodega Tránsito · Arturo Gómez Echegoyen
            </p>
            <h2 className="text-2xl sm:text-[32px] font-bold tracking-[-0.03em] text-white leading-tight">
              Centro de Reportes y Respaldos
            </h2>
            <p className="text-white/70 dark:text-[#A1A1A6] text-sm max-w-2xl leading-relaxed">
              Genera informes oficiales por categoría en PDF, Excel o correo electrónico para <span className="font-mono text-white">correo@hah.gob.cl</span> y Jefaturas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handlePrintReport}
              className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs px-5 py-2.5 rounded-full flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / PDF HAH</span>
            </button>

            <button
              type="button"
              onClick={handleOpenMailClient}
              className="bg-white/15 hover:bg-white/25 text-white font-medium text-xs px-5 py-2.5 rounded-full flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              <span>Enviar por Correo</span>
            </button>
          </div>
        </div>

        {/* 1. Category Selector Grid */}
        <div className="space-y-3">
          <p className="text-xs font-semibold text-[#6E6E73] dark:text-[#A1A1A6] px-1">
            Categoría del informe
          </p>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {CATEGORY_OPTIONS.map((cat) => {
              const isSelected = selectedCategory === cat.key;
              const count = filterInventoryByCategory(
                inventory,
                cat.key,
                dateBoundaries.start,
                dateBoundaries.end
              ).length;

              return (
                <button
                  key={cat.key}
                  type="button"
                  onClick={() => setSelectedCategory(cat.key)}
                  className={`p-4 rounded-2xl border text-left cursor-pointer flex flex-col justify-between gap-3 transition-all ${
                    isSelected
                      ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] border-[#1D1D1F] dark:border-[#F5F5F7]'
                      : 'bg-white dark:bg-[#161617] text-[#1D1D1F] dark:text-[#F5F5F7] border-black/[0.08] dark:border-white/[0.10] hover:border-black/20 dark:hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                        isSelected
                          ? 'bg-white/15 dark:bg-black/10 text-white dark:text-[#1D1D1F]'
                          : 'bg-[#F5F5F7] dark:bg-[#242426] text-[#1D1D1F] dark:text-[#F5F5F7]'
                      }`}
                    >
                      {renderCategoryIcon(cat.icon)}
                    </div>
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        isSelected ? 'text-white/75 dark:text-[#6E6E73]' : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                  <div>
                    <h4 className="font-semibold text-xs leading-snug line-clamp-2">
                      {cat.label}
                    </h4>
                    <p
                      className={`text-[11px] mt-1 line-clamp-1 ${
                        isSelected ? 'text-white/60 dark:text-[#6E6E73]' : 'text-[#86868B]'
                      }`}
                    >
                      {cat.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Configuration Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Recipients */}
          <div className="bg-white dark:bg-[#161617] p-5 rounded-2xl border border-black/[0.08] dark:border-white/[0.10] space-y-3.5">
            <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xs flex items-center gap-2 pb-2.5 border-b border-black/[0.06] dark:border-white/[0.08]">
              <Mail className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
              <span>Destinatarios Oficiales</span>
            </h4>

            <div className="space-y-2.5 text-xs">
              <label className="flex items-center gap-2.5 cursor-pointer text-[#1D1D1F] dark:text-[#F5F5F7]">
                <input
                  type="checkbox"
                  checked={sendToHahUnidad}
                  onChange={(e) => setSendToHahUnidad(e.target.checked)}
                  className="w-4 h-4 accent-[#0071E3] rounded"
                />
                <span>
                  Unidad Alimentación <span className="text-[#6E6E73] dark:text-[#A1A1A6] font-mono">(correo@hah.gob.cl)</span>
                </span>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer text-[#1D1D1F] dark:text-[#F5F5F7]">
                <input
                  type="checkbox"
                  checked={sendToJefatura}
                  onChange={(e) => setSendToJefatura(e.target.checked)}
                  className="w-4 h-4 accent-[#0071E3] rounded"
                />
                <span>Jefaturas Administrativas HAH</span>
              </label>

              <label className="flex items-center gap-2.5 cursor-pointer text-[#1D1D1F] dark:text-[#F5F5F7]">
                <input
                  type="checkbox"
                  checked={sendToBodega}
                  onChange={(e) => setSendToBodega(e.target.checked)}
                  className="w-4 h-4 accent-[#0071E3] rounded"
                />
                <span>Bodega Central de Alimentos</span>
              </label>

              <div className="pt-1">
                <input
                  type="email"
                  placeholder="Correo adicional (ej. director@hah.gob.cl)"
                  value={customEmail}
                  onChange={(e) => setCustomEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#F5F5F7] dark:bg-[#242426] border border-transparent dark:border-white/[0.06] rounded-xl text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none transition-all"
                />
              </div>
            </div>
          </div>

          {/* Date Period */}
          <div className="bg-white dark:bg-[#161617] p-5 rounded-2xl border border-black/[0.08] dark:border-white/[0.10] space-y-3.5">
            <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xs flex items-center gap-2 pb-2.5 border-b border-black/[0.06] dark:border-white/[0.08]">
              <Calendar className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
              <span>Período del Informe</span>
            </h4>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {(
                [
                  { id: 'ALL', label: 'Histórico' },
                  { id: 'THIS_MONTH', label: 'Este Mes' },
                  { id: 'LAST_15', label: 'Últimos 15 días' },
                  { id: 'CUSTOM', label: 'Personalizado' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDateFilterMode(opt.id)}
                  className={`py-2 px-3 rounded-xl font-medium text-center cursor-pointer transition-colors ${
                    dateFilterMode === opt.id
                      ? 'bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F]'
                      : 'bg-[#F5F5F7] dark:bg-[#242426] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {dateFilterMode === 'CUSTOM' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <span className="text-[10px] text-[#6E6E73] dark:text-[#A1A1A6] block mb-1">Desde</span>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="w-full p-2 text-xs bg-[#F5F5F7] dark:bg-[#242426] text-[#1D1D1F] dark:text-[#F5F5F7] rounded-xl font-mono"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-[#6E6E73] dark:text-[#A1A1A6] block mb-1">Hasta</span>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="w-full p-2 text-xs bg-[#F5F5F7] dark:bg-[#242426] text-[#1D1D1F] dark:text-[#F5F5F7] rounded-xl font-mono"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="bg-white dark:bg-[#161617] p-5 rounded-2xl border border-black/[0.08] dark:border-white/[0.10] space-y-3.5">
            <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xs flex items-center gap-2 pb-2.5 border-b border-black/[0.06] dark:border-white/[0.08]">
              <FileText className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
              <span>Observaciones para Jefatura</span>
            </h4>

            <textarea
              rows={4}
              placeholder="Comentarios institucionales que se incluirán en el documento oficial..."
              value={reportNotes}
              onChange={(e) => setReportNotes(e.target.value)}
              className="w-full p-3 text-xs bg-[#F5F5F7] dark:bg-[#242426] border border-transparent dark:border-white/[0.06] rounded-xl text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none resize-none transition-all"
            />
          </div>
        </div>

        {/* 3. Summary Metrics Bar */}
        <div className="bg-[#1D1D1F] dark:bg-[#1C1C1E] dark:border dark:border-white/[0.12] text-white rounded-2xl p-5 grid grid-cols-2 md:grid-cols-4 gap-5 md:gap-0 md:divide-x md:divide-white/10">
          <div className="md:pr-5">
            <p className="text-xs text-white/60 dark:text-[#A1A1A6]">Total Recepciones</p>
            <p className="text-xl font-semibold text-white mt-1 tabular-nums">
              {stats.totalEntradas} <span className="text-xs font-normal text-white/60 dark:text-[#86868B]">lotes</span>
            </p>
          </div>

          <div className="md:px-5">
            <p className="text-xs text-white/60 dark:text-[#A1A1A6]">Volumen Recepcionado</p>
            <p className="text-xl font-semibold text-white mt-1 tabular-nums">
              {stats.totalCantidad.toLocaleString('es-CL')}{' '}
              <span className="text-xs font-normal text-white/60 dark:text-[#86868B]">unid/kg</span>
            </p>
          </div>

          <div className="md:px-5">
            <p className="text-xs text-white/60 dark:text-[#A1A1A6]">Monto Ejecutado</p>
            <p className="text-xl font-semibold text-white mt-1 tabular-nums">
              ${stats.totalMonto.toLocaleString('es-CL')}{' '}
              <span className="text-xs font-normal text-white/60 dark:text-[#86868B]">CLP</span>
            </p>
          </div>

          <div className="md:pl-5">
            <p className="text-xs text-white/60 dark:text-[#A1A1A6]">Próximos a Vencer</p>
            <p
              className={`text-xl font-semibold mt-1 tabular-nums ${
                stats.proximosVencer > 0 ? 'text-[#FF9F0A]' : 'text-white'
              }`}
            >
              {stats.proximosVencer} <span className="text-xs font-normal text-white/60 dark:text-[#86868B]">lotes</span>
            </p>
          </div>
        </div>

        {/* Quick Dispatch Strip */}
        <div className="flex flex-wrap items-center justify-between bg-white dark:bg-[#161617] p-5 rounded-2xl border border-black/[0.08] dark:border-white/[0.10] gap-3">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-[#0071E3] dark:text-[#2997FF] shrink-0" />
            <div>
              <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xs">
                Informe Oficial Listo para Despacho
              </h4>
              <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6]">
                Destinatarios: <span className="text-[#1D1D1F] dark:text-[#F5F5F7] font-medium">{activeRecipients.join(', ')}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyEmailText}
              className="bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium text-xs px-4 py-2 rounded-full flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {copiedText ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#30D158]" />
                  <span className="text-[#16A34A] dark:text-[#30D158]">Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Texto</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleExportCategoryXlsx}
              className="bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium text-xs px-4 py-2 rounded-full flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#30D158]" />
              <span>Exportar Excel</span>
            </button>

            <button
              type="button"
              onClick={handleOpenMailClient}
              className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs px-4 py-2 rounded-full flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Enviar Correo</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4. OFFICIAL PRINTABLE DOCUMENT (Dark mode on screen, crisp black-on-white paper on print) */}
      <div className="bg-white dark:bg-[#161617] print:bg-white p-6 sm:p-10 rounded-3xl border border-black/[0.08] dark:border-white/[0.10] space-y-6 print:border-none print:shadow-none print:p-0 print:rounded-none transition-colors">
        <div className="border-b-2 border-[#1D1D1F] dark:border-white/25 print:border-[#1D1D1F] pb-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-0.5">
              <h1 className="text-xl font-bold tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] uppercase">
                HAH Hospital Alto Hospicio
              </h1>
              <h2 className="text-xs font-semibold text-[#0071E3] dark:text-[#2997FF] print:text-[#0071E3] uppercase tracking-wider">
                Unidad de Alimentación y Nutrición
              </h2>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73]">
                Responsable: Arturo Gómez Echegoyen (Bodega Tránsito) · Inventario Estadístico
              </p>
            </div>

            <div className="text-left sm:text-right text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] space-y-0.5">
              <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] uppercase tracking-wider">
                Documento de Respaldo Oficial
              </p>
              <p className="tabular-nums">
                Emisión: {new Date().toLocaleDateString('es-CL')}{' '}
                {new Date().toLocaleTimeString('es-CL')}
              </p>
              <p className="font-mono text-[10px] text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] font-semibold">
                CÓD: {docCode}
              </p>
            </div>
          </div>

          <div className="bg-[#F5F5F7] dark:bg-[#1D1D1F] print:bg-[#F5F5F7] p-4 rounded-2xl text-xs grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <span className="text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] block text-[11px]">
                Categoría Reportada
              </span>
              <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] mt-0.5">
                {CATEGORY_OPTIONS.find((c) => c.key === selectedCategory)?.label}
              </p>
            </div>
            <div>
              <span className="text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] block text-[11px]">
                Período Evaluado
              </span>
              <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] mt-0.5">
                {dateBoundaries.label}
              </p>
            </div>
            <div>
              <span className="text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] block text-[11px]">
                Destinatarios
              </span>
              <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] mt-0.5 truncate">
                {activeRecipients.join(', ')}
              </p>
            </div>
          </div>
        </div>

        {/* Executive Summary */}
        <div className="bg-[#F5F5F7] dark:bg-[#1D1D1F] print:bg-[#F5F5F7] rounded-2xl p-5 text-xs space-y-3">
          <h3 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] uppercase tracking-wider text-[11px] flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-[#0071E3] dark:text-[#2997FF] print:text-[#0071E3]" />{' '}
            Resumen de Recepciones
          </h3>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-[#242426] print:bg-white p-3 rounded-xl border border-black/[0.06] dark:border-white/[0.08] print:border-black/[0.08]">
              <span className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] block">
                Entregas
              </span>
              <strong className="text-sm text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] tabular-nums">
                {stats.totalEntradas} lotes
              </strong>
            </div>
            <div className="bg-white dark:bg-[#242426] print:bg-white p-3 rounded-xl border border-black/[0.06] dark:border-white/[0.08] print:border-black/[0.08]">
              <span className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] block">
                Volumen
              </span>
              <strong className="text-sm text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] tabular-nums">
                {stats.totalCantidad.toLocaleString('es-CL')} unid/kg
              </strong>
            </div>
            <div className="bg-white dark:bg-[#242426] print:bg-white p-3 rounded-xl border border-black/[0.06] dark:border-white/[0.08] print:border-black/[0.08]">
              <span className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] block">
                Monto Invertido
              </span>
              <strong className="text-sm text-[#0071E3] dark:text-[#2997FF] print:text-[#0071E3] tabular-nums">
                ${stats.totalMonto.toLocaleString('es-CL')}
              </strong>
            </div>
            <div className="bg-white dark:bg-[#242426] print:bg-white p-3 rounded-xl border border-black/[0.06] dark:border-white/[0.08] print:border-black/[0.08]">
              <span className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] block">
                Por Vencer (15d)
              </span>
              <strong className="text-sm text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] tabular-nums">
                {stats.proximosVencer} lotes
              </strong>
            </div>
          </div>

          {reportNotes && (
            <div className="pt-3 border-t border-black/[0.08] dark:border-white/[0.08] print:border-black/[0.08]">
              <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] block">
                Observaciones de Jefatura:
              </span>
              <p className="text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] mt-0.5">
                {reportNotes}
              </p>
            </div>
          )}
        </div>

        {/* Printable Table */}
        <div className="overflow-x-auto border border-black/[0.1] dark:border-white/[0.10] print:border-black/[0.15] rounded-2xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#1D1D1F] dark:bg-[#242426] print:bg-[#1D1D1F] text-white uppercase text-[10px] font-semibold tracking-wider">
                <th className="p-3">Fecha</th>
                <th className="p-3">Producto / Alimento</th>
                <th className="p-3">Formato</th>
                <th className="p-3 text-center">Cant.</th>
                <th className="p-3">Recibido Por</th>
                <th className="p-3">Vencimiento</th>
                <th className="p-3 text-right">Unitario</th>
                <th className="p-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08] print:divide-black/[0.08]">
              {filteredItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="p-8 text-center text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73]"
                  >
                    No se encontraron registros para esta categoría o rango de fechas.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item, idx) => (
                  <tr
                    key={item.id}
                    className={
                      idx % 2 === 0
                        ? 'bg-white dark:bg-[#161617] print:bg-white'
                        : 'bg-[#F5F5F7]/60 dark:bg-[#1D1D1F]/70 print:bg-[#F5F5F7]/60'
                    }
                  >
                    <td className="p-3 font-mono text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] whitespace-nowrap tabular-nums">
                      {item.fecha}
                    </td>
                    <td className="p-3 font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F]">
                      {item.producto}
                      {item.observaciones && (
                        <span className="block text-[10px] text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] font-normal">
                          {item.observaciones}
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73]">
                      {item.unidadMedida}
                    </td>
                    <td className="p-3 text-center font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] tabular-nums">
                      {item.cantidad}
                    </td>
                    <td className="p-3 text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73]">
                      {item.quienRecibe}
                    </td>
                    <td className="p-3 text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] font-mono text-[11px] whitespace-nowrap tabular-nums">
                      {item.fechaVencimiento || '—'}
                    </td>
                    <td className="p-3 text-right text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73] font-mono tabular-nums">
                      ${(item.valorUnitario || 0).toLocaleString('es-CL')}
                    </td>
                    <td className="p-3 text-right font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] font-mono tabular-nums">
                      ${(item.valorTotal || 0).toLocaleString('es-CL')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredItems.length > 0 && (
              <tfoot>
                <tr className="bg-[#F5F5F7] dark:bg-[#1D1D1F] print:bg-[#F5F5F7] font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F] text-xs border-t-2 border-[#1D1D1F] dark:border-white/25 print:border-[#1D1D1F]">
                  <td colSpan={3} className="p-3 uppercase">
                    Total Categoría ({filteredItems.length} lotes)
                  </td>
                  <td className="p-3 text-center tabular-nums">
                    {stats.totalCantidad.toLocaleString('es-CL')}
                  </td>
                  <td colSpan={3} className="p-3 text-right uppercase">
                    Monto Total:
                  </td>
                  <td className="p-3 text-right font-bold text-[#0071E3] dark:text-[#2997FF] print:text-[#0071E3] font-mono text-sm tabular-nums">
                    ${stats.totalMonto.toLocaleString('es-CL')} CLP
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Signatures */}
        <div className="pt-10 border-t border-black/[0.08] dark:border-white/[0.10] print:border-black/[0.12] grid grid-cols-2 gap-8 text-center text-xs">
          <div className="space-y-12">
            <div className="border-b border-black/30 dark:border-white/25 print:border-black/30 w-3/4 mx-auto" />
            <div>
              <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F]">
                JEFATURA UNIDAD DE ALIMENTACIÓN
              </p>
              <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73]">
                Hospital Alto Hospicio
              </p>
            </div>
          </div>

          <div className="space-y-12">
            <div className="border-b border-black/30 dark:border-white/25 print:border-black/30 w-3/4 mx-auto" />
            <div>
              <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] print:text-[#1D1D1F]">
                ARTURO GÓMEZ ECHEGOYEN
              </p>
              <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] print:text-[#6E6E73]">
                Responsable Bodega Tránsito · HAH
              </p>
            </div>
          </div>
        </div>

        <div className="text-[10px] text-[#86868B] print:text-[#6E6E73] text-center pt-4 border-t border-black/[0.06] dark:border-white/[0.08] print:border-black/[0.08]">
          Sistema de Inventario Estadístico Unidad Alimentación HAH · Hospital Alto Hospicio
        </div>
      </div>

      {/* PRINT & PDF MODAL */}
      {showPrintModal && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.12] rounded-3xl max-w-lg w-full text-[#1D1D1F] dark:text-[#F5F5F7] shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-black/[0.08] dark:border-white/[0.10] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] rounded-2xl flex items-center justify-center">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-[#1D1D1F] dark:text-[#F5F5F7] tracking-[-0.02em]">
                    Impresión y Exportación PDF
                  </h3>
                  <p className="text-[#6E6E73] dark:text-[#A1A1A6] text-xs">
                    Unidad de Alimentación · HAH
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="p-2 rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="bg-[#F0FDF4] dark:bg-[#30D158]/10 border border-[#BBF7D0] dark:border-[#30D158]/30 p-3.5 rounded-2xl flex items-start gap-3">
                <Check className="w-4 h-4 text-[#16A34A] dark:text-[#30D158] shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-semibold text-[#166534] dark:text-[#30D158]">
                    PDF Oficial Generado
                  </h4>
                  <p className="text-[#166534]/80 dark:text-[#A1A1A6] text-[11px] mt-0.5">
                    Se inició la descarga de{' '}
                    <span className="font-mono font-semibold text-[#166534] dark:text-[#F5F5F7]">
                      RESPALDO_INVENTARIO_HAH.pdf
                    </span>
                    .
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() =>
                    generateReportPDF(
                      filteredItems,
                      selectedCategory,
                      dateBoundaries.label,
                      activeRecipients,
                      reportNotes
                    )
                  }
                  className="w-full bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium p-3.5 rounded-2xl flex items-center justify-between transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Download className="w-4 h-4" />
                    <span>Descargar PDF nuevamente</span>
                  </div>
                  <ChevronRight className="w-4 h-4 opacity-70" />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    openPrintableWindow(
                      filteredItems,
                      selectedCategory,
                      dateBoundaries.label,
                      activeRecipients,
                      reportNotes
                    )
                  }
                  className="w-full bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium p-3.5 rounded-2xl flex items-center justify-between transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Printer className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
                    <span>Abrir vista imprimible</span>
                  </div>
                  <ExternalLink className="w-4 h-4 text-[#86868B]" />
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="w-full bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium p-3.5 rounded-2xl flex items-center gap-2.5 transition-colors cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-[#6E6E73] dark:text-[#A1A1A6]" />
                  <span>Imprimir vista actual</span>
                </button>
              </div>
            </div>

            <div className="p-4 bg-[#F5F5F7] dark:bg-[#161617] border-t border-black/[0.06] dark:border-white/[0.08] text-right">
              <button
                type="button"
                onClick={() => setShowPrintModal(false)}
                className="bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white text-white dark:text-[#1D1D1F] font-medium px-5 py-2 rounded-full text-xs transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EMAIL DISPATCHER MODAL */}
      {showEmailModal && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#1C1C1E] border border-black/[0.08] dark:border-white/[0.12] rounded-3xl max-w-xl w-full text-[#1D1D1F] dark:text-[#F5F5F7] shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-black/[0.08] dark:border-white/[0.10] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] rounded-2xl flex items-center justify-center">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-[#1D1D1F] dark:text-[#F5F5F7] tracking-[-0.02em]">
                    Despacho de Correo Institucional
                  </h3>
                  <p className="text-[#6E6E73] dark:text-[#A1A1A6] text-xs font-mono truncate max-w-xs">
                    {activeRecipients.join(', ')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="p-2 rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <p className="text-[#6E6E73] dark:text-[#A1A1A6]">
                Elige tu plataforma de correo o copia el contenido listo para pegar:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <a
                  href={`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
                    activeRecipients.join(',')
                  )}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBodyText)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white text-white dark:text-[#1D1D1F] font-medium p-3.5 rounded-2xl flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4" />
                    <span>Gmail Web</span>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 opacity-75" />
                </a>

                <a
                  href="https://owa.hah.gob.cl/owa/#path=/mail/inbox"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    navigator.clipboard.writeText(emailBodyText);
                    setCopiedText(true);
                  }}
                  className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium p-3.5 rounded-2xl flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4" />
                    <div className="text-left">
                      <span className="block">Correo Web HAH (OWA)</span>
                      <span className="text-[10px] text-white/75 font-mono">owa.hah.gob.cl</span>
                    </div>
                  </div>
                  <ExternalLink className="w-3.5 h-3.5 opacity-75" />
                </a>
              </div>

              <div className="flex gap-2">
                <a
                  href={`mailto:${encodeURIComponent(activeRecipients.join(','))}?subject=${encodeURIComponent(
                    emailSubject
                  )}&body=${encodeURIComponent(emailBodyText)}`}
                  className="flex-1 bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium p-3 rounded-2xl flex items-center justify-center gap-2 transition-colors"
                >
                  <Mail className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
                  <span>App de Correo Predeterminada</span>
                </a>

                <button
                  type="button"
                  onClick={handleCopyEmailText}
                  className="bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium px-4 py-3 rounded-2xl flex items-center gap-2 transition-colors cursor-pointer"
                >
                  {copiedText ? (
                    <>
                      <Check className="w-4 h-4 text-[#16A34A] dark:text-[#30D158]" />
                      <span className="text-[#16A34A] dark:text-[#30D158]">Copiado</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-1.5 pt-1">
                <label className="text-[11px] font-medium text-[#6E6E73] dark:text-[#A1A1A6] block">
                  Vista previa del mensaje
                </label>
                <div className="bg-[#F5F5F7] dark:bg-[#242426] p-4 rounded-2xl font-mono text-[11px] text-[#1D1D1F] dark:text-[#F5F5F7] space-y-2 max-h-48 overflow-y-auto">
                  <div className="font-semibold border-b border-black/[0.08] dark:border-white/[0.10] pb-2">
                    Asunto: {emailSubject}
                  </div>
                  <pre className="whitespace-pre-wrap font-mono text-[10.5px] text-[#6E6E73] dark:text-[#A1A1A6] leading-relaxed">
                    {emailBodyText}
                  </pre>
                </div>
              </div>
            </div>

            <div className="p-4 bg-[#F5F5F7] dark:bg-[#161617] border-t border-black/[0.06] dark:border-white/[0.08] text-right">
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white text-white dark:text-[#1D1D1F] font-medium px-5 py-2 rounded-full text-xs transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
