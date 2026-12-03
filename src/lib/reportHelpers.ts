import { InventoryItem } from '../types';
import { MASTER_CATALOG } from '../data/masterCatalog';

export type CategoryKey = 
  | 'TODOS'
  | 'ABARROTES'
  | 'VERDURAS_VEGETALES'
  | 'FRUTAS'
  | 'YOGURT_LACTEOS'
  | 'OTROS';

export interface CategoryOption {
  key: CategoryKey;
  label: string;
  icon: string;
  description: string;
  color: string;
}

export const CATEGORY_OPTIONS: CategoryOption[] = [
  {
    key: 'TODOS',
    label: 'Consolidado General (Todos los Productos)',
    icon: 'Package',
    description: 'Resumen completo de todas las recepciones de alimentos',
    color: 'emerald',
  },
  {
    key: 'ABARROTES',
    label: 'Abarrotes y Granos',
    icon: 'Wheat',
    description: 'Azúcar, harina, legumbres, fideos, aceites, sal, condimentos, cereales, etc.',
    color: 'amber',
  },
  {
    key: 'VERDURAS_VEGETALES',
    label: 'Verduras y Vegetales Frescos',
    icon: 'Carrot',
    description: 'Zapallos, betarragas, apio, cebolla, pimentón, brócoli, papas, coliflor, etc.',
    color: 'green',
  },
  {
    key: 'FRUTAS',
    label: 'Frutas de Estación y Deshidratados',
    icon: 'Apple',
    description: 'Limones, naranjas, duraznos, ciruelas, piñas, melones, kiwis, huesillos, etc.',
    color: 'orange',
  },
  {
    key: 'YOGURT_LACTEOS',
    label: 'Yogurt, Leches y Lácteos',
    icon: 'Milk',
    description: 'Leches saborizadas, enteras, yogurt, quesos, quesillos, cremas, mantequillas.',
    color: 'blue',
  },
  {
    key: 'OTROS',
    label: 'Otros (Carnes, Pescados y Varios)',
    icon: 'Fish',
    description: 'Carnes de vacuno, aves, jurel, atún en conserva, congelados y varios.',
    color: 'purple',
  },
];

/**
 * Categorizes an inventory item based on its product name, matching against
 * Master Catalog or applying rule-based keyword matching.
 */
export function getItemCategory(item: InventoryItem): CategoryKey {
  const name = item.producto.toLowerCase().trim();

  // Check master catalog first for exact or partial category match
  const catalogMatch = MASTER_CATALOG.find(
    (c) => c.producto.toLowerCase().trim() === name || name.includes(c.producto.toLowerCase().trim())
  );

  if (catalogMatch?.categoria) {
    const cat = catalogMatch.categoria.toLowerCase();
    if (cat.includes('lácteo') || cat.includes('lacteo') || cat.includes('yogurt') || cat.includes('leche')) {
      return 'YOGURT_LACTEOS';
    }
    if (cat.includes('verdura') || cat.includes('vegetal') || cat.includes('hortaliza')) {
      return 'VERDURAS_VEGETALES';
    }
    if (cat.includes('fruta') || cat.includes('deshidratado') || cat.includes('seco')) {
      return 'FRUTAS';
    }
    if (cat.includes('abarrote') || cat.includes('grano') || cat.includes('cereal') || cat.includes('condimento') || cat.includes('galleta')) {
      return 'ABARROTES';
    }
  }

  // Keyword rules
  if (/leche|yogur|yogurt|queso|quesillo|mantequilla|crema|nestle|lonco/i.test(name)) {
    return 'YOGURT_LACTEOS';
  }

  if (/zapallo|betarraga|apio|cilantro|perejil|cebolla|brócoli|brocoli|coliflor|albahaca|papa|pimentón|pimenton|lechuga|zanahoria|tomate|ajo|espinaca|acelga|choclo|mote|mote/i.test(name)) {
    return 'VERDURAS_VEGETALES';
  }

  if (/limón|limon|ciruela|durazno|naranja|melón|melon|piña|pina|kiwi|manzana|plátano|platano|frutilla|uva|pera|huesillo|nectarin|fruta|compota/i.test(name)) {
    return 'FRUTAS';
  }

  if (/azúcar|azucar|sal|té|te|café|cafe|harina|fideo|arroz|aceite|galleta|cereal|legumbre|lenteja|poroto|garbanzo|mermelada|abarrote|sachet|excelsior|mckay|costa/i.test(name)) {
    return 'ABARROTES';
  }

  return 'OTROS';
}

