import { InventoryItem, PurchaseOrderSummary, PurchaseOrderItemProgress, LinkedReceptionDoc, PurchaseOrderStatus } from '../types';

/**
 * Stopwords, units, packaging types, and quality descriptors to ignore when matching food produce identity
 */
const FOOD_STOPWORDS = new Set([
  // Units and quantities
  'kilo', 'kilos', 'k', 'kg', 'kgs', 'kl', 'kls', 'gramo', 'gramos', 'gr', 'grs', 'g',
  'litro', 'litros', 'lt', 'lts', 'l', 'cc', 'ml',
  'unidad', 'unidades', 'un', 'und', 'uds', 'ud', 'u',
  'pqte', 'paquete', 'paquetes', 'malla', 'mallas', 'bolsa', 'bolsas', 'atado', 'atados',
  'bandeja', 'bandejas', 'caja', 'cajas', 'saco', 'sacos', 'display', 'displayes', 'pote', 'potes',
  'granel', 'aprox', 'aproximado', 'aproximada', 'aproximados', 'aproximadas',

  // Quality, state, processing, region descriptors
  'primera', '1ra', '1era', 'segunda', '2da', 'tercera', '3ra',
  'fresco', 'fresca', 'frescos', 'frescas',
  'procesado', 'procesada', 'procesados', 'procesadas',
  'lavado', 'lavada', 'lavados', 'lavadas',
  'maduro', 'madura', 'maduros', 'maduras',
  'verde', 'verdes', 'congelado', 'congelada', 'congelados', 'congeladas',
  'picado', 'picada', 'picados', 'picadas',
  'entero', 'entera', 'enteros', 'enteras',
  'regional', 'region', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi',
  'seleccion', 'seleccionado', 'seleccionada', 'premium', 'nacional', 'importado', 'importada',
  'chica', 'chico', 'chicas', 'chicos', 'grande', 'grandes', 'mediano', 'mediana', 'medianos', 'medianas',
  'pequena', 'pequeno', 'pequenas', 'pequenos',

  // Articles, prepositions, conjunctions, symbols
  'x', 'de', 'la', 'el', 'en', 'los', 'las', 'un', 'una', 'unos', 'unas',
  'con', 'sin', 'para', 'por', 'sobre', 'del', 'al', 'rs', 'y', 'e', 'o', 'u', 'a',
]);

/**
 * Food stems and dictionary mappings for Chilean institutional food service
 */
const FOOD_STEM_DICTIONARY: Record<string, string> = {
  papas: 'papa',
  patatas: 'papa',
  patata: 'papa',
  zanahorias: 'zanahoria',
  tomates: 'tomate',
  manzanas: 'manzana',
  peras: 'pera',
  espinacas: 'espinaca',
  acelgas: 'acelga',
  zapallos: 'zapallo',
  platanos: 'platano',
  limones: 'limon',
  cebollas: 'cebolla',
  naranjas: 'naranja',
  huevos: 'huevo',
  lechugas: 'lechuga',
  pepinos: 'pepino',
  pimentones: 'pimenton',
  pimientos: 'pimenton',
  pimiento: 'pimenton',
  betarragas: 'betarraga',
  remolachas: 'betarraga',
  remolacha: 'betarraga',
  choclos: 'choclo',
  maices: 'choclo',
  maiz: 'choclo',
  porotos: 'poroto',
  frijoles: 'poroto',
  lentejas: 'lenteja',
  garbanzos: 'garbanzo',
  arvejas: 'arveja',
  habas: 'haba',
  cilantros: 'cilantro',
  perejiles: 'perejil',
  albahacas: 'albahaca',
  ajos: 'ajo',
  frutillas: 'frutilla',
  fresas: 'frutilla',
  uvas: 'uva',
  melones: 'melon',
  sandias: 'sandia',
  duraznos: 'durazno',
  damascos: 'damasco',
  ciruelas: 'ciruela',
  paltas: 'palta',
  aguacates: 'palta',
  carnes: 'carne',
  pollos: 'pollo',
  pescados: 'pescado',
  atunes: 'atun',
  leches: 'leche',
  quesos: 'queso',
  yogures: 'yogur',
  yogurts: 'yogur',
  panes: 'pan',
  harinas: 'harina',
  arroces: 'arroz',
  fideos: 'fideo',
  pastas: 'fideo',
  aceites: 'aceite',
  azucares: 'azucar',
  sales: 'sal',
};

