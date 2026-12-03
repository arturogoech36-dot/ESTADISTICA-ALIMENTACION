import React, { useState, useMemo } from 'react';
import {
  FileCheck2,
  Search,
  Printer,
  Download,
  Plus,
  CheckCircle2,
  Clock,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Package,
  FileText,
  X,
  Link as LinkIcon,
  ShoppingBag,
  Send,
  Pencil,
  Trash2,
  Calculator,
} from 'lucide-react';
import { InventoryItem, PurchaseOrderSummary, PurchaseOrderStatus, DocumentType } from '../types';
import { compilePurchaseOrders } from '../lib/purchaseOrderHelpers';
import { generatePurchaseOrderPDF, openPrintablePurchaseOrderWindow } from '../lib/orderPdfGenerator';
import { MASTER_CATALOG } from '../data/masterCatalog';

interface PurchaseOrdersViewProps {
  inventory: InventoryItem[];
  onAddItems: (items: Omit<InventoryItem, 'id'>[]) => void;
  onUpdateItem: (id: string, updated: Partial<InventoryItem>) => void;
  onDeleteItem?: (id: string) => void;
  onNavigateToScanner: () => void;
  onNavigateToInventory: () => void;
}

export const PurchaseOrdersView: React.FC<PurchaseOrdersViewProps> = ({
  inventory,
  onAddItems,
  onUpdateItem,
  onDeleteItem,
  onNavigateToScanner,
}) => {
  const purchaseOrders = useMemo(() => compilePurchaseOrders(inventory), [inventory]);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'TODOS' | PurchaseOrderStatus>('TODOS');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [targetOrderForReceipt, setTargetOrderForReceipt] = useState<PurchaseOrderSummary | null>(
    null
  );
  const [isLinkModalOpen, setIsLinkModalOpen] = useState(false);
  const [targetOrderForLinking, setTargetOrderForLinking] = useState<PurchaseOrderSummary | null>(
    null
  );
  const [isEditOrderModalOpen, setIsEditOrderModalOpen] = useState(false);
  const [editingOrderSummary, setEditingOrderSummary] = useState<PurchaseOrderSummary | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const [editOrderForm, setEditOrderForm] = useState<{
    numeroOrdenCompra: string;
    proveedor: string;
    fecha: string;
    quienRecibe: string;
    observaciones: string;
    items: Array<{
      id?: string;
      producto: string;
      unidadMedida: string;
      cantidad: number;
      valorUnitario: number;
      porcentajeIva: number;
      valorTotal: number;
      fechaVencimiento?: string;
      observaciones?: string;
    }>;
  }>({
    numeroOrdenCompra: '',
    proveedor: '',
    fecha: '',
    quienRecibe: '',
    observaciones: '',
    items: [],
  });

  const [taxDisplayMode, setTaxDisplayMode] = useState<'CON_IVA_INCLUIDO' | 'NETO_MAS_IVA'>(
    'CON_IVA_INCLUIDO'
  );

  const [newOrderForm, setNewOrderForm] = useState({
    numeroOrdenCompra: `OC-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
    proveedor: '',
    fecha: new Date().toISOString().split('T')[0],
    quienRecibe: 'Arturo Gómez Echegoyen (Bodega Tránsito)',
    observaciones: '',
    items: [
      {
        producto: '',
        unidadMedida: 'kilogramo',
        cantidad: 100,
        valorUnitario: 1500,
        porcentajeIva: 19,
        valorTotal: 150000,
        fechaVencimiento: '',
        observaciones: '',
      },
    ],
  });

  const [receiptForm, setReceiptForm] = useState({
    tipoDocumento: 'GUIA' as DocumentType,
    numeroDocumento: `GD-${Math.floor(1000 + Math.random() * 9000)}`,
    fecha: new Date().toISOString().split('T')[0],
    quienRecibe: 'Arturo Gómez Echegoyen (Bodega Tránsito)',
    observaciones: '',
    items: [] as Array<{
      producto: string;
      unidadMedida: string;
      cantidadSolicitada: number;
      cantidadPendiente: number;
      cantidadRecibidaAhora: number;
      valorUnitario: number;
      fechaVencimiento: string;
      observaciones: string;
    }>,
  });

  const totalOrders = purchaseOrders.length;
  const completedOrders = purchaseOrders.filter((o) => o.estado === 'COMPLETADA').length;
  const partialOrders = purchaseOrders.filter((o) => o.estado === 'PARCIAL').length;
  const pendingOrders = purchaseOrders.filter((o) => o.estado === 'PENDIENTE').length;
  const totalMontoSolicitado = purchaseOrders.reduce((sum, o) => sum + o.totalMontoSolicitado, 0);
  const totalMontoRecibido = purchaseOrders.reduce((sum, o) => sum + o.totalMontoRecibido, 0);

  const uniqueSuppliers = useMemo(() => {
    const set = new Set<string>();
    purchaseOrders.forEach((o) => {
      if (o.proveedor) set.add(o.proveedor);
    });
    return Array.from(set).sort();
  }, [purchaseOrders]);

  const filteredOrders = useMemo(() => {
    return purchaseOrders.filter((order) => {
      if (statusFilter !== 'TODOS' && order.estado !== statusFilter) {
        return false;
      }
      if (supplierFilter && order.proveedor.toLowerCase() !== supplierFilter.toLowerCase()) {
        return false;
      }
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim();
        const matchesCode = order.numeroOrdenCompra.toLowerCase().includes(q);
        const matchesProv = order.proveedor.toLowerCase().includes(q);
        const matchesProducts = order.items.some((it) => it.producto.toLowerCase().includes(q));
        const matchesDocs = order.documentosVinculados.some((d) =>
          d.numeroDocumento.toLowerCase().includes(q)
        );
        if (!matchesCode && !matchesProv && !matchesProducts && !matchesDocs) {
          return false;
        }
      }
      return true;
    });
  }, [purchaseOrders, statusFilter, supplierFilter, searchQuery]);

  const handleOpenReceiptModal = (order: PurchaseOrderSummary) => {
    setModalError(null);
    setTargetOrderForReceipt(order);
    setReceiptForm({
      tipoDocumento: 'GUIA',
      numeroDocumento: `GD-${Math.floor(1000 + Math.random() * 9000)}`,
      fecha: new Date().toISOString().split('T')[0],
      quienRecibe: 'Arturo Gómez Echegoyen (Bodega Tránsito)',
      observaciones: `Entrega vinculada a ${order.numeroOrdenCompra}`,
      items: order.items.map((it) => ({
        producto: it.producto,
        unidadMedida: it.unidadMedida,
        cantidadSolicitada: it.cantidadSolicitada,
        cantidadPendiente: it.cantidadPendiente,
        cantidadRecibidaAhora:
          it.cantidadPendiente > 0 ? it.cantidadPendiente : it.cantidadSolicitada,
        valorUnitario: it.valorUnitario,
        fechaVencimiento: '',
        observaciones: '',
      })),
    });
    setIsReceiptModalOpen(true);
  };

  const handleSaveReceipt = (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetOrderForReceipt) return;

    const itemsToReceive = receiptForm.items.filter((it) => it.cantidadRecibidaAhora > 0);
    if (itemsToReceive.length === 0) {
      setModalError('Ingresa al menos una cantidad mayor a 0 para registrar la recepción.');
      return;
    }

    const newInventoryItems: Omit<InventoryItem, 'id'>[] = itemsToReceive.map((it) => {
      const cant = Number(it.cantidadRecibidaAhora) || 0;
      const unit = Number(it.valorUnitario) || 0;
      const ocItem = targetOrderForReceipt.items.find((x) => x.producto === it.producto);

      let total = 0;
      if (ocItem && ocItem.valorTotalSolicitado > 0 && ocItem.cantidadSolicitada > 0) {
        total = Math.round((cant / ocItem.cantidadSolicitada) * ocItem.valorTotalSolicitado);
      } else if (unit > 0) {
        total = Math.round(cant * unit);
      }

      return {
        fecha: receiptForm.fecha,
        tipoDocumento: receiptForm.tipoDocumento,
        numeroDocumento: receiptForm.numeroDocumento,
        numeroOrdenCompra: targetOrderForReceipt.numeroOrdenCompra,
        proveedor: targetOrderForReceipt.proveedor,
        producto: it.producto,
        unidadMedida: it.unidadMedida,
        cantidad: cant,
        quienRecibe: receiptForm.quienRecibe,
        fechaVencimiento: it.fechaVencimiento,
        valorUnitario: unit,
        porcentajeIva: 19,
        valorTotal: total,
        observaciones:
          it.observaciones ||
          receiptForm.observaciones ||
          `Recepción para ${targetOrderForReceipt.numeroOrdenCompra}`,
        creadoEn: new Date().toISOString(),
      };
    });

    onAddItems(newInventoryItems);
    setModalError(null);
    setIsReceiptModalOpen(false);
    setTargetOrderForReceipt(null);
  };

  const handleSaveNewOrder = (e: React.FormEvent) => {
    e.preventDefault();

    if (!newOrderForm.numeroOrdenCompra.trim()) {
      setModalError('Ingresa el número de Orden de Compra.');
      return;
    }

    const ocItems: Omit<InventoryItem, 'id'>[] = newOrderForm.items
      .filter((it) => it.producto.trim() !== '')
      .map((it) => {
        const cant = Number(it.cantidad) || 1;
        const unit = Number(it.valorUnitario) || 0;
        const iva = Number(it.porcentajeIva) ?? 19;
        const total =
          it.valorTotal && Number(it.valorTotal) > 0
            ? Number(it.valorTotal)
            : Math.round(cant * unit);

        return {
          fecha: newOrderForm.fecha,
          tipoDocumento: 'ORDEN_COMPRA',
          numeroDocumento: newOrderForm.numeroOrdenCompra.trim(),
          numeroOrdenCompra: newOrderForm.numeroOrdenCompra.trim(),
          proveedor: newOrderForm.proveedor.trim() || 'Proveedor General',
          producto: it.producto.trim(),
          unidadMedida: it.unidadMedida.trim() || 'unidad',
          cantidad: cant,
          quienRecibe: newOrderForm.quienRecibe,
          fechaVencimiento: it.fechaVencimiento || '',
          valorUnitario: unit,
          porcentajeIva: iva,
          valorTotal: total,
          observaciones:
            it.observaciones || newOrderForm.observaciones || 'Registro oficial Orden de Compra',
          creadoEn: new Date().toISOString(),
        };
      });

    if (ocItems.length === 0) {
      setModalError('Agrega al menos un producto a la Orden de Compra.');
      return;
    }

    onAddItems(ocItems);
    setModalError(null);
    setIsNewOrderModalOpen(false);
  };

  const handleOpenEditModal = (order: PurchaseOrderSummary) => {
    setModalError(null);
    setEditingOrderSummary(order);
    const existingOcItems = inventory.filter(
      (it) =>
        it.tipoDocumento === 'ORDEN_COMPRA' &&
        (it.numeroDocumento === order.numeroOrdenCompra ||
          it.numeroOrdenCompra === order.numeroOrdenCompra)
    );

    if (existingOcItems.length > 0) {
      setEditOrderForm({
        numeroOrdenCompra: order.numeroOrdenCompra,
        proveedor: order.proveedor,
        fecha: order.fechaEmision,
        quienRecibe: order.quienRecibeDefault,
        observaciones: order.observaciones,
        items: existingOcItems.map((it) => ({
          id: it.id,
          producto: it.producto,
          unidadMedida: it.unidadMedida,
          cantidad: it.cantidad,
          valorUnitario: it.valorUnitario,
          porcentajeIva: it.porcentajeIva !== undefined ? it.porcentajeIva : 19,
          valorTotal: it.valorTotal,
          fechaVencimiento: it.fechaVencimiento || '',
          observaciones: it.observaciones || '',
        })),
      });
    } else {
      setEditOrderForm({
        numeroOrdenCompra: order.numeroOrdenCompra,
        proveedor: order.proveedor,
        fecha: order.fechaEmision,
        quienRecibe: order.quienRecibeDefault,
        observaciones: order.observaciones,
        items: order.items.map((it) => ({
          producto: it.producto,
          unidadMedida: it.unidadMedida,
          cantidad: it.cantidadSolicitada,
          valorUnitario: it.valorUnitario,
          porcentajeIva: 19,
          valorTotal: it.valorTotalSolicitado,
          fechaVencimiento: '',
          observaciones: '',
        })),
      });
    }
    setIsEditOrderModalOpen(true);
  };

  const handleSaveEditOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrderSummary) return;

    editOrderForm.items.forEach((it) => {
      if (it.id) {
        onUpdateItem(it.id, {
          numeroDocumento: editOrderForm.numeroOrdenCompra.trim(),
          numeroOrdenCompra: editOrderForm.numeroOrdenCompra.trim(),
          proveedor: editOrderForm.proveedor.trim(),
          fecha: editOrderForm.fecha,
          quienRecibe: editOrderForm.quienRecibe,
          producto: it.producto.trim(),
          unidadMedida: it.unidadMedida.trim(),
          cantidad: Number(it.cantidad) || 0,
          valorUnitario: Number(it.valorUnitario) || 0,
          porcentajeIva: Number(it.porcentajeIva) ?? 19,
          valorTotal: Number(it.valorTotal) || 0,
          observaciones: it.observaciones || editOrderForm.observaciones,
        });
      }
    });

    const newItemsToCreate = editOrderForm.items
      .filter((it) => !it.id && it.producto.trim() !== '')
      .map((it) => ({
        fecha: editOrderForm.fecha,
        tipoDocumento: 'ORDEN_COMPRA' as DocumentType,
        numeroDocumento: editOrderForm.numeroOrdenCompra.trim(),
        numeroOrdenCompra: editOrderForm.numeroOrdenCompra.trim(),
        proveedor: editOrderForm.proveedor.trim(),
        producto: it.producto.trim(),
        unidadMedida: it.unidadMedida.trim(),
        cantidad: Number(it.cantidad) || 0,
        quienRecibe: editOrderForm.quienRecibe,
        fechaVencimiento: it.fechaVencimiento || '',
        valorUnitario: Number(it.valorUnitario) || 0,
        porcentajeIva: Number(it.porcentajeIva) ?? 19,
        valorTotal: Number(it.valorTotal) || 0,
        observaciones:
          it.observaciones || editOrderForm.observaciones || 'Registro oficial Orden de Compra',
        creadoEn: new Date().toISOString(),
      }));

    if (newItemsToCreate.length > 0) {
      onAddItems(newItemsToCreate);
    }

    setIsEditOrderModalOpen(false);
    setEditingOrderSummary(null);
  };

  const handleAddNewOrderRow = () => {
    setNewOrderForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          producto: '',
          unidadMedida: 'kilogramo',
          cantidad: 50,
          valorUnitario: 1200,
          porcentajeIva: 19,
          valorTotal: 60000,
          fechaVencimiento: '',
          observaciones: '',
        },
      ],
    }));
  };

  const handleRemoveNewOrderRow = (index: number) => {
    setNewOrderForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, idx) => idx !== index),
    }));
  };

  const unlinkedItems = useMemo(() => {
    return inventory.filter(
      (item) =>
        item.tipoDocumento !== 'ORDEN_COMPRA' &&
        (!item.numeroOrdenCompra || item.numeroOrdenCompra.trim() === '')
    );
  }, [inventory]);

  const [selectedUnlinkedIds, setSelectedUnlinkedIds] = useState<string[]>([]);

  const handleOpenLinkModal = (order: PurchaseOrderSummary) => {
    setTargetOrderForLinking(order);
    setSelectedUnlinkedIds([]);
    setIsLinkModalOpen(true);
  };

  const handleConfirmLink = () => {
    if (!targetOrderForLinking || selectedUnlinkedIds.length === 0) return;

    selectedUnlinkedIds.forEach((id) => {
      onUpdateItem(id, { numeroOrdenCompra: targetOrderForLinking.numeroOrdenCompra });
    });

    setIsLinkModalOpen(false);
    setTargetOrderForLinking(null);
    setSelectedUnlinkedIds([]);
  };

  const openFreshNewOrderModal = () => {
    setModalError(null);
    setNewOrderForm({
      numeroOrdenCompra: `OC-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`,
      proveedor: 'Vix Spa',
      fecha: new Date().toISOString().split('T')[0],
      quienRecibe: 'Arturo Gómez Echegoyen (Bodega Tránsito)',
      observaciones: '',
      items: [
        {
          producto: '',
          unidadMedida: 'kilogramo',
          cantidad: 100,
          valorUnitario: 1500,
          porcentajeIva: 19,
          valorTotal: 150000,
          fechaVencimiento: '',
          observaciones: '',
        },
      ],
    });
    setIsNewOrderModalOpen(true);
  };

  const inputBase =
    'w-full bg-white dark:bg-[#242426] border border-black/[0.1] dark:border-white/[0.12] rounded-xl px-3 py-2 text-xs text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/20 dark:focus:ring-[#2997FF]/25 transition-all';

  return (
    <div className="space-y-6">
      {/* High-Contrast Apple Black Hero */}
      <div className="bg-[#000000] dark:bg-[#161617] dark:border dark:border-white/[0.12] text-white p-7 sm:p-8 rounded-3xl flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-white/60">
            Hoja 2 · Control de Compromisos y Saldos · Hospital Alto Hospicio
          </p>
          <h2 className="text-2xl sm:text-[32px] font-bold tracking-[-0.03em] text-white leading-tight">
            Órdenes de Compra
          </h2>
          <p className="text-white/70 text-sm max-w-2xl leading-relaxed">
            Seguimiento de compromisos con proveedores. Cada Factura o Guía registrada en Hoja 1 descuenta automáticamente los saldos pendientes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onNavigateToScanner}
            className="bg-white/15 hover:bg-white/25 text-white font-medium text-xs px-4 py-2.5 rounded-full flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Escanear OC con IA</span>
          </button>

          <button
            type="button"
            onClick={openFreshNewOrderModal}
            className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs px-5 py-2.5 rounded-full flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Orden de Compra</span>
          </button>
        </div>
      </div>

      {/* Unified Apple KPI Strip */}
      <div className="bg-white dark:bg-[#161617] rounded-3xl border border-black/[0.08] dark:border-white/[0.10] p-6 grid grid-cols-2 lg:grid-cols-5 gap-6 lg:gap-0 lg:divide-x lg:divide-black/[0.08] dark:lg:divide-white/[0.10] transition-colors">
        <div className="lg:pr-6">
          <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">Total Órdenes</p>
          <p className="text-2xl font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7] mt-1 tabular-nums">
            {totalOrders}
          </p>
          <span className="text-[11px] text-[#86868B]">en Hoja 2</span>
        </div>

        <div className="lg:px-6">
          <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">Completadas</p>
          <p className="text-2xl font-semibold tracking-[-0.03em] text-[#16A34A] dark:text-[#30D158] mt-1 tabular-nums">
            {completedOrders}
          </p>
          <span className="text-[11px] text-[#86868B]">100% recibidas</span>
        </div>

        <div className="lg:px-6">
          <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">Parciales</p>
          <p className="text-2xl font-semibold tracking-[-0.03em] text-[#0071E3] dark:text-[#2997FF] mt-1 tabular-nums">
            {partialOrders}
          </p>
          <span className="text-[11px] text-[#86868B]">en proceso</span>
        </div>

        <div className="lg:px-6">
          <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">Pendientes</p>
          <p className="text-2xl font-semibold tracking-[-0.03em] text-[#1D1D1F] dark:text-[#F5F5F7] mt-1 tabular-nums">
            {pendingOrders}
          </p>
          <span className="text-[11px] text-[#86868B]">sin entregas</span>
        </div>

        <div className="col-span-2 lg:col-span-1 lg:pl-6">
          <p className="text-xs font-medium text-[#6E6E73] dark:text-[#A1A1A6]">
            {taxDisplayMode === 'CON_IVA_INCLUIDO' ? 'Comprometido (c/IVA)' : 'Comprometido (Neto)'}
          </p>
          <p className="text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7] mt-1 tabular-nums">
            ${totalMontoSolicitado.toLocaleString('es-CL')}
          </p>
          <div className="flex items-center gap-3 text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5 tabular-nums">
            <span>
              Rec:{' '}
              <strong className="text-[#16A34A] dark:text-[#30D158]">
                ${totalMontoRecibido.toLocaleString('es-CL')}
              </strong>
            </span>
            <span>
              Saldo:{' '}
              <strong className="text-[#D70015] dark:text-[#FF453A]">
                ${Math.max(0, totalMontoSolicitado - totalMontoRecibido).toLocaleString('es-CL')}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* IVA Display Segmented Bar */}
      <div className="bg-white dark:bg-[#161617] p-4 sm:px-6 rounded-2xl border border-black/[0.08] dark:border-white/[0.10] flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs transition-colors">
        <div className="flex items-start gap-2.5">
          <Calculator className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF] mt-0.5 shrink-0" />
          <div>
            <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] block">
              Visualización de IVA en Órdenes de Compra
            </span>
            <p className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] mt-0.5">
              {taxDisplayMode === 'CON_IVA_INCLUIDO'
                ? 'Los montos ya incluyen el 19% de IVA; no se adiciona impuesto extra.'
                : 'Los montos se muestran como valores netos más el 19% de IVA.'}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center p-1 rounded-full bg-[#F5F5F7] dark:bg-[#242426] border border-black/[0.06] dark:border-white/[0.08] shrink-0 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setTaxDisplayMode('CON_IVA_INCLUIDO')}
            className={`px-3.5 py-1.5 rounded-full font-medium text-xs transition-all cursor-pointer ${
              taxDisplayMode === 'CON_IVA_INCLUIDO'
                ? 'bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
            }`}
          >
            IVA incluido
          </button>
          <button
            type="button"
            onClick={() => setTaxDisplayMode('NETO_MAS_IVA')}
            className={`px-3.5 py-1.5 rounded-full font-medium text-xs transition-all cursor-pointer ${
              taxDisplayMode === 'NETO_MAS_IVA'
                ? 'bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
            }`}
          >
            Neto + 19% IVA
          </button>
        </div>
      </div>

      {/* Filter & Search Panel */}
      <div className="bg-white dark:bg-[#161617] rounded-3xl p-5 sm:p-6 border border-black/[0.08] dark:border-white/[0.10] space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Filtrar Órdenes
          </span>

          <div className="inline-flex flex-wrap items-center p-1 rounded-full bg-[#F5F5F7] dark:bg-[#242426] border border-black/[0.06] dark:border-white/[0.08] gap-0.5">
            {(['TODOS', 'PARCIAL', 'COMPLETADA', 'PENDIENTE'] as Array<
              'TODOS' | PurchaseOrderStatus
            >).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white dark:bg-[#3A3A3C] text-[#1D1D1F] dark:text-[#F5F5F7] shadow-xs'
                    : 'text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7]'
                }`}
              >
                {st === 'TODOS'
                  ? 'Todas'
                  : st === 'PARCIAL'
                  ? 'Parciales'
                  : st === 'COMPLETADA'
                  ? 'Completadas'
                  : 'Pendientes'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-[#86868B] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por N° OC, proveedor, alimento o folio vinculado..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 text-xs bg-[#F5F5F7] dark:bg-[#242426] border border-transparent dark:border-white/[0.08] rounded-xl text-[#1D1D1F] dark:text-[#F5F5F7] placeholder:text-[#86868B] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none focus:ring-2 focus:ring-[#0071E3]/20 dark:focus:ring-[#2997FF]/25 transition-all"
            />
          </div>

          <div>
            <select
              value={supplierFilter}
              onChange={(e) => setSupplierFilter(e.target.value)}
              className="w-full text-xs bg-[#F5F5F7] dark:bg-[#242426] border border-transparent dark:border-white/[0.08] rounded-xl px-3.5 py-2.5 font-medium text-[#1D1D1F] dark:text-[#F5F5F7] focus:bg-white dark:focus:bg-[#1C1C1E] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none cursor-pointer transition-all"
            >
              <option value="">Todos los proveedores</option>
              {uniqueSuppliers.map((s, idx) => (
                <option key={idx} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Purchase Orders List */}
      <div className="space-y-4">
        {filteredOrders.length === 0 ? (
          <div className="bg-white dark:bg-[#161617] rounded-3xl p-14 text-center border border-black/[0.08] dark:border-white/[0.10] space-y-3">
            <Package className="w-11 h-11 mx-auto text-[#86868B] stroke-[1.25]" />
            <h3 className="text-base font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
              No se encontraron Órdenes de Compra
            </h3>
            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] max-w-md mx-auto">
              Crea una Orden de Compra manualmente o escanéala directamente con el Escáner IA.
            </p>
            <div className="pt-2">
              <button
                type="button"
                onClick={openFreshNewOrderModal}
                className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs px-5 py-2.5 rounded-full transition-colors cursor-pointer"
              >
                Crear Nueva Orden de Compra
              </button>
            </div>
          </div>
        ) : (
          filteredOrders.map((order) => {
            const isExpanded = expandedOrderId === order.numeroOrdenCompra;
            const isCompletada = order.estado === 'COMPLETADA';
            const isParcial = order.estado === 'PARCIAL';

            return (
              <div
                key={order.numeroOrdenCompra}
                className="bg-white dark:bg-[#161617] rounded-3xl border border-black/[0.08] dark:border-white/[0.10] overflow-hidden transition-all"
              >
                {/* Card Header */}
                <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-black/[0.06] dark:border-white/[0.08]">
                  <div className="space-y-2 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-mono text-base sm:text-lg font-bold tracking-[-0.02em] text-[#1D1D1F] dark:text-[#F5F5F7]">
                        {order.numeroOrdenCompra}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold tabular-nums ${
                          isCompletada
                            ? 'text-[#16A34A] dark:text-[#30D158]'
                            : isParcial
                            ? 'text-[#0071E3] dark:text-[#2997FF]'
                            : 'text-[#6E6E73] dark:text-[#A1A1A6]'
                        }`}
                      >
                        {isCompletada ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : isParcial ? (
                          <Clock className="w-3.5 h-3.5" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {order.estado} · {order.porcentajeCumplimientoTotal}%
                        </span>
                      </span>

                      <span className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] font-mono tabular-nums">
                        Emisión {order.fechaEmision}
                      </span>
                    </div>

                    <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                      <strong className="text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold">
                        {order.proveedor}
                      </strong>{' '}
                      · {order.quienRecibeDefault} ·{' '}
                      <span className="text-[#1D1D1F] dark:text-[#F5F5F7] font-medium tabular-nums">
                        {order.documentosVinculados.length}{' '}
                        {order.documentosVinculados.length === 1
                          ? 'documento vinculado'
                          : 'documentos vinculados'}
                      </span>
                    </p>

                    {/* Clean Financial Metadata Line */}
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-1 text-xs tabular-nums">
                      {taxDisplayMode === 'CON_IVA_INCLUIDO' ? (
                        <>
                          <div>
                            <span className="text-[#6E6E73] dark:text-[#A1A1A6]">
                              Total OC (c/IVA):{' '}
                            </span>
                            <strong className="text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold">
                              ${order.totalMontoSolicitado.toLocaleString('es-CL')}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[#6E6E73] dark:text-[#A1A1A6]">Base Neta: </span>
                            <span className="text-[#1D1D1F] dark:text-[#F5F5F7]">
                              ${Math.round(order.totalMontoSolicitado / 1.19).toLocaleString('es-CL')}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#6E6E73] dark:text-[#A1A1A6]">IVA 19%: </span>
                            <span className="text-[#6E6E73] dark:text-[#A1A1A6]">
                              $
                              {(
                                order.totalMontoSolicitado -
                                Math.round(order.totalMontoSolicitado / 1.19)
                              ).toLocaleString('es-CL')}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div>
                            <span className="text-[#6E6E73] dark:text-[#A1A1A6]">Neto OC: </span>
                            <strong className="text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold">
                              ${order.totalMontoSolicitado.toLocaleString('es-CL')}
                            </strong>
                          </div>
                          <div>
                            <span className="text-[#6E6E73] dark:text-[#A1A1A6]">
                              Total c/IVA:{' '}
                            </span>
                            <strong className="text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold">
                              ${Math.round(order.totalMontoSolicitado * 1.19).toLocaleString('es-CL')}
                            </strong>
                          </div>
                        </>
                      )}

                      {order.totalMontoRecibido > 0 && (
                        <div>
                          <span className="text-[#6E6E73] dark:text-[#A1A1A6]">Recibido: </span>
                          <strong className="text-[#16A34A] dark:text-[#30D158] font-semibold">
                            ${order.totalMontoRecibido.toLocaleString('es-CL')}
                          </strong>
                        </div>
                      )}

                      {order.totalMontoPendiente > 0 ? (
                        <div>
                          <span className="text-[#6E6E73] dark:text-[#A1A1A6]">Saldo: </span>
                          <strong className="text-[#D70015] dark:text-[#FF453A] font-semibold">
                            ${order.totalMontoPendiente.toLocaleString('es-CL')}
                          </strong>
                        </div>
                      ) : (
                        <span className="text-[#16A34A] dark:text-[#30D158] font-semibold">
                          100% Recibido
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenReceiptModal(order)}
                      className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium text-xs px-3.5 py-2 rounded-full flex items-center gap-1.5 transition-colors cursor-pointer"
                      title="Registrar Guía o Factura para esta Orden de Compra"
                    >
                      <Package className="w-3.5 h-3.5" />
                      <span>Registrar Entrega</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(order)}
                      className="bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium text-xs px-3 py-2 rounded-full flex items-center gap-1.5 transition-colors cursor-pointer"
                      title="Editar OC y montos"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenLinkModal(order)}
                      className="bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium text-xs px-3 py-2 rounded-full flex items-center gap-1 transition-colors cursor-pointer"
                      title="Vincular facturas o guías ya registradas"
                    >
                      <LinkIcon className="w-3.5 h-3.5" />
                      <span>Vincular</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openPrintablePurchaseOrderWindow(order)}
                      className="bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium text-xs p-2 rounded-full transition-colors cursor-pointer"
                      title="Imprimir estado de la OC"
                    >
                      <Printer className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => generatePurchaseOrderPDF(order)}
                      className="bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] text-[#1D1D1F] dark:text-[#F5F5F7] font-medium text-xs p-2 rounded-full transition-colors cursor-pointer"
                      title="Descargar respaldo PDF"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedOrderId(isExpanded ? null : order.numeroOrdenCompra)
                      }
                      className="bg-[#1D1D1F] dark:bg-[#F5F5F7] hover:bg-black dark:hover:bg-white text-white dark:text-[#1D1D1F] p-2 rounded-full transition-colors cursor-pointer"
                      title={isExpanded ? 'Ocultar detalle' : 'Ver detalle'}
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Progress Strip */}
                <div className="px-5 sm:px-6 py-3.5 bg-[#F5F5F7]/70 dark:bg-[#1D1D1F]/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
                  <div className="flex-1 space-y-1.5">
                    <div className="flex justify-between font-medium text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] tabular-nums">
                      <span>Progreso de recepción</span>
                      <span className="text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold">
                        {order.totalCantidadRecibida.toLocaleString('es-CL')} de{' '}
                        {order.totalCantidadSolicitada.toLocaleString('es-CL')} un/kg (
                        {order.porcentajeCumplimientoTotal}%)
                      </span>
                    </div>
                    <div className="w-full bg-black/[0.08] dark:bg-white/[0.12] h-1.5 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          isCompletada
                            ? 'bg-[#16A34A] dark:bg-[#30D158]'
                            : isParcial
                            ? 'bg-[#0071E3] dark:bg-[#2997FF]'
                            : 'bg-[#86868B]'
                        }`}
                        style={{ width: `${Math.max(2, order.porcentajeCumplimientoTotal)}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-5 text-xs shrink-0 tabular-nums">
                    <div>
                      <span className="text-[#6E6E73] dark:text-[#A1A1A6]">Ítems: </span>
                      <strong className="text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold">
                        {order.itemsCompletados}/{order.totalItemsDistintos}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#6E6E73] dark:text-[#A1A1A6]">Pendiente: </span>
                      <strong
                        className={
                          order.totalCantidadPendiente > 0
                            ? 'text-[#D70015] dark:text-[#FF453A] font-semibold'
                            : 'text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold'
                        }
                      >
                        {order.totalCantidadPendiente.toLocaleString('es-CL')} un/kg
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Expanded Detail */}
                {isExpanded && (
                  <div className="p-5 sm:p-6 space-y-6 bg-white dark:bg-[#161617] border-t border-black/[0.06] dark:border-white/[0.08]">
                    <div>
                      <h4 className="font-semibold text-xs text-[#1D1D1F] dark:text-[#F5F5F7] mb-3 flex items-center gap-1.5">
                        <ShoppingBag className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
                        <span>Desglose de Alimentos Solicitados vs Recibidos</span>
                      </h4>

                      <div className="overflow-x-auto border border-black/[0.08] dark:border-white/[0.10] rounded-2xl">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#F5F5F7] dark:bg-[#1D1D1F] text-[#6E6E73] dark:text-[#A1A1A6] font-semibold text-[10.5px] uppercase tracking-wider border-b border-black/[0.08] dark:border-white/[0.10]">
                            <tr>
                              <th className="p-3">Producto / Alimento</th>
                              <th className="p-3">Unidad</th>
                              <th className="p-3 text-right">Solicitado</th>
                              <th className="p-3 text-right text-[#16A34A] dark:text-[#30D158]">
                                Recibido
                              </th>
                              <th className="p-3 text-right text-[#D70015] dark:text-[#FF453A]">
                                Pendiente
                              </th>
                              <th className="p-3 text-center">Cumpl.</th>
                              <th className="p-3">Documentos Asociados</th>
                              <th className="p-3 text-center">Estado</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08] bg-white dark:bg-[#161617]">
                            {order.items.map((it, idx) => (
                              <tr
                                key={idx}
                                className="hover:bg-[#F5F5F7]/60 dark:hover:bg-[#242426]/70 transition-colors"
                              >
                                <td className="p-3 font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                                  {it.producto}
                                </td>
                                <td className="p-3 text-[#6E6E73] dark:text-[#A1A1A6]">
                                  {it.unidadMedida}
                                </td>
                                <td className="p-3 text-right font-medium text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">
                                  {it.cantidadSolicitada.toLocaleString('es-CL')}
                                </td>
                                <td className="p-3 text-right font-semibold text-[#16A34A] dark:text-[#30D158] tabular-nums">
                                  {it.cantidadRecibida.toLocaleString('es-CL')}
                                </td>
                                <td className="p-3 text-right font-semibold text-[#D70015] dark:text-[#FF453A] tabular-nums">
                                  {it.cantidadPendiente.toLocaleString('es-CL')}
                                </td>
                                <td className="p-3 text-center font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">
                                  {it.porcentajeCumplimiento}%
                                </td>
                                <td className="p-3 text-[11px] text-[#6E6E73] dark:text-[#A1A1A6]">
                                  {it.recepciones.length === 0 ? (
                                    <span className="text-[#86868B]">Sin recepciones</span>
                                  ) : (
                                    <div className="space-y-1">
                                      {it.recepciones.map((r, rIdx) => (
                                        <div
                                          key={rIdx}
                                          className="flex items-center gap-1.5 tabular-nums"
                                        >
                                          <span className="font-mono font-medium text-[#1D1D1F] dark:text-[#F5F5F7]">
                                            {r.tipoDocumento === 'GUIA' ? 'Guía' : 'Fac'}{' '}
                                            {r.numeroDocumento}
                                          </span>
                                          <span className="text-[#16A34A] dark:text-[#30D158] font-medium">
                                            +{r.cantidad} {it.unidadMedida}
                                          </span>
                                          <span className="text-[#86868B] text-[10px]">
                                            ({r.fecha})
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </td>
                                <td className="p-3 text-center">
                                  <span
                                    className={`text-[11px] font-semibold ${
                                      it.estado === 'COMPLETADA'
                                        ? 'text-[#16A34A] dark:text-[#30D158]'
                                        : it.estado === 'PARCIAL'
                                        ? 'text-[#0071E3] dark:text-[#2997FF]'
                                        : 'text-[#86868B]'
                                    }`}
                                  >
                                    {it.estado}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Linked Delivery Guides and Invoices */}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="font-semibold text-xs text-[#1D1D1F] dark:text-[#F5F5F7] flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
                          <span>
                            Documentos Físicos Vinculados ({order.documentosVinculados.length})
                          </span>
                        </h4>
                        <button
                          type="button"
                          onClick={() => handleOpenReceiptModal(order)}
                          className="text-xs text-[#0071E3] dark:text-[#2997FF] hover:text-[#0077ED] dark:hover:text-[#5AC8FA] font-medium flex items-center gap-1 px-3 py-1 rounded-full bg-[#0071E3]/[0.08] dark:bg-[#2997FF]/15 hover:bg-[#0071E3]/[0.14] dark:hover:bg-[#2997FF]/25 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Agregar Guía / Factura
                        </button>
                      </div>

                      {order.documentosVinculados.length === 0 ? (
                        <div className="p-5 bg-[#F5F5F7] dark:bg-[#1D1D1F] rounded-2xl text-center text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                          Aún no hay guías de despacho ni facturas vinculadas a esta Orden de Compra.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                          {order.documentosVinculados.map((doc, dIdx) => (
                            <div
                              key={dIdx}
                              className="p-4 rounded-2xl border border-black/[0.08] dark:border-white/[0.10] bg-[#F5F5F7]/60 dark:bg-[#1D1D1F] space-y-2.5 text-xs"
                            >
                              <div className="flex items-center justify-between">
                                <span
                                  className={`text-[10px] font-semibold uppercase tracking-wider ${
                                    doc.tipoDocumento === 'GUIA'
                                      ? 'text-[#B45309] dark:text-[#FF9F0A]'
                                      : 'text-[#0071E3] dark:text-[#2997FF]'
                                  }`}
                                >
                                  {doc.tipoDocumento === 'GUIA' ? 'Guía de Despacho' : 'Factura'}
                                </span>
                                <span className="font-mono font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                                  {doc.numeroDocumento}
                                </span>
                              </div>

                              <div className="space-y-1 text-[#6E6E73] dark:text-[#A1A1A6] tabular-nums">
                                <div className="flex justify-between">
                                  <span>Fecha</span>
                                  <strong className="text-[#1D1D1F] dark:text-[#F5F5F7] font-mono font-medium">
                                    {doc.fecha}
                                  </strong>
                                </div>
                                <div className="flex justify-between">
                                  <span>Receptor</span>
                                  <strong className="text-[#1D1D1F] dark:text-[#F5F5F7] font-medium truncate max-w-[150px]">
                                    {doc.quienRecibe}
                                  </strong>
                                </div>
                                <div className="flex justify-between">
                                  <span>Volumen</span>
                                  <strong className="text-[#1D1D1F] dark:text-[#F5F5F7] font-medium">
                                    {doc.itemsCount} ítems ({doc.totalCantidad.toLocaleString('es-CL')}{' '}
                                    un/kg)
                                  </strong>
                                </div>
                                <div className="flex justify-between border-t border-black/[0.08] dark:border-white/[0.10] pt-1.5 mt-1">
                                  <span>Monto</span>
                                  <strong className="text-[#0071E3] dark:text-[#2997FF] font-semibold">
                                    ${doc.totalMonto.toLocaleString('es-CL')} CLP
                                  </strong>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* MODAL 1: Nueva Orden de Compra */}
      {isNewOrderModalOpen && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#1C1C1E] rounded-3xl max-w-3xl w-full p-6 sm:p-8 shadow-2xl border border-black/[0.08] dark:border-white/[0.12] max-h-[90vh] overflow-y-auto space-y-5 text-[#1D1D1F] dark:text-[#F5F5F7]">
            <div className="flex items-center justify-between pb-4 border-b border-black/[0.08] dark:border-white/[0.10]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] flex items-center justify-center">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] text-lg tracking-[-0.02em]">
                    Nueva Orden de Compra
                  </h3>
                  <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                    Registro oficial en Hoja 2 (HAH)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsNewOrderModalOpen(false)}
                className="p-2 rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 rounded-2xl bg-[#FEF2F2] dark:bg-[#FF453A]/10 border border-[#FECACA] dark:border-[#FF453A]/30 text-[#991B1B] dark:text-[#FF453A] text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#D70015] dark:text-[#FF453A] shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveNewOrder} className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F5F5F7] dark:bg-[#161617] border border-transparent dark:border-white/[0.08] p-4 rounded-2xl">
                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                    N° Orden Compra
                  </label>
                  <input
                    type="text"
                    required
                    value={newOrderForm.numeroOrdenCompra}
                    onChange={(e) =>
                      setNewOrderForm({ ...newOrderForm, numeroOrdenCompra: e.target.value })
                    }
                    placeholder="OC-2026-042"
                    className={`${inputBase} font-mono font-semibold`}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                    Proveedor
                  </label>
                  <input
                    type="text"
                    required
                    value={newOrderForm.proveedor}
                    onChange={(e) =>
                      setNewOrderForm({ ...newOrderForm, proveedor: e.target.value })
                    }
                    placeholder="Vix Spa / Agrosuper"
                    className={inputBase}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                    Fecha Emisión
                  </label>
                  <input
                    type="date"
                    required
                    value={newOrderForm.fecha}
                    onChange={(e) => setNewOrderForm({ ...newOrderForm, fecha: e.target.value })}
                    className={`${inputBase} font-mono`}
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                    Responsable Bodega / Receptor
                  </label>
                  <input
                    type="text"
                    required
                    value={newOrderForm.quienRecibe}
                    onChange={(e) =>
                      setNewOrderForm({ ...newOrderForm, quienRecibe: e.target.value })
                    }
                    className={inputBase}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xs">
                    Alimentos Solicitados ({newOrderForm.items.length})
                  </h4>
                  <button
                    type="button"
                    onClick={handleAddNewOrderRow}
                    className="text-xs font-medium text-[#0071E3] dark:text-[#2997FF] bg-[#0071E3]/[0.08] dark:bg-[#2997FF]/15 hover:bg-[#0071E3]/[0.14] dark:hover:bg-[#2997FF]/25 px-3 py-1 rounded-full transition-colors cursor-pointer"
                  >
                    + Agregar Alimento
                  </button>
                </div>

                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                  {newOrderForm.items.map((it, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-12 gap-2 bg-[#F5F5F7] dark:bg-[#161617] border border-transparent dark:border-white/[0.06] p-2.5 rounded-2xl items-center"
                    >
                      <div className="col-span-5">
                        <input
                          type="text"
                          required
                          list="oc-catalog-suggestions"
                          placeholder="Alimento o producto..."
                          value={it.producto}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNewOrderForm((prev) => {
                              const next = [...prev.items];
                              next[idx].producto = val;
                              return { ...prev, items: next };
                            });
                          }}
                          className={`${inputBase} font-medium`}
                        />
                      </div>

                      <div className="col-span-2">
                        <input
                          type="text"
                          placeholder="Unidad"
                          value={it.unidadMedida}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNewOrderForm((prev) => {
                              const next = [...prev.items];
                              next[idx].unidadMedida = val;
                              return { ...prev, items: next };
                            });
                          }}
                          className={inputBase}
                        />
                      </div>

                      <div className="col-span-2">
                        <input
                          type="number"
                          step="any"
                          min="1"
                          placeholder="Cant."
                          value={it.cantidad}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setNewOrderForm((prev) => {
                              const next = [...prev.items];
                              next[idx].cantidad = val;
                              next[idx].valorTotal = Math.round(val * next[idx].valorUnitario);
                              return { ...prev, items: next };
                            });
                          }}
                          className={`${inputBase} text-center font-semibold text-[#0071E3] dark:text-[#2997FF] tabular-nums`}
                        />
                      </div>

                      <div className="col-span-2">
                        <input
                          type="number"
                          min="0"
                          placeholder="Unit. $"
                          value={it.valorUnitario}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setNewOrderForm((prev) => {
                              const next = [...prev.items];
                              next[idx].valorUnitario = val;
                              next[idx].valorTotal = Math.round(next[idx].cantidad * val);
                              return { ...prev, items: next };
                            });
                          }}
                          className={`${inputBase} text-right tabular-nums`}
                        />
                      </div>

                      <div className="col-span-1 text-center">
                        {newOrderForm.items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveNewOrderRow(idx)}
                            className="p-1 text-[#86868B] hover:text-[#D70015] dark:hover:text-[#FF453A] rounded cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <datalist id="oc-catalog-suggestions">
                  {MASTER_CATALOG.map((cat, idx) => (
                    <option key={idx} value={cat.producto} />
                  ))}
                </datalist>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-black/[0.08] dark:border-white/[0.10]">
                <button
                  type="button"
                  onClick={() => setIsNewOrderModalOpen(false)}
                  className="px-4 py-2 rounded-full text-[#1D1D1F] dark:text-[#F5F5F7] bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] font-medium cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium px-6 py-2 rounded-full cursor-pointer transition-colors"
                >
                  Crear Orden de Compra
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Registrar Recepción */}
      {isReceiptModalOpen && targetOrderForReceipt && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#1C1C1E] rounded-3xl max-w-3xl w-full p-6 sm:p-8 shadow-2xl border border-black/[0.08] dark:border-white/[0.12] max-h-[90vh] overflow-y-auto space-y-5 text-[#1D1D1F] dark:text-[#F5F5F7]">
            <div className="flex items-center justify-between pb-4 border-b border-black/[0.08] dark:border-white/[0.10]">
              <div>
                <span className="text-xs font-medium text-[#0071E3] dark:text-[#2997FF]">
                  Recepción de Alimentos
                </span>
                <h3 className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] text-lg tracking-[-0.02em]">
                  Registrar Entrega · {targetOrderForReceipt.numeroOrdenCompra}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsReceiptModalOpen(false)}
                className="p-2 rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {modalError && (
              <div className="p-3 rounded-2xl bg-[#FEF2F2] dark:bg-[#FF453A]/10 border border-[#FECACA] dark:border-[#FF453A]/30 text-[#991B1B] dark:text-[#FF453A] text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[#D70015] dark:text-[#FF453A] shrink-0" />
                <span>{modalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveReceipt} className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F5F5F7] dark:bg-[#161617] border border-transparent dark:border-white/[0.08] p-4 rounded-2xl">
                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                    Tipo Documento
                  </label>
                  <select
                    value={receiptForm.tipoDocumento}
                    onChange={(e) =>
                      setReceiptForm({
                        ...receiptForm,
                        tipoDocumento: e.target.value as DocumentType,
                      })
                    }
                    className={`${inputBase} font-medium cursor-pointer`}
                  >
                    <option value="GUIA">Guía de Despacho</option>
                    <option value="FACTURA">Factura Electrónica</option>
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                    N° Folio
                  </label>
                  <input
                    type="text"
                    required
                    value={receiptForm.numeroDocumento}
                    onChange={(e) =>
                      setReceiptForm({ ...receiptForm, numeroDocumento: e.target.value })
                    }
                    placeholder="GD-8821"
                    className={`${inputBase} font-mono font-semibold`}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                    Fecha Recepción
                  </label>
                  <input
                    type="date"
                    required
                    value={receiptForm.fecha}
                    onChange={(e) => setReceiptForm({ ...receiptForm, fecha: e.target.value })}
                    className={`${inputBase} font-mono`}
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                    Quién Recibe (Responsable)
                  </label>
                  <input
                    type="text"
                    required
                    value={receiptForm.quienRecibe}
                    onChange={(e) =>
                      setReceiptForm({ ...receiptForm, quienRecibe: e.target.value })
                    }
                    className={inputBase}
                  />
                </div>
              </div>

              <div>
                <p className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xs mb-2.5">
                  Cantidades entregadas físicamente
                </p>

                <div className="overflow-x-auto border border-black/[0.08] dark:border-white/[0.10] rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F5F5F7] dark:bg-[#1D1D1F] text-[#6E6E73] dark:text-[#A1A1A6] font-semibold text-[10.5px] uppercase tracking-wider border-b border-black/[0.08] dark:border-white/[0.10]">
                      <tr>
                        <th className="p-3">Alimento</th>
                        <th className="p-3 text-center">Solicitado</th>
                        <th className="p-3 text-center text-[#D70015] dark:text-[#FF453A]">
                          Pendiente
                        </th>
                        <th className="p-3 text-center text-[#0071E3] dark:text-[#2997FF]">
                          Recibido Hoy
                        </th>
                        <th className="p-3">Vencimiento</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08] bg-white dark:bg-[#161617]">
                      {receiptForm.items.map((it, idx) => (
                        <tr
                          key={idx}
                          className="hover:bg-[#F5F5F7]/50 dark:hover:bg-[#242426]/60"
                        >
                          <td className="p-3 font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                            {it.producto}
                            <span className="text-[#6E6E73] dark:text-[#A1A1A6] text-[11px] block font-normal">
                              {it.unidadMedida}
                            </span>
                          </td>
                          <td className="p-3 text-center text-[#6E6E73] dark:text-[#A1A1A6] tabular-nums">
                            {it.cantidadSolicitada}
                          </td>
                          <td className="p-3 text-center font-semibold text-[#D70015] dark:text-[#FF453A] tabular-nums">
                            {it.cantidadPendiente}
                          </td>
                          <td className="p-2.5 text-center">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={it.cantidadRecibidaAhora}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setReceiptForm((prev) => {
                                  const next = [...prev.items];
                                  next[idx].cantidadRecibidaAhora = val;
                                  return { ...prev, items: next };
                                });
                              }}
                              className="w-24 px-2 py-1.5 bg-[#0071E3]/[0.06] dark:bg-[#2997FF]/15 border border-[#0071E3]/30 dark:border-[#2997FF]/40 rounded-xl text-center font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums focus:bg-white dark:focus:bg-[#242426] focus:border-[#0071E3] dark:focus:border-[#2997FF] focus:outline-none"
                            />
                          </td>
                          <td className="p-2.5">
                            <input
                              type="date"
                              value={it.fechaVencimiento}
                              onChange={(e) => {
                                const val = e.target.value;
                                setReceiptForm((prev) => {
                                  const next = [...prev.items];
                                  next[idx].fechaVencimiento = val;
                                  return { ...prev, items: next };
                                });
                              }}
                              className={`${inputBase} font-mono`}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-black/[0.08] dark:border-white/[0.10]">
                <button
                  type="button"
                  onClick={() => setIsReceiptModalOpen(false)}
                  className="px-4 py-2 rounded-full text-[#1D1D1F] dark:text-[#F5F5F7] bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] font-medium cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium px-6 py-2 rounded-full cursor-pointer transition-colors"
                >
                  Guardar Recepción
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Vincular Documentos Existentes */}
      {isLinkModalOpen && targetOrderForLinking && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#1C1C1E] rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-black/[0.08] dark:border-white/[0.12] max-h-[90vh] overflow-y-auto space-y-5 text-[#1D1D1F] dark:text-[#F5F5F7]">
            <div className="flex items-center justify-between pb-4 border-b border-black/[0.08] dark:border-white/[0.10]">
              <div>
                <span className="text-xs font-medium text-[#0071E3] dark:text-[#2997FF]">
                  Asociación de Registros
                </span>
                <h3 className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] text-lg tracking-[-0.02em]">
                  Vincular a {targetOrderForLinking.numeroOrdenCompra}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsLinkModalOpen(false)}
                className="p-2 rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
              Selecciona las Guías o Facturas ya ingresadas para asociarlas a esta Orden de Compra:
            </p>

            <div className="space-y-2 max-h-64 overflow-y-auto rounded-2xl p-2 bg-[#F5F5F7] dark:bg-[#161617] border border-transparent dark:border-white/[0.08]">
              {unlinkedItems.length === 0 ? (
                <p className="text-xs text-[#86868B] p-6 text-center">
                  No hay documentos sin vincular en el inventario.
                </p>
              ) : (
                unlinkedItems.map((item) => {
                  const isSelected = selectedUnlinkedIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-center justify-between p-3 rounded-xl border text-xs cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-white dark:bg-[#242426] border-[#0071E3] dark:border-[#2997FF] ring-1 ring-[#0071E3] dark:ring-[#2997FF]'
                          : 'bg-white dark:bg-[#1C1C1E] border-transparent dark:border-white/[0.06] hover:border-black/15 dark:hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedUnlinkedIds((prev) => [...prev, item.id]);
                            } else {
                              setSelectedUnlinkedIds((prev) =>
                                prev.filter((id) => id !== item.id)
                              );
                            }
                          }}
                          className="w-4 h-4 accent-[#0071E3] dark:accent-[#2997FF] rounded"
                        />
                        <div>
                          <strong className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                            {item.producto}
                          </strong>
                          <div className="text-[11px] text-[#6E6E73] dark:text-[#A1A1A6] tabular-nums">
                            <span className="font-mono">{item.numeroDocumento}</span> (
                            {item.tipoDocumento}) · {item.cantidad} {item.unidadMedida} ·{' '}
                            {item.fecha}
                          </div>
                        </div>
                      </div>
                      <span className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] tabular-nums">
                        ${item.valorTotal.toLocaleString('es-CL')}
                      </span>
                    </label>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-4 border-t border-black/[0.08] dark:border-white/[0.10]">
              <button
                type="button"
                onClick={() => setIsLinkModalOpen(false)}
                className="px-4 py-2 rounded-full text-[#1D1D1F] dark:text-[#F5F5F7] bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] font-medium cursor-pointer text-xs transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={selectedUnlinkedIds.length === 0}
                onClick={handleConfirmLink}
                className={`px-5 py-2 rounded-full font-medium text-xs transition-colors cursor-pointer ${
                  selectedUnlinkedIds.length === 0
                    ? 'bg-[#F5F5F7] dark:bg-[#242426] text-[#86868B] cursor-not-allowed'
                    : 'bg-[#0071E3] hover:bg-[#0077ED] text-white'
                }`}
              >
                Vincular ({selectedUnlinkedIds.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Editar Orden de Compra */}
      {isEditOrderModalOpen && editingOrderSummary && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/75 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white dark:bg-[#1C1C1E] rounded-3xl max-w-4xl w-full p-6 sm:p-8 shadow-2xl border border-black/[0.08] dark:border-white/[0.12] max-h-[92vh] overflow-y-auto space-y-5 text-[#1D1D1F] dark:text-[#F5F5F7]">
            <div className="flex items-center justify-between pb-4 border-b border-black/[0.08] dark:border-white/[0.10]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-[#1D1D1F] dark:bg-[#F5F5F7] text-white dark:text-[#1D1D1F] rounded-2xl flex items-center justify-center">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-[#1D1D1F] dark:text-[#F5F5F7] text-lg tracking-[-0.02em]">
                    Editar Orden {editingOrderSummary.numeroOrdenCompra}
                  </h3>
                  <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
                    Ajusta productos, cantidades, precios unitarios y monto total comprometido
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditOrderModalOpen(false)}
                className="p-2 rounded-full bg-[#F5F5F7] dark:bg-[#2C2C2E] text-[#6E6E73] dark:text-[#A1A1A6] hover:text-[#1D1D1F] dark:hover:text-[#F5F5F7] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditOrder} className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F5F5F7] dark:bg-[#161617] border border-transparent dark:border-white/[0.08] p-4 rounded-2xl">
                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                    N° Orden Compra
                  </label>
                  <input
                    type="text"
                    required
                    value={editOrderForm.numeroOrdenCompra}
                    onChange={(e) =>
                      setEditOrderForm({ ...editOrderForm, numeroOrdenCompra: e.target.value })
                    }
                    className={`${inputBase} font-mono font-semibold`}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                    Proveedor
                  </label>
                  <input
                    type="text"
                    required
                    value={editOrderForm.proveedor}
                    onChange={(e) =>
                      setEditOrderForm({ ...editOrderForm, proveedor: e.target.value })
                    }
                    className={inputBase}
                  />
                </div>

                <div>
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                    Fecha Emisión
                  </label>
                  <input
                    type="date"
                    required
                    value={editOrderForm.fecha}
                    onChange={(e) =>
                      setEditOrderForm({ ...editOrderForm, fecha: e.target.value })
                    }
                    className={`${inputBase} font-mono`}
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block font-medium text-[#6E6E73] dark:text-[#A1A1A6] mb-1">
                    Responsable Receptor
                  </label>
                  <input
                    type="text"
                    required
                    value={editOrderForm.quienRecibe}
                    onChange={(e) =>
                      setEditOrderForm({ ...editOrderForm, quienRecibe: e.target.value })
                    }
                    className={inputBase}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <h4 className="font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] text-xs flex items-center gap-1.5">
                    <ShoppingBag className="w-4 h-4 text-[#0071E3] dark:text-[#2997FF]" />
                    <span>Alimentos y Montos ({editOrderForm.items.length})</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setEditOrderForm((prev) => ({
                        ...prev,
                        items: [
                          ...prev.items,
                          {
                            producto: '',
                            unidadMedida: 'kilogramo',
                            cantidad: 10,
                            valorUnitario: 1000,
                            porcentajeIva: 19,
                            valorTotal: 10000,
                            fechaVencimiento: '',
                            observaciones: '',
                          },
                        ],
                      }));
                    }}
                    className="text-xs font-medium text-[#0071E3] dark:text-[#2997FF] bg-[#0071E3]/[0.08] dark:bg-[#2997FF]/15 hover:bg-[#0071E3]/[0.14] dark:hover:bg-[#2997FF]/25 px-3 py-1 rounded-full transition-colors cursor-pointer"
                  >
                    + Agregar Producto
                  </button>
                </div>

                <div className="overflow-x-auto border border-black/[0.08] dark:border-white/[0.10] rounded-2xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F5F5F7] dark:bg-[#1D1D1F] text-[#6E6E73] dark:text-[#A1A1A6] font-semibold text-[10.5px] uppercase tracking-wider border-b border-black/[0.08] dark:border-white/[0.10]">
                      <tr>
                        <th className="p-2.5 min-w-[180px]">Producto / Alimento</th>
                        <th className="p-2.5 w-24">Unidad</th>
                        <th className="p-2.5 w-24 text-center">Cantidad</th>
                        <th className="p-2.5 w-28 text-right">Unitario ($)</th>
                        <th className="p-2.5 w-20 text-center">IVA</th>
                        <th className="p-2.5 w-36 text-right text-[#0071E3] dark:text-[#2997FF]">
                          Total ($)
                        </th>
                        <th className="p-2.5 w-10 text-center"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] dark:divide-white/[0.08] bg-white dark:bg-[#161617]">
                      {editOrderForm.items.map((it, idx) => (
                        <tr
                          key={idx}
                          className="hover:bg-[#F5F5F7]/50 dark:hover:bg-[#242426]/60"
                        >
                          <td className="p-2">
                            <input
                              type="text"
                              required
                              list="oc-catalog-suggestions"
                              value={it.producto}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditOrderForm((prev) => {
                                  const next = [...prev.items];
                                  next[idx].producto = val;
                                  return { ...prev, items: next };
                                });
                              }}
                              className={`${inputBase} font-medium`}
                              placeholder="Nombre alimento..."
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="text"
                              value={it.unidadMedida}
                              onChange={(e) => {
                                const val = e.target.value;
                                setEditOrderForm((prev) => {
                                  const next = [...prev.items];
                                  next[idx].unidadMedida = val;
                                  return { ...prev, items: next };
                                });
                              }}
                              className={inputBase}
                              placeholder="kg, un..."
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={it.cantidad}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setEditOrderForm((prev) => {
                                  const next = [...prev.items];
                                  next[idx].cantidad = val;
                                  if (next[idx].valorUnitario > 0) {
                                    next[idx].valorTotal = Math.round(
                                      val * next[idx].valorUnitario
                                    );
                                  }
                                  return { ...prev, items: next };
                                });
                              }}
                              className={`${inputBase} text-center font-semibold tabular-nums`}
                            />
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0"
                              value={it.valorUnitario}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setEditOrderForm((prev) => {
                                  const next = [...prev.items];
                                  next[idx].valorUnitario = val;
                                  next[idx].valorTotal = Math.round(next[idx].cantidad * val);
                                  return { ...prev, items: next };
                                });
                              }}
                              className={`${inputBase} text-right tabular-nums`}
                            />
                          </td>
                          <td className="p-2 text-center">
                            <select
                              value={it.porcentajeIva}
                              onChange={(e) => {
                                const iva = Number(e.target.value);
                                setEditOrderForm((prev) => {
                                  const next = [...prev.items];
                                  next[idx].porcentajeIva = iva;
                                  return { ...prev, items: next };
                                });
                              }}
                              className={`${inputBase} text-center tabular-nums`}
                            >
                              <option value={19}>19%</option>
                              <option value={0}>0%</option>
                            </select>
                          </td>
                          <td className="p-2">
                            <input
                              type="number"
                              min="0"
                              value={it.valorTotal}
                              onChange={(e) => {
                                const total = Number(e.target.value);
                                setEditOrderForm((prev) => {
                                  const next = [...prev.items];
                                  next[idx].valorTotal = total;
                                  const cant = next[idx].cantidad || 1;
                                  if (cant > 0 && next[idx].valorUnitario === 0) {
                                    next[idx].valorUnitario = Math.round(total / cant);
                                  }
                                  return { ...prev, items: next };
                                });
                              }}
                              className={`${inputBase} text-right font-semibold text-[#0071E3] dark:text-[#2997FF] tabular-nums`}
                            />
                          </td>
                          <td className="p-2 text-center">
                            {editOrderForm.items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (it.id && onDeleteItem) {
                                    onDeleteItem(it.id);
                                  }
                                  setEditOrderForm((prev) => ({
                                    ...prev,
                                    items: prev.items.filter((_, i) => i !== idx),
                                  }));
                                }}
                                className="p-1 text-[#86868B] hover:text-[#D70015] dark:hover:text-[#FF453A] rounded cursor-pointer"
                                title="Eliminar ítem"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-[#F5F5F7] dark:bg-[#1D1D1F] border-t border-black/[0.1] dark:border-white/[0.10] font-semibold">
                      <tr>
                        <td
                          colSpan={5}
                          className="p-3 text-right text-xs text-[#6E6E73] dark:text-[#A1A1A6]"
                        >
                          Monto Total Comprometido
                        </td>
                        <td className="p-3 text-right text-sm font-bold text-[#1D1D1F] dark:text-[#F5F5F7] whitespace-nowrap tabular-nums">
                          $
                          {editOrderForm.items
                            .reduce((sum, item) => sum + (Number(item.valorTotal) || 0), 0)
                            .toLocaleString('es-CL')}{' '}
                          CLP
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-black/[0.08] dark:border-white/[0.10]">
                <div className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] tabular-nums">
                  Total:{' '}
                  <strong className="text-[#1D1D1F] dark:text-[#F5F5F7] font-semibold">
                    $
                    {editOrderForm.items
                      .reduce((sum, item) => sum + (Number(item.valorTotal) || 0), 0)
                      .toLocaleString('es-CL')}{' '}
                    CLP
                  </strong>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsEditOrderModalOpen(false)}
                    className="px-4 py-2 rounded-full text-[#1D1D1F] dark:text-[#F5F5F7] bg-[#F5F5F7] dark:bg-[#242426] hover:bg-[#E8E8ED] dark:hover:bg-[#2C2C2E] font-medium cursor-pointer transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="bg-[#0071E3] hover:bg-[#0077ED] text-white font-medium px-6 py-2 rounded-full cursor-pointer transition-colors"
                  >
                    Guardar Cambios
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