/**
 * Filter inventory items by category key and optional date filters
 */
export function filterInventoryByCategory(
  items: InventoryItem[],
  categoryKey: CategoryKey,
  fechaInicio?: string,
  fechaFin?: string
): InventoryItem[] {
  return items.filter((item) => {
    // Only physical receptions (Facturas y Guías) belong to food consumption reports
    if (item.tipoDocumento === 'ORDEN_COMPRA') return false;

    // Category match
    if (categoryKey !== 'TODOS') {
      const itemCat = getItemCategory(item);
      if (itemCat !== categoryKey) return false;
    }

    // Date filters
    if (fechaInicio && item.fecha < fechaInicio) return false;
    if (fechaFin && item.fecha > fechaFin) return false;

    return true;
  });
}

/**
 * Format email subject line for HAH report
 */
export function generateEmailSubject(categoryKey: CategoryKey, dateLabel: string): string {
  const catLabel = CATEGORY_OPTIONS.find((c) => c.key === categoryKey)?.label || 'General';
  return `[HAH HOSPITAL ALTO HOSPICIO - UNIDAD ALIMENTACIÓN] Respaldo de Recepción e Inventario: ${catLabel} (${dateLabel})`;
}

/**
 * Generate plain text report body for copy to email or mailto link
 */
export function generateEmailBody(
  items: InventoryItem[],
  categoryKey: CategoryKey,
  recipients: string[],
  notes: string = ''
): string {
  const catOption = CATEGORY_OPTIONS.find((c) => c.key === categoryKey);
  const catName = catOption?.label || 'General';
  const nowStr = new Date().toLocaleString('es-CL');

  const totalMonto = items.reduce((acc, i) => acc + (i.valorTotal || 0), 0);
  const totalItems = items.reduce((acc, i) => acc + (i.cantidad || 0), 0);

  let body = `====================================================\n`;
  body += `  HAH HOSPITAL ALTO HOSPICIO - UNIDAD DE ALIMENTACIÓN\n`;
  body += `  RESPONSABLE: ARTURO GÓMEZ ECHEGOYEN (BODEGA TRÁNSITO)\n`;
  body += `        INFORME Y RESPALDO DE INVENTARIO DE ALIMENTOS\n`;
  body += `====================================================\n\n`;
  body += `Fecha de Emisión: ${nowStr}\n`;
  body += `Categoría de Alimentos: ${catName}\n`;
  body += `Destinatarios Oficiales: ${recipients.join(', ')}\n\n`;

  body += `----------------------------------------------------\n`;
  body += `  RESUMEN EJECUTIVO\n`;
  body += `----------------------------------------------------\n`;
  body += `- Registros Evaluados: ${items.length} entregas/lotes\n`;
  body += `- Cantidad Total de Alimentos Recepcionados: ${totalItems.toLocaleString('es-CL')} unidades/kilos\n`;
  body += `- Monto Total Invertido: $${totalMonto.toLocaleString('es-CL')} CLP (IVA incluido)\n\n`;

  if (notes.trim()) {
    body += `Observaciones de la Jefatura:\n${notes}\n\n`;
  }

  body += `----------------------------------------------------\n`;
  body += `  DETALLE DE RECEPCIÓN POR PRODUCTO\n`;
  body += `----------------------------------------------------\n`;

  items.forEach((item, index) => {
    body += `${index + 1}. [${item.fecha}] ${item.producto.toUpperCase()}\n`;
    body += `   - Cantidad: ${item.cantidad} (${item.unidadMedida})\n`;
    body += `   - Documento: ${item.tipoDocumento} N° ${item.numeroDocumento} | Prov: ${item.proveedor}\n`;
    body += `   - Recibido por: ${item.quienRecibe}\n`;
    body += `   - Vencimiento: ${item.fechaVencimiento || 'N/A'}\n`;
    body += `   - Valor Total: $${item.valorTotal.toLocaleString('es-CL')} CLP\n`;
    if (item.observaciones) body += `   - Obs: ${item.observaciones}\n`;
    body += `\n`;
  });

  body += `====================================================\n`;
  body += `Documento generado automáticamente por el Sistema de Inventario Estadístico de HAH HOSPITAL ALTO HOSPICIO.\n`;
  body += `Para revisiones o respaldos en vivo, consulte la Planilla de Google Sheets sincronizada.\n`;

  return body;
}

