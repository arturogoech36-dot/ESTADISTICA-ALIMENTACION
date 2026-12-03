export type DocumentType = 'GUIA' | 'FACTURA' | 'ORDEN_COMPRA';

export type PurchaseOrderStatus = 'COMPLETADA' | 'PARCIAL' | 'PENDIENTE';

export interface InventoryItem {
  id: string;
  fecha: string; // YYYY-MM-DD
  tipoDocumento: DocumentType;
  numeroDocumento: string; // e.g. "FAC-1029", "GD-8841"
  numeroOrdenCompra?: string; // e.g. "OC-2026-042", "6423-112-CM24" - vinculación con Orden de Compra
  proveedor: string; // e.g. "Vix Spa", "Carozzi"
  producto: string; // e.g. "Zapallo italiano fresco"
  unidadMedida: string; // e.g. "gramaje entre 350 a 400 gramos", "kilogramo", "unidad"
  cantidad: number;
  quienRecibe: string; // e.g. "Ana Maritza Flores Sánchez", "Vix Spa"
  fechaVencimiento: string; // YYYY-MM-DD
  valorUnitario: number; // e.g. 1500
  porcentajeIva: number; // e.g. 19
  valorTotal: number; // Monto total de la línea (en CLP)
  observaciones: string;
  creadoEn?: string;
}

export interface CatalogItem {
  id: string;
  codigo?: string;
  producto: string;
  formatoSolicitado: string;
  categoria?: string;
}

export interface DocumentScanResult {
  tipoDocumento: DocumentType;
  numeroDocumento: string;
  numeroOrdenCompra?: string;
  proveedor: string;
  fecha: string;
  quienRecibe: string;
  items: Array<{
    producto: string;
    unidadMedida: string;
    cantidad: number;
    fechaVencimiento: string;
    valorUnitario: number;
    porcentajeIva: number;
    valorTotal: number;
    observaciones: string;
  }>;
}

export interface InventoryFilter {
  searchQuery: string;
  producto: string;
  tipoDocumento: DocumentType | 'TODOS';
  numeroOrdenCompra?: string;
  quienRecibe: string;
  fechaInicio: string;
  fechaFin: string;
}

export interface LinkedReceptionDoc {
  id: string;
  tipoDocumento: DocumentType;
  numeroDocumento: string;
  fecha: string;
  quienRecibe: string;
  itemsCount: number;
  totalCantidad: number;
  totalMonto: number;
  items: Array<{
    producto: string;
    unidadMedida: string;
    cantidad: number;
    valorUnitario: number;
    valorTotal: number;
    fechaVencimiento?: string;
    observaciones?: string;
  }>;
}

export interface PurchaseOrderItemProgress {
  producto: string;
  unidadMedida: string;
  cantidadSolicitada: number;
  cantidadRecibida: number;
  cantidadPendiente: number;
  porcentajeCumplimiento: number;
  valorUnitario: number;
  valorTotalSolicitado: number;
  valorTotalRecibido: number;
  estado: 'COMPLETADA' | 'PARCIAL' | 'PENDIENTE';
  recepciones: Array<{
    tipoDocumento: DocumentType;
    numeroDocumento: string;
    fecha: string;
    cantidad: number;
    quienRecibe: string;
    fechaVencimiento?: string;
  }>;
}

export interface PurchaseOrderSummary {
  numeroOrdenCompra: string;
  proveedor: string;
  fechaEmision: string;
  fechaUltimaRecepcion?: string;
  quienRecibeDefault: string;
  observaciones: string;
  estado: PurchaseOrderStatus;
  porcentajeCumplimientoTotal: number;
  totalItemsDistintos: number;
  itemsCompletados: number;
  itemsParciales: number;
  itemsPendientes: number;
  totalCantidadSolicitada: number;
  totalCantidadRecibida: number;
  totalCantidadPendiente: number;
  totalMontoSolicitado: number;
  totalMontoRecibido: number;
  totalMontoPendiente: number;
  items: PurchaseOrderItemProgress[];
  documentosVinculados: LinkedReceptionDoc[];
}