/**
 * Normalizes a word and stems plurals to singular in Spanish
 */
export function stemFoodWord(word: string): string {
  const w = (word || '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');

  if (w.length <= 2) return w;

  if (FOOD_STEM_DICTIONARY[w]) {
    return FOOD_STEM_DICTIONARY[w];
  }

  // General Spanish plural rules
  if (w.endsWith('ces')) return w.slice(0, -3) + 'z';
  if (w.endsWith('ones')) return w.slice(0, -4) + 'on';
  if (w.endsWith('anes')) return w.slice(0, -4) + 'an';
  if (w.endsWith('ines')) return w.slice(0, -4) + 'in';
  if (w.endsWith('es') && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) return w.slice(0, -1);

  return w;
}

/**
 * Normalizes a product string for fuzzy/trimmed comparison
 */
export function normalizeProductName(name: string): string {
  return (name || '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Extracts essential food identity tokens, filtering out units, packaging, and generic descriptors
 */
export function extractProductCoreTokens(name: string): string[] {
  const norm = normalizeProductName(name).replace(/[^a-z0-9\s]/g, ' ');
  const rawWords = norm.split(/\s+/).filter(Boolean);
  const coreTokens: string[] = [];

  for (const raw of rawWords) {
    const stemmed = stemFoodWord(raw);
    if (!FOOD_STOPWORDS.has(raw) && !FOOD_STOPWORDS.has(stemmed) && stemmed.length > 1) {
      coreTokens.push(stemmed);
    }
  }

  return coreTokens;
}

/**
 * Computes a robust similarity score between a reception line product and an OC line product
 */
export function computeProductMatchScore(receptionName: string, ocItemName: string): number {
  const normRec = normalizeProductName(receptionName);
  const normOC = normalizeProductName(ocItemName);

  if (normRec === normOC) return 1000;

  const tokensRec = extractProductCoreTokens(receptionName);
  const tokensOC = extractProductCoreTokens(ocItemName);

  if (tokensRec.length === 0 || tokensOC.length === 0) {
    if (normRec.includes(normOC) || normOC.includes(normRec)) return 60;
    return 0;
  }

  const primaryRec = tokensRec[0];
  const primaryOC = tokensOC[0];

  const primaryMatch = primaryRec === primaryOC;
  const primaryRecInOC = tokensOC.includes(primaryRec);
  const primaryOCInRec = tokensRec.includes(primaryOC);

  // If primary food identity does NOT match, do NOT match
  if (!primaryMatch && !primaryRecInOC && !primaryOCInRec) {
    return 0;
  }

  let matchedTokensCount = 0;
  for (const t of tokensRec) {
    if (tokensOC.includes(t)) {
      matchedTokensCount++;
    }
  }

  let score = 0;
  if (primaryMatch) {
    score += 120;
  } else if (primaryRecInOC || primaryOCInRec) {
    score += 90;
  }

  // Bonus for matching variety or specific qualifiers (e.g. "italiano", "fuji", "bosc", "cardinal")
  score += matchedTokensCount * 30;

  const coverageRec = matchedTokensCount / tokensRec.length;
  const coverageOC = matchedTokensCount / tokensOC.length;
  score += (coverageRec + coverageOC) * 25;

  return score;
}

/**
 * Extracts and compiles all Purchase Orders from the inventory items
 */
export function compilePurchaseOrders(inventory: InventoryItem[]): PurchaseOrderSummary[] {
  // 1. Find all unique Purchase Order codes present in the system
  const ocCodesMap = new Map<string, {
    itemsOC: InventoryItem[];
    receptions: InventoryItem[];
  }>();

  inventory.forEach((item) => {
    // Case A: The item itself is an ORDEN_COMPRA
    if (item.tipoDocumento === 'ORDEN_COMPRA') {
      const ocNum = (item.numeroDocumento || item.numeroOrdenCompra || 'OC-SIN-NUM').trim();
      if (!ocCodesMap.has(ocNum)) {
        ocCodesMap.set(ocNum, { itemsOC: [], receptions: [] });
      }
      ocCodesMap.get(ocNum)!.itemsOC.push(item);
    } 
    // Case B: The item is a GUIA or FACTURA that references a Purchase Order
    else if (item.numeroOrdenCompra && item.numeroOrdenCompra.trim() !== '') {
      const ocNum = item.numeroOrdenCompra.trim();
      if (!ocCodesMap.has(ocNum)) {
        ocCodesMap.set(ocNum, { itemsOC: [], receptions: [] });
      }
      ocCodesMap.get(ocNum)!.receptions.push(item);
    }
  });

  const summaries: PurchaseOrderSummary[] = [];

  ocCodesMap.forEach((data, ocNum) => {
    const { itemsOC, receptions } = data;

    // Determine basic metadata from OC items or receptions
    const proveedor = itemsOC.find((i) => i.proveedor)?.proveedor || receptions.find((i) => i.proveedor)?.proveedor || 'Proveedor General';
    const fechaEmision = itemsOC.length > 0 ? itemsOC[0].fecha : (receptions[0]?.fecha || new Date().toISOString().split('T')[0]);
    const quienRecibeDefault = itemsOC.find((i) => i.quienRecibe)?.quienRecibe || receptions.find((i) => i.quienRecibe)?.quienRecibe || 'Arturo Gómez Echegoyen (Bodega Tránsito)';
    const observaciones = itemsOC.map((i) => i.observaciones).filter(Boolean).join('; ') || receptions.map((i) => i.observaciones).filter(Boolean)[0] || '';

    // Calculate definitive total committed amount and quantities
    let sumCantSolicitada = 0;
    let sumMontoSolicitado = 0;

    if (itemsOC.length > 0) {
      itemsOC.forEach((item) => {
        const cant = Number(item.cantidad) || 0;
        sumCantSolicitada += cant;

        let totalItem = 0;
        if (item.valorTotal !== undefined && Number(item.valorTotal) > 0) {
          totalItem = Number(item.valorTotal);
        } else if (item.valorUnitario && Number(item.valorUnitario) > 0) {
          totalItem = Math.round(cant * Number(item.valorUnitario));
        }
        sumMontoSolicitado += totalItem;
      });
    }

    // Calculate definitive total received amount and quantities from linked delivery docs (Guías / Facturas)
    let sumCantRecibida = 0;
    let sumMontoRecibido = 0;

    receptions.forEach((rec) => {
      const cant = Number(rec.cantidad) || 0;
      sumCantRecibida += cant;

      let totalRec = 0;
      if (rec.valorTotal !== undefined && Number(rec.valorTotal) > 0) {
        totalRec = Number(rec.valorTotal);
      } else if (rec.valorUnitario && Number(rec.valorUnitario) > 0) {
        totalRec = Math.round(cant * Number(rec.valorUnitario));
      }
      sumMontoRecibido += totalRec;
    });

    // If OC was not explicitly entered but receptions reference this OC number:
    if (itemsOC.length === 0) {
      sumCantSolicitada = sumCantRecibida;
      sumMontoSolicitado = sumMontoRecibido;
    }

    // Build Product Item Breakdown with intelligent matching
    interface ProductBucket {
      producto: string;
      unidadMedida: string;
      cantidadSolicitada: number;
      valorUnitario: number;
      porcentajeIva: number;
      valorTotalSolicitado: number;
      ocItemIds: string[];
      recepciones: Array<{
        tipoDocumento: any;
        numeroDocumento: string;
        fecha: string;
        cantidad: number;
        quienRecibe: string;
        fechaVencimiento?: string;
        valorUnitario: number;
        valorTotal: number;
      }>;
    }

    const itemsProgressMap: ProductBucket[] = [];

    // 1. Populate buckets from explicit OC items
    itemsOC.forEach((item) => {
      const normName = normalizeProductName(item.producto);
      const existing = itemsProgressMap.find((b) => normalizeProductName(b.producto) === normName);

      const cant = Number(item.cantidad) || 0;
      let totalItem = 0;
      if (item.valorTotal !== undefined && Number(item.valorTotal) > 0) {
        totalItem = Number(item.valorTotal);
      } else if (item.valorUnitario && Number(item.valorUnitario) > 0) {
        totalItem = Math.round(cant * Number(item.valorUnitario));
      }

      if (existing) {
        existing.cantidadSolicitada += cant;
        existing.valorTotalSolicitado += totalItem;
        if (item.id) existing.ocItemIds.push(item.id);
      } else {
        itemsProgressMap.push({
          producto: item.producto,
          unidadMedida: item.unidadMedida || 'unidad',
          cantidadSolicitada: cant,
          valorUnitario: Number(item.valorUnitario) || 0,
          porcentajeIva: item.porcentajeIva !== undefined ? Number(item.porcentajeIva) : 19,
          valorTotalSolicitado: totalItem,
          ocItemIds: item.id ? [item.id] : [],
          recepciones: [],
        });
      }
    });

    // 2. Match Receptions (Guías y Facturas) to the product buckets with high accuracy
    receptions.forEach((rec) => {
      const cantRec = Number(rec.cantidad) || 0;
      let totalRec = 0;
      if (rec.valorTotal !== undefined && Number(rec.valorTotal) > 0) {
        totalRec = Number(rec.valorTotal);
      } else if (rec.valorUnitario && Number(rec.valorUnitario) > 0) {
        totalRec = Math.round(cantRec * Number(rec.valorUnitario));
      }

      const recEntry = {
        tipoDocumento: rec.tipoDocumento,
        numeroDocumento: rec.numeroDocumento,
        fecha: rec.fecha,
        cantidad: cantRec,
        quienRecibe: rec.quienRecibe,
        fechaVencimiento: rec.fechaVencimiento,
        valorUnitario: Number(rec.valorUnitario) || 0,
        valorTotal: totalRec,
      };

      let matchedBucket: ProductBucket | null = null;
      let bestScore = 0;

      // Evaluate score against every available OC bucket
      for (const bucket of itemsProgressMap) {
        const score = computeProductMatchScore(rec.producto, bucket.producto);
        if (score > bestScore) {
          bestScore = score;
          matchedBucket = bucket;
        }
      }

      // If single item in OC and there is any logical correlation
      if (!matchedBucket && itemsProgressMap.length === 1) {
        matchedBucket = itemsProgressMap[0];
      }

      // Threshold check: Must have at least a reliable match score (>= 80)
      if (matchedBucket && (bestScore >= 80 || itemsProgressMap.length === 1)) {
        matchedBucket.recepciones.push(recEntry);
      } else {
        // If not matched to any existing OC line, add as an auxiliary line
        const isFromExplicitOC = itemsOC.length > 0;
        itemsProgressMap.push({
          producto: rec.producto,
          unidadMedida: rec.unidadMedida || 'unidad',
          cantidadSolicitada: isFromExplicitOC ? 0 : cantRec,
          valorUnitario: Number(rec.valorUnitario) || 0,
          porcentajeIva: rec.porcentajeIva !== undefined ? Number(rec.porcentajeIva) : 19,
          valorTotalSolicitado: isFromExplicitOC ? 0 : totalRec,
          ocItemIds: [],
          recepciones: [recEntry],
        });
      }
    });

    // Compute progress for each product item
    const itemsProgress: PurchaseOrderItemProgress[] = itemsProgressMap.map((p) => {
      const cantidadRecibida = p.recepciones.reduce((acc, r) => acc + (r.cantidad || 0), 0);
      const cantidadSolicitada = p.cantidadSolicitada > 0 ? p.cantidadSolicitada : cantidadRecibida;
      const cantidadPendiente = Math.max(0, cantidadSolicitada - cantidadRecibida);

      const pct = cantidadSolicitada > 0
        ? Math.min(100, Math.round((cantidadRecibida / cantidadSolicitada) * 100))
        : (cantidadRecibida > 0 ? 100 : 0);

      let itemEstado: 'COMPLETADA' | 'PARCIAL' | 'PENDIENTE' = 'PENDIENTE';
      if (cantidadRecibida >= cantidadSolicitada && cantidadSolicitada > 0) {
        itemEstado = 'COMPLETADA';
      } else if (cantidadRecibida > 0) {
        itemEstado = 'PARCIAL';
      }

      const valorTotalRecibido = p.recepciones.reduce((acc, r) => acc + (r.valorTotal || 0), 0);
      const valorTotalSolicitado = p.valorTotalSolicitado > 0 ? p.valorTotalSolicitado : valorTotalRecibido;

      return {
        producto: p.producto,
        unidadMedida: p.unidadMedida,
        cantidadSolicitada,
        cantidadRecibida,
        cantidadPendiente,
        porcentajeCumplimiento: pct,
        valorUnitario: p.valorUnitario,
        valorTotalSolicitado,
        valorTotalRecibido,
        estado: itemEstado,
        recepciones: p.recepciones,
      };
    });

    // Group Linked Documents (Facturas and Guías)
    const docsMap = new Map<string, LinkedReceptionDoc>();
    receptions.forEach((rec) => {
      const key = `${rec.tipoDocumento}-${rec.numeroDocumento}`;
      const cantRec = Number(rec.cantidad) || 0;
      let totalRec = 0;
      if (rec.valorTotal !== undefined && Number(rec.valorTotal) > 0) {
        totalRec = Number(rec.valorTotal);
      } else if (rec.valorUnitario && Number(rec.valorUnitario) > 0) {
        totalRec = Math.round(cantRec * Number(rec.valorUnitario));
      }

      if (!docsMap.has(key)) {
        docsMap.set(key, {
          id: rec.id,
          tipoDocumento: rec.tipoDocumento,
          numeroDocumento: rec.numeroDocumento,
          fecha: rec.fecha,
          quienRecibe: rec.quienRecibe,
          itemsCount: 0,
          totalCantidad: 0,
          totalMonto: 0,
          items: [],
        });
      }
      const doc = docsMap.get(key)!;
      doc.itemsCount += 1;
      doc.totalCantidad += cantRec;
      doc.totalMonto += totalRec;
      doc.items.push({
        producto: rec.producto,
        unidadMedida: rec.unidadMedida,
        cantidad: cantRec,
        valorUnitario: Number(rec.valorUnitario) || 0,
        valorTotal: totalRec,
        fechaVencimiento: rec.fechaVencimiento,
        observaciones: rec.observaciones,
      });
    });

    const documentosVinculados = Array.from(docsMap.values()).sort(
      (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime()
    );

    const itemsCompletados = itemsProgress.filter((i) => i.estado === 'COMPLETADA').length;
    const itemsParciales = itemsProgress.filter((i) => i.estado === 'PARCIAL').length;
    const itemsPendientes = itemsProgress.filter((i) => i.estado === 'PENDIENTE').length;

    // Overall Status
    let overallEstado: PurchaseOrderStatus = 'PENDIENTE';
    const isCompletedByQty = sumCantSolicitada > 0 && sumCantRecibida >= sumCantSolicitada;
    const isCompletedByAmount = sumMontoSolicitado > 0 && sumMontoRecibido >= sumMontoSolicitado;
    
    if (isCompletedByQty || isCompletedByAmount || (itemsProgress.length > 0 && itemsCompletados === itemsProgress.length && sumCantRecibida > 0)) {
      overallEstado = 'COMPLETADA';
    } else if (sumCantRecibida > 0 || sumMontoRecibido > 0) {
      overallEstado = 'PARCIAL';
    }

    const pctTotal = sumCantSolicitada > 0
      ? Math.min(100, Math.round((sumCantRecibida / sumCantSolicitada) * 100))
      : (sumMontoSolicitado > 0 
          ? Math.min(100, Math.round((sumMontoRecibido / sumMontoSolicitado) * 100)) 
          : (sumCantRecibida > 0 ? 100 : 0));

    const fechaUltimaRecepcion = documentosVinculados[0]?.fecha;

    summaries.push({
      numeroOrdenCompra: ocNum,
      proveedor,
      fechaEmision,
      fechaUltimaRecepcion,
      quienRecibeDefault,
      observaciones,
      estado: overallEstado,
      porcentajeCumplimientoTotal: pctTotal,
      totalItemsDistintos: itemsProgress.length,
      itemsCompletados,
      itemsParciales,
      itemsPendientes,
      totalCantidadSolicitada: sumCantSolicitada,
      totalCantidadRecibida: sumCantRecibida,
      totalCantidadPendiente: Math.max(0, sumCantSolicitada - sumCantRecibida),
      totalMontoSolicitado: sumMontoSolicitado,
      totalMontoRecibido: sumMontoRecibido,
      totalMontoPendiente: Math.max(0, sumMontoSolicitado - sumMontoRecibido),
      items: itemsProgress,
      documentosVinculados,
    });
  });

  // Sort by date descending
  return summaries.sort((a, b) => new Date(b.fechaEmision).getTime() - new Date(a.fechaEmision).getTime());
}

/**
 * Extracts a unique list of Purchase Order codes present in the system
 */
export function getUniquePurchaseOrderCodes(inventory: InventoryItem[]): string[] {
  const set = new Set<string>();
  inventory.forEach((item) => {
    if (item.tipoDocumento === 'ORDEN_COMPRA' && item.numeroDocumento) {
      set.add(item.numeroDocumento.trim());
    }
    if (item.numeroOrdenCompra && item.numeroOrdenCompra.trim() !== '') {
      set.add(item.numeroOrdenCompra.trim());
    }
  });
  return Array.from(set).filter(Boolean).sort();
}

