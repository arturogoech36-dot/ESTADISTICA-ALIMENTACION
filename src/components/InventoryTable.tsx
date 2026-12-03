import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  FileSpreadsheet,
  Package,
  X,
  Check,
  AlertTriangle,
  FileCheck,
} from 'lucide-react';
import { InventoryItem, InventoryFilter, DocumentType } from '../types';
import { MASTER_CATALOG } from '../data/masterCatalog';

interface InventoryTableProps {
  inventory: InventoryItem[];
  onAddItem: (item: Omit<InventoryItem, 'id'>) => void;
  onUpdateItem: (id: string, updated: Partial<InventoryItem>) => void;
  onDeleteItem: (id: string) => void;
  onExportExcel: (filteredItems: InventoryItem[]) => void;
  onClearAll?: () => void;
  onNavigateToOrders?: () => void;
}

export const InventoryTable: React.FC<InventoryTableProps> = ({
  inventory,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onExportExcel,
  onClearAll,
  onNavigateToOrders,
}) => {
  // Filter state
  const [filter, setFilter] = useState<InventoryFilter>({
    searchQuery: '',
    producto: '',
    tipoDocumento: 'TODOS',
    numeroOrdenCompra: '',
    quienRecibe: '',
    fechaInicio: '',
    fechaFin: '',
  });

  // Modal State for Manual Entry / Editing
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);

  // In-app Delete Confirmation Modal State
  const [itemToDelete, setItemToDelete] = useState<InventoryItem | null>(null);
  const [showClearConfirmModal, setShowClearConfirmModal] = useState<boolean>(false);

  // Inline Quick-Edit for Observations
  const [editingObsId, setEditingObsId] = useState<string | null>(null);
  const [tempObsValue, setTempObsValue] = useState<string>('');

  // Form State inside Modal
  const [formData, setFormData] = useState({
    fecha: new Date().toISOString().split('T')[0],
    tipoDocumento: 'FACTURA' as DocumentType,
    numeroDocumento: '',
    numeroOrdenCompra: '',
    proveedor: '',
    producto: '',
    unidadMedida: 'kilogramo',
    cantidad: 1,
    quienRecibe: 'Arturo Gómez Echegoyen (Bodega Tránsito)',
    fechaVencimiento: '',
    valorUnitario: 0,
    porcentajeIva: 19,
    valorTotal: 0,
    observaciones: '',
  });

  // Hoja 1 ONLY contains Facturas y Guías de Despacho (Recepción física)
  const hoja1Items = useMemo(() => {
    return inventory.filter((item) => item.tipoDocumento !== 'ORDEN_COMPRA');
  }, [inventory]);

  const uniqueProductsList = useMemo(() => {
    const set = new Set<string>();
    hoja1Items.forEach((item) => set.add(item.producto));
    MASTER_CATALOG.forEach((item) => set.add(item.producto));
    return Array.from(set).sort();
  }, [hoja1Items]);

  const uniqueReceivers = useMemo(() => {
    const set = new Set<string>();
    hoja1Items.forEach((item) => {
      if (item.quienRecibe) set.add(item.quienRecibe);
    });
    return Array.from(set).sort();
  }, [hoja1Items]);

  const uniquePurchaseOrders = useMemo(() => {
    const set = new Set<string>();
    inventory.forEach((item) => {
      if (item.numeroOrdenCompra && item.numeroOrdenCompra.trim()) {
        set.add(item.numeroOrdenCompra.trim());
      }
      if (item.tipoDocumento === 'ORDEN_COMPRA' && item.numeroDocumento) {
        set.add(item.numeroDocumento.trim());
      }
    });
    return Array.from(set).sort();
  }, [inventory]);

  // Filter Application on Hoja 1 items
  const filteredInventory = useMemo(() => {
    return hoja1Items.filter((item) => {
      if (filter.searchQuery.trim() !== '') {
        const q = filter.searchQuery.toLowerCase();
        const matchesSearch =
          item.producto.toLowerCase().includes(q) ||
          item.proveedor.toLowerCase().includes(q) ||
          item.numeroDocumento.toLowerCase().includes(q) ||
          (item.numeroOrdenCompra && item.numeroOrdenCompra.toLowerCase().includes(q)) ||
          item.quienRecibe.toLowerCase().includes(q) ||
          item.observaciones.toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }

      if (filter.producto.trim() !== '') {
        if (item.producto.toLowerCase() !== filter.producto.toLowerCase()) {
          return false;
        }
      }

      if (filter.tipoDocumento !== 'TODOS') {
        if (item.tipoDocumento !== filter.tipoDocumento) return false;
      }

      if (filter.numeroOrdenCompra && filter.numeroOrdenCompra.trim() !== '') {
        const ocTarget = filter.numeroOrdenCompra.trim().toLowerCase();
        const itemOC = (item.numeroOrdenCompra || '').toLowerCase();
        if (!itemOC.includes(ocTarget)) return false;
      }

      if (filter.quienRecibe.trim() !== '') {
        if (item.quienRecibe.toLowerCase() !== filter.quienRecibe.toLowerCase()) {
          return false;
        }
      }

      if (filter.fechaInicio !== '') {
        if (item.fecha < filter.fechaInicio) return false;
      }

      if (filter.fechaFin !== '') {
        if (item.fecha > filter.fechaFin) return false;
      }

      return true;
    });
  }, [hoja1Items, filter]);

  const totalCantidadFiltrada = useMemo(
    () => filteredInventory.reduce((acc, item) => acc + (item.cantidad || 0), 0),
    [filteredInventory]
  );

  const totalMontoFiltrado = useMemo(
    () => filteredInventory.reduce((acc, item) => acc + (item.valorTotal || 0), 0),
    [filteredInventory]
  );

  const resetFilters = () => {
    setFilter({
      searchQuery: '',
      producto: '',
      tipoDocumento: 'TODOS',
      numeroOrdenCompra: '',
      quienRecibe: '',
      fechaInicio: '',
      fechaFin: '',
    });
  };

  const startEditingObs = (item: InventoryItem) => {
    setEditingObsId(item.id);
    setTempObsValue(item.observaciones || '');
  };

  const saveInlineObs = (id: string) => {
    onUpdateItem(id, { observaciones: tempObsValue.trim() });
    setEditingObsId(null);
  };

  const cancelInlineObs = () => {
    setEditingObsId(null);
  };

  const handleOpenAddModal = () => {
    setEditingItem(null);
    setFormData({
      fecha: new Date().toISOString().split('T')[0],
      tipoDocumento: 'FACTURA',
      numeroDocumento: `DOC-${Math.floor(1000 + Math.random() * 9000)}`,
      numeroOrdenCompra: '',
      proveedor: 'Vix Spa',
      producto: '',
      unidadMedida: 'kilogramo',
      cantidad: 1,
      quienRecibe: 'Arturo Gómez Echegoyen (Bodega Tránsito)',
      fechaVencimiento: '',
      valorUnitario: 0,
      porcentajeIva: 19,
      valorTotal: 0,
      observaciones: '',
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (item: InventoryItem) => {
    setEditingItem(item);
    setFormData({
      fecha: item.fecha,
      tipoDocumento: item.tipoDocumento,
      numeroDocumento: item.numeroDocumento,
      numeroOrdenCompra: item.numeroOrdenCompra || '',
      proveedor: item.proveedor,
      producto: item.producto,
      unidadMedida: item.unidadMedida,
      cantidad: item.cantidad,
      quienRecibe: item.quienRecibe,
      fechaVencimiento: item.fechaVencimiento || '',
      valorUnitario: item.valorUnitario,
      porcentajeIva: item.porcentajeIva,
      valorTotal: item.valorTotal,
      observaciones: item.observaciones,
    });
    setIsModalOpen(true);
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();

    const cant = Number(formData.cantidad) || 0;
    const unit = Number(formData.valorUnitario) || 0;
    const iva = Number(formData.porcentajeIva) || 0;
    const total =
      formData.valorTotal !== undefined && Number(formData.valorTotal) > 0
        ? Number(formData.valorTotal)
        : Math.round(cant * unit);
    const oc =
      formData.numeroOrdenCompra?.trim() ||
      (formData.tipoDocumento === 'ORDEN_COMPRA' ? formData.numeroDocumento : undefined);

    if (editingItem) {
      onUpdateItem(editingItem.id, {
        ...formData,
        numeroOrdenCompra: oc,
        cantidad: cant,
        valorUnitario: unit,
        porcentajeIva: iva,
        valorTotal: total,
      });
    } else {
      onAddItem({
        ...formData,
        numeroOrdenCompra: oc,
        cantidad: cant,
        valorUnitario: unit,
        porcentajeIva: iva,
        valorTotal: total,
        creadoEn: new Date().toISOString(),
      });
    }

    setIsModalOpen(false);
  };

  const inputBase =
    'w-full bg-[#F5F5F7] dark:bg-[#242426] border border-transparent dark:border-white/[0.06] rounded-xl px-3 py-2 text-xs text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/20 dark:focus:ring-[#2997FF]/25 transition-all';

  return (
    <div className="space-y-6">
      {/* Header & Filter Panel */}
      <div className="bg-white dark:bg-[#161617] rounded-3xl p-6 sm:p-7 border border-black/[0.08] dark:border-white/[0.10] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-black/[0.08] dark:border-white/[0.10]">
          <div>
            <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
              Hoja 1 · Recepción Física en Bodega
            </p>
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7] leading-tight">
              Facturas y Guías de Despacho
            </h2>
            <p className="text-sm text-[#6E6E73] dark:text-[#A1A1A6] mt-1">
              Al vincular una recepción con una Orden de Compra, el saldo se descuenta automáticamente en Hoja 2.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onNavigateToOrders && (
              <button
                type="button"
                onClick={onNavigateToOrders}
                className="px-3.5 py-2 rounded-full bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <FileCheck className="w-3.5 h-3.5 text-[#0071E3] dark:text-[#2997FF]" />
                <span>Ver Órdenes OC</span>
              </button>
            )}

            {onClearAll && inventory.length > 0 && (
              <button
                type="button"
                onClick={() => setShowClearConfirmModal(true)}
                className="px-3.5 py-2 rounded-full bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#FEE2E2] dark:hover:bg-[#FF453A]/20 text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#D70015] dark:hover:text-[#FF453A] font-medium text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                title="Vaciar inventario para ingresar datos limpios"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Vaciar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onExportExcel(filteredInventory)}
              className="px-3.5 py-2 rounded-full bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#16A34A] dark:text-[#30D158]" />
              <span>Exportar ({filteredInventory.length})</span>
            </button>

            <button
              type="button"
              onClick={handleOpenAddModal}
              className="px-4 py-2 rounded-full bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ingreso Manual</span>
            </button>
          </div>
        </div>

        {/* Filter Controls Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
          <div className="lg:col-span-2">
            <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">
              Alimento o Producto
            </label>
            <select
              value={filter.producto}
              onChange={(e) => setFilter({ ...filter, producto: e.target.value })}
              className={`${inputBase} cursor-pointer font-medium`}
            >
              <option value="">Todos los alimentos</option>
              {uniqueProductsList.map((prod, idx) => (
                <option key={idx} value={prod}>
                  {prod}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">
              Orden de Compra
            </label>
            <input
              type="text"
              placeholder="N° OC..."
              list="filter-oc-list"
              value={filter.numeroOrdenCompra || ''}
              onChange={(e) => setFilter({ ...filter, numeroOrdenCompra: e.target.value })}
              className={`${inputBase} font-mono`}
            />
            <datalist id="filter-oc-list">
              {uniquePurchaseOrders.map((oc, idx) => (
                <option key={idx} value={oc} />
              ))}
            </datalist>
          </div>

          <div>
            <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">Documento</label>
            <select
              value={filter.tipoDocumento}
              onChange={(e) =>
                setFilter({ ...filter, tipoDocumento: e.target.value as DocumentType | 'TODOS' })
              }
              className={`${inputBase} cursor-pointer font-medium`}
            >
              <option value="TODOS">Todos</option>
              <option value="FACTURA">Factura</option>
              <option value="GUIA">Guía de Despacho</option>
            </select>
          </div>

          <div>
            <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">Quién Recibe</label>
            <select
              value={filter.quienRecibe}
              onChange={(e) => setFilter({ ...filter, quienRecibe: e.target.value })}
              className={`${inputBase} cursor-pointer font-medium`}
            >
              <option value="">Todos</option>
              {uniqueReceivers.map((rec, idx) => (
                <option key={idx} value={rec}>
                  {rec}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">Fecha Desde</label>
            <input
              type="date"
              value={filter.fechaInicio}
              onChange={(e) => setFilter({ ...filter, fechaInicio: e.target.value })}
              className={`${inputBase} font-mono`}
            />
          </div>
        </div>

        {/* Search Bar & Reset */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
          <div className="relative w-full sm:max-w-md">
            <Search className="w-4 h-4 text-[#86868B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar alimento, proveedor, folio, OC o nota..."
              value={filter.searchQuery}
              onChange={(e) => setFilter({ ...filter, searchQuery: e.target.value })}
              className="w-full pl-10 pr-4 py-2.5 text-xs bg-[#F5F5F7] dark:bg-[#242426] border border-transparent dark:border-white/[0.06] rounded-xl text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/20 dark:focus:ring-[#2997FF]/25 transition-all"
            />
          </div>

          <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end">
            <span className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] tabular-nums">
              Mostrando <strong className="text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold">{filteredInventory.length}</strong> de{' '}
              {hoja1Items.length} registros
            </span>

            <button
              type="button"
              onClick={resetFilters}
              className="text-xs text-[#0071E3] dark:text-[#2997FF] hover:text-[#0077ED] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Restablecer</span>
            </button>
          </div>
        </div>
      </div>

      {/* High-Contrast Apple Selection Summary Bar */}
      <div className="bg-[#1D1D1F] dark:bg-[#1C1C1E] dark:border dark:border-white/[0.12] text-white rounded-2xl px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-baseline gap-2.5">
          <span className="text-white/65 dark:text-[#A1A1A6] font-medium">Unidades seleccionadas</span>
          <span className="font-semibold text-white text-lg tracking-[-0.02em] tabular-nums">
            {totalCantidadFiltrada.toLocaleString('es-CL')}
          </span>
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className="text-white/65 dark:text-[#A1A1A6] font-medium">Inversión filtrada</span>
          <span className="font-semibold text-white text-lg tracking-[-0.02em] tabular-nums">
            ${totalMontoFiltrado.toLocaleString('es-CL')} <span className="text-xs font-normal text-white/60 dark:text-[#86868B]">CLP</span>
          </span>
        </div>
      </div>

      {/* Primary Inventory Data Table */}
      <div className="bg-white dark:bg-[#161617] rounded-3xl border border-black/[0.08] dark:border-white/[0.10] overflow-hidden w-full">
        <div className="overflow-x-auto scroll-smooth">
          <table className="w-full text-left text-xs table-auto">
            <thead className="bg-[#F5F5F7] dark:bg-[#1D1D1F] text-[#6E6E73] dark:text-[#A1A1A6] font-semibold border-b border-black/[0.08] dark:border-white/[0.10] text-[10.5px] uppercase tracking-wider">
              <tr>
                <th className="px-3.5 py-3.5 w-[92px] whitespace-nowrap">Fecha</th>
                <th className="px-3 py-3.5 w-[110px] whitespace-nowrap">Documento</th>
                <th className="px-3 py-3.5 w-[125px] whitespace-nowrap">Orden Compra</th>
                <th className="px-3 py-3.5 min-w-[170px]">Producto / Alimento</th>
                <th className="px-2.5 py-3.5 w-[65px] text-center whitespace-nowrap">Unidad</th>
                <th className="px-3 py-3.5 w-[75px] text-right whitespace-nowrap">Cant.</th>
                <th className="px-3 py-3.5 w-[130px] whitespace-nowrap">Quién Recibe</th>
                <th className="px-2.5 py-3.5 w-[95px] text-center whitespace-nowrap">Vencimiento</th>
                <th className="px-3 py-3.5 w-[90px] text-right whitespace-nowrap">Unitario</th>
                <th className="px-2 py-3.5 w-[50px] text-center whitespace-nowrap">IVA</th>
                <th className="px-3 py-3.5 w-[105px] text-right whitespace-nowrap">Total</th>
                <th className="px-3 py-3.5 min-w-[120px] max-w-[190px]">Observaciones</th>
                <th className="px-3 py-3.5 w-[68px] text-center whitespace-nowrap">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08] bg-white dark:bg-[#161617] text-[12px]">
              {filteredInventory.length === 0 ? (
                <tr>
                  <td colSpan={13} className="p-16 text-center text-[#6E6E73] dark:text-[#A1A1A6]">
                    <Package className="w-10 h-10 mx-auto stroke-[1.25] mb-3 text-[#86868B]" />
                    <p className="text-sm font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">No se encontraron registros</p>
                    <p className="text-xs mt-1 text-[#6E6E73] dark:text-[#86868B]">
                      Agrega un registro mediante &quot;Ingreso Manual&quot; o escanea un documento con &quot;Escáner IA&quot;.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredInventory.map((item) => (
                  <tr key={item.id} className="hover:bg-[#F5F5F7]/70 dark:hover:bg-white/[0.04] transition-colors">
                    {/* Fecha */}
                    <td className="px-3.5 py-3 font-mono text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] whitespace-nowrap tabular-nums">
                      {item.fecha}
                    </td>

                    {/* Tipo y Folio */}
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="flex flex-col">
                        <span
                          className={`text-[10px] font-semibold tracking-wide ${
                            item.tipoDocumento === 'FACTURA'
                              ? 'text-[#0071E3] dark:text-[#2997FF]'
                              : item.tipoDocumento === 'GUIA'
                              ? 'text-[#B45309] dark:text-[#FF9F0A]'
                              : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                          }`}
                        >
                          {item.tipoDocumento === 'GUIA'
                            ? 'GUÍA'
                            : item.tipoDocumento === 'ORDEN_COMPRA'
                            ? 'O. COMPRA'
                            : 'FACTURA'}
                        </span>
                        <span className="text-[11.5px] text-[#1D1D1F] dark:text-[#F5F5F7] font-mono font-medium tabular-nums">
                          {item.numeroDocumento}
                        </span>
                      </div>
                    </td>

                    {/* Orden de Compra */}
                    <td className="px-3 py-3 whitespace-nowrap">
                      {item.numeroOrdenCompra ? (
                        <span
                          className="text-[11px] font-mono font-medium text-[#1D1D1F] dark:text-[#F5F5F7] block truncate max-w-[115px]"
                          title={item.numeroOrdenCompra}
                        >
                          {item.numeroOrdenCompra}
                        </span>
                      ) : item.tipoDocumento === 'ORDEN_COMPRA' ? (
                        <span className="text-[11px] font-mono font-medium text-[#1D1D1F] dark:text-[#F5F5F7] block truncate max-w-[115px]">
                          {item.numeroDocumento}
                        </span>
                      ) : (
                        <span className="text-[#86868B]">—</span>
                      )}
                    </td>

                    {/* Producto / Proveedor */}
                    <td className="px-3 py-3">
                      <div
                        className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] line-clamp-2 leading-snug"
                        title={item.producto}
                      >
                        {item.producto}
                      </div>
                      {item.proveedor && (
                        <div
                          className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] truncate max-w-[230px] mt-0.5"
                          title={item.proveedor}
                        >
                          {item.proveedor}
                        </div>
                      )}
                    </td>

                    {/* Unidad */}
                    <td className="px-2.5 py-3 text-center text-[#6E6E73] dark:text-[#A1A1A6] text-[11px] whitespace-nowrap">
                      {item.unidadMedida}
                    </td>

                    {/* Cantidad */}
                    <td className="px-3 py-3 text-right whitespace-nowrap font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">
                      {item.cantidad ? item.cantidad.toLocaleString('es-CL') : '0'}
                    </td>

                    {/* Quien Recibe */}
                    <td className="px-3 py-3 text-[#6E6E73] dark:text-[#A1A1A6] text-[11px]" title={item.quienRecibe}>
                      <div className="truncate max-w-[130px]">{item.quienRecibe}</div>
                    </td>

                    {/* Vencimiento */}
                    <td className="px-2.5 py-3 text-center whitespace-nowrap font-mono text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] tabular-nums">
                      {item.fechaVencimiento || '—'}
                    </td>

                    {/* Valor Unitario */}
                    <td className="px-3 py-3 text-right text-[#6E6E73] dark:text-[#A1A1A6] whitespace-nowrap text-[11.5px] tabular-nums">
                      ${item.valorUnitario.toLocaleString('es-CL')}
                    </td>

                    {/* % IVA */}
                    <td className="px-2 py-3 text-center text-[#86868B] whitespace-nowrap text-[11px] tabular-nums">
                      {item.porcentajeIva}%
                    </td>

                    {/* Valor Total */}
                    <td className="px-3 py-3 text-right font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap text-[12px] tabular-nums">
                      ${item.valorTotal.toLocaleString('es-CL')}
                    </td>

                    {/* Observaciones Inline */}
                    {editingObsId === item.id ? (
                      <td className="p-2 min-w-[150px]">
                        <div className="flex items-center gap-1 bg-[#F5F5F7] dark:bg-[#242426] p-1 rounded-xl border border-[#0071E3]/40 dark:border-[#2997FF]/50">
                          <input
                            type="text"
                            autoFocus
                            value={tempObsValue}
                            onChange={(e) => setTempObsValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveInlineObs(item.id);
                              if (e.key === 'Escape') cancelInlineObs();
                            }}
                            placeholder="Nota..."
                            className="w-full text-xs bg-white dark:bg-[#161617] px-2 py-1 rounded-lg focus:outline-none text-[#1D1D1F] dark:text-[#F5F5F7]"
                          />
                          <button
                            type="button"
                            onClick={() => saveInlineObs(item.id)}
                            className="p-1 bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white text-white dark:text-[#1D1D1F] rounded-lg transition-colors cursor-pointer shrink-0"
                            title="Guardar"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={cancelInlineObs}
                            className="p-1 bg-white dark:bg-[#2C2C2E] hover:bg-[#E8E8ED] dark:hover:bg-[#3A3A3C] text-[#6E6E73] dark:text-[#A1A1A6] rounded-lg transition-colors cursor-pointer shrink-0"
                            title="Cancelar"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    ) : (
                      <td
                        className="px-3 py-3 text-[#6E6E73] dark:text-[#A1A1A6] max-w-[190px] cursor-pointer hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors"
                        title="Haz clic para editar la observación"
                        onClick={() => startEditingObs(item)}
                      >
                        <span
                          className={`text-[11.5px] block truncate ${
                            item.observaciones ? 'text-[#6E6E73] dark:text-[#A1A1A6]' : 'text-[#86868B]/60'
                          }`}
                        >
                          {item.observaciones || 'Añadir nota'}
                        </span>
                      </td>
                    )}

                    {/* Acciones */}
                    <td className="px-3 py-3 text-center whitespace-nowrap">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(item)}
                          className="p-1.5 text-[#86868B] hover:text-[#0071E3] dark:hover:text-[#2997FF] hover:bg-[#0071E3]/10 dark:hover:bg-[#2997FF]/15 rounded-lg transition-colors cursor-pointer"
                          title="Editar registro"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setItemToDelete(item)}
                          className="p-1.5 text-[#86868B] hover:text-[#D70015] dark:hover:text-[#FF453A] hover:bg-[#D70015]/10 dark:hover:bg-[#FF453A]/15 rounded-lg transition-colors cursor-pointer"
                          title="Eliminar registro"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Delete Item Confirmation Modal */}
      {itemToDelete && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#1C1C1E] rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-black/[0.08] dark:border-white/[0.12] space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-[#FEE2E2] dark:bg-[#FF453A]/20 text-[#D70015] dark:text-[#FF453A] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] text-base tracking-[-0.02em]">
                  ¿Eliminar este registro?
                </h3>
                <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-1.5 leading-relaxed">
                  Eliminarás <strong className="text-[#1D1D1F] dark:text-[#F5F5F7]">&quot;{itemToDelete.producto}&quot;</strong> ({itemToDelete.cantidad} {itemToDelete.unidadMedida}) del documento{' '}
                  <span className="font-mono font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">{itemToDelete.numeroDocumento}</span>.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/[0.08] dark:border-white/[0.10]">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                className="px-4 py-2 rounded-full text-[#1D1D1F] dark:text-[#F5F5F7] bg-[#F5F5F7] dark:bg-[#2C2C2E] hover:bg-[#E8E8ED] dark:hover:bg-[#3A3A3C] font-medium cursor-pointer text-xs transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteItem(itemToDelete.id);
                  setItemToDelete(null);
                }}
                className="bg-[#D70015] hover:bg-[#B80012] text-white font-medium text-xs px-4 py-2 rounded-full cursor-pointer transition-colors"
              >
                Eliminar Registro
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Confirmation Modal */}
      {showClearConfirmModal && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#1C1C1E] rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-black/[0.08] dark:border-white/[0.12] space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-[#FEE2E2] dark:bg-[#FF453A]/20 text-[#D70015] dark:text-[#FF453A] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1">
                <h3 className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] text-base tracking-[-0.02em]">
                  ¿Vaciar todos los registros?
                </h3>
                <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-1.5 leading-relaxed">
                  Se eliminarán los registros actuales para comenzar con una base limpia de datos de la Unidad de Alimentación HAH.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-black/[0.08] dark:border-white/[0.10]">
              <button
                type="button"
                onClick={() => setShowClearConfirmModal(false)}
                className="px-4 py-2 rounded-full text-[#1D1D1F] dark:text-[#F5F5F7] bg-[#F5F5F7] dark:bg-[#2C2C2E] hover:bg-[#E8E8ED] dark:hover:bg-[#3A3A3C] font-medium cursor-pointer text-xs transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onClearAll) onClearAll();
                  setShowClearConfirmModal(false);
                }}
                className="bg-[#D70015] hover:bg-[#B80012] text-white font-medium text-xs px-4 py-2 rounded-full cursor-pointer transition-colors"
              >
                Vaciar Todo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Record Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#1C1C1E] rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-black/[0.08] dark:border-white/[0.12] max-h-[90vh] overflow-y-auto space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-black/[0.08] dark:border-white/[0.10]">
              <div>
                <h3 className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] text-lg tracking-[-0.02em]">
                  {editingItem ? 'Editar Registro de Alimento' : 'Nuevo Registro de Alimento'}
                </h3>
                <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5">
                  Completa los campos del documento de recepción física
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-2 rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] hover:bg-[#E8E8ED] dark:hover:bg-[#3A3A3C] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">Fecha de Recepción</label>
                  <input
                    type="date"
                    required
                    value={formData.fecha}
                    onChange={(e) => setFormData({ ...formData, fecha: e.target.value })}
                    className={`${inputBase} py-2.5 font-mono`}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">Tipo de Documento</label>
                  <select
                    value={formData.tipoDocumento}
                    onChange={(e) =>
                      setFormData({ ...formData, tipoDocumento: e.target.value as DocumentType })
                    }
                    className={`${inputBase} py-2.5 cursor-pointer font-medium`}
                  >
                    <option value="FACTURA">Factura</option>
                    <option value="GUIA">Guía de Despacho</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">N° Folio Documento</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: 10423 o FAC-882"
                    value={formData.numeroDocumento}
                    onChange={(e) => setFormData({ ...formData, numeroDocumento: e.target.value })}
                    className={`${inputBase} py-2.5 font-mono`}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">
                    N° Orden de Compra a Vincular
                  </label>
                  <input
                    type="text"
                    list="modal-oc-suggestions"
                    value={formData.numeroOrdenCompra}
                    onChange={(e) => setFormData({ ...formData, numeroOrdenCompra: e.target.value })}
                    placeholder="Selecciona o escribe N° OC..."
                    className={`${inputBase} py-2.5 font-mono text-[#0071E3] dark:text-[#2997FF] font-medium`}
                  />
                  <datalist id="modal-oc-suggestions">
                    {uniquePurchaseOrders.map((oc, idx) => (
                      <option key={idx} value={oc}>
                        {oc}
                      </option>
                    ))}
                  </datalist>
                  <p className="text-[11px] text-[#86868B] mt-1">
                    Rebaja automáticamente el saldo en Hoja 2.
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">Proveedor / Emisor</label>
                  <input
                    type="text"
                    required
                    placeholder="Ej: Vix Spa, Agrosuper, Soprole, Carozzi..."
                    value={formData.proveedor}
                    onChange={(e) => setFormData({ ...formData, proveedor: e.target.value })}
                    className={`${inputBase} py-2.5`}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">
                    Producto o Alimento
                  </label>
                  <input
                    type="text"
                    required
                    list="modal-catalog-suggestions"
                    value={formData.producto}
                    onChange={(e) => setFormData({ ...formData, producto: e.target.value })}
                    placeholder="Escribe o selecciona alimento del catálogo..."
                    className={`${inputBase} py-2.5 font-medium`}
                  />
                  <datalist id="modal-catalog-suggestions">
                    {uniqueProductsList.map((prod, idx) => (
                      <option key={idx} value={prod} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">Unidad de Medida</label>
                  <input
                    type="text"
                    required
                    value={formData.unidadMedida}
                    onChange={(e) => setFormData({ ...formData, unidadMedida: e.target.value })}
                    placeholder="Ej: kilogramo, unidad, bolsa 1kg"
                    className={`${inputBase} py-2.5`}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">Cantidad</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={formData.cantidad}
                    onChange={(e) => setFormData({ ...formData, cantidad: Number(e.target.value) })}
                    className={`${inputBase} py-2.5 font-semibold tabular-nums`}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">Quién Recibe</label>
                  <input
                    type="text"
                    required
                    value={formData.quienRecibe}
                    onChange={(e) => setFormData({ ...formData, quienRecibe: e.target.value })}
                    className={`${inputBase} py-2.5`}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">Fecha Vencimiento (Opcional)</label>
                  <input
                    type="date"
                    value={formData.fechaVencimiento}
                    onChange={(e) => setFormData({ ...formData, fechaVencimiento: e.target.value })}
                    className={`${inputBase} py-2.5 font-mono`}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">Valor Unitario ($)</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formData.valorUnitario}
                    onChange={(e) =>
                      setFormData({ ...formData, valorUnitario: Number(e.target.value) })
                    }
                    className={`${inputBase} py-2.5 tabular-nums`}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1.5">% IVA</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={formData.porcentajeIva}
                    onChange={(e) =>
                      setFormData({ ...formData, porcentajeIva: Number(e.target.value) })
                    }
                    className={`${inputBase} py-2.5 tabular-nums`}
                  />
                </div>

                <div className="sm:col-span-2 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
                      Observaciones / Notas
                    </label>
                    <span className="text-[11px] text-[#86868B]">Opcional</span>
                  </div>
                  <textarea
                    rows={2}
                    value={formData.observaciones}
                    onChange={(e) => setFormData({ ...formData, observaciones: e.target.value })}
                    placeholder="Lote, estado de entrega, control de temperatura..."
                    className={`${inputBase} py-2.5`}
                  />

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      'Recepción conforme',
                      'Lote y Vencimiento OK',
                      'Temperatura 4°C OK',
                      'Bodega Tránsito HAH',
                    ].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => {
                          const current = formData.observaciones.trim();
                          const updated = current ? `${current}. ${tag}` : tag;
                          setFormData({ ...formData, observaciones: updated });
                        }}
                        className="bg-[#F5F5F7] dark:bg-[#2C2C2E] hover:bg-[#E8E8ED] dark:hover:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] text-[11px] font-medium px-2.5 py-1 rounded-full transition-colors cursor-pointer"
                      >
                        + {tag}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-black/[0.08] dark:border-white/[0.10] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-full text-[#1D1D1F] dark:text-[#F5F5F7] bg-[#F5F5F7] dark:bg-[#2C2C2E] hover:bg-[#E8E8ED] dark:hover:bg-[#3A3A3C] font-medium cursor-pointer text-xs transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium px-6 py-2 rounded-full cursor-pointer transition-colors text-xs"
                >
                  Guardar Alimento
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
