import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { MASTER_CATALOG } from './src/data/masterCatalog.js';
import { INITIAL_INVENTORY } from './src/data/initialInventory.js';
import { InventoryItem } from './src/types';

const app = express();
const PORT = 3000;

// Enable CORS and headers for all API routes
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// Body parser limits for base64 image/pdf scanning
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// In-memory store initialized with clean data
let inventoryStore: InventoryItem[] = [];

// Helper to initialize Gemini SDK
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn('GEMINI_API_KEY environment variable is not defined.');
  }
  return new GoogleGenAI({
    apiKey: apiKey || '',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// ==================== API ROUTES ====================

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Settings persistence for Google Sheets & Apps Script URL
const SETTINGS_FILE = path.join(process.cwd(), 'settings.json');

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf-8'));
    }
  } catch {}
  return {
    appsScriptUrl: '',
    spreadsheetId: '1UBoFMu013zpAnxz5A7pKRtRcV8tyviQIDy7tY2ILH9E',
    spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1UBoFMu013zpAnxz5A7pKRtRcV8tyviQIDy7tY2ILH9E/edit',
  };
}

let appSettings = loadSettings();

app.get('/api/settings', (req, res) => {
  res.json({ success: true, settings: appSettings });
});

app.post('/api/settings', (req, res) => {
  const { appsScriptUrl, spreadsheetId, spreadsheetUrl } = req.body;
  if (appsScriptUrl !== undefined) appSettings.appsScriptUrl = appsScriptUrl;
  if (spreadsheetId !== undefined) appSettings.spreadsheetId = spreadsheetId;
  if (spreadsheetUrl !== undefined) appSettings.spreadsheetUrl = spreadsheetUrl;
  try {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(appSettings, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Failed to write settings.json:', err);
  }
  res.json({ success: true, settings: appSettings });
});

// Server-side Apps Script sync proxy (bypasses browser CORS & network restrictions)
app.post('/api/apps-script-sync', async (req, res) => {
  try {
    const { url, payload } = req.body;
    const targetUrl = (url || appSettings.appsScriptUrl || '').trim();
    if (!targetUrl) {
      return res.status(400).json({ success: false, error: 'No se ha configurado la URL de Google Apps Script' });
    }
    const gasRes = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
    });
    const gasData = await gasRes.json().catch(() => ({ success: true, message: 'Datos transmitidos a Google Apps Script' }));
    res.json({ success: true, data: gasData });
  } catch (err: any) {
    console.error('Apps Script proxy error:', err);
    res.status(500).json({ success: false, error: err.message || 'Error transmitiendo datos a Google Apps Script' });
  }
});

// Catalog endpoint
app.get('/api/catalog', (req, res) => {
  res.json({ success: true, data: MASTER_CATALOG });
});

// Get inventory with optional search/filter
app.get('/api/inventory', (req, res) => {
  const { producto, tipoDocumento, numeroOrdenCompra, quienRecibe, fechaInicio, fechaFin, search } = req.query;

  let filtered = [...inventoryStore];

  if (search && typeof search === 'string' && search.trim() !== '') {
    const q = search.toLowerCase().trim();
    filtered = filtered.filter(
      (item) =>
        item.producto.toLowerCase().includes(q) ||
        item.proveedor.toLowerCase().includes(q) ||
        item.numeroDocumento.toLowerCase().includes(q) ||
        (item.numeroOrdenCompra && item.numeroOrdenCompra.toLowerCase().includes(q)) ||
        item.quienRecibe.toLowerCase().includes(q) ||
        item.observaciones.toLowerCase().includes(q)
    );
  }

  if (producto && typeof producto === 'string' && producto.trim() !== '') {
    filtered = filtered.filter((item) =>
      item.producto.toLowerCase().includes(producto.toLowerCase().trim())
    );
  }

  if (tipoDocumento && typeof tipoDocumento === 'string' && tipoDocumento !== 'TODOS') {
    filtered = filtered.filter((item) => item.tipoDocumento === tipoDocumento);
  }

  if (numeroOrdenCompra && typeof numeroOrdenCompra === 'string' && numeroOrdenCompra.trim() !== '') {
    filtered = filtered.filter((item) =>
      item.numeroOrdenCompra && item.numeroOrdenCompra.toLowerCase().trim() === numeroOrdenCompra.toLowerCase().trim()
    );
  }

  if (quienRecibe && typeof quienRecibe === 'string' && quienRecibe.trim() !== '') {
    filtered = filtered.filter((item) =>
      item.quienRecibe.toLowerCase().includes(quienRecibe.toLowerCase().trim())
    );
  }

  if (fechaInicio && typeof fechaInicio === 'string' && fechaInicio !== '') {
    filtered = filtered.filter((item) => item.fecha >= fechaInicio);
  }

  if (fechaFin && typeof fechaFin === 'string' && fechaFin !== '') {
    filtered = filtered.filter((item) => item.fecha <= fechaFin);
  }

  // Sort descending by date
  filtered.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime());

  res.json({ success: true, count: filtered.length, data: filtered });
});

// Model cooldown cache to avoid hammering models with exhausted quota (e.g. 429 daily caps)
const modelCooldownMap = new Map<string, number>();


// Robust JSON parser with multi-tiered automatic repair for malformed, inner-quoted, or truncated LLM responses
function robustJsonParse(rawText: string): any {
  if (!rawText) throw new Error('Respuesta de IA vacía');

  let cleaned = rawText.trim();
  if (cleaned.startsWith('```json')) {
    cleaned = cleaned.replace(/^```json\s*/i, '').replace(/\s*```$/, '');
  } else if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```\s*/, '').replace(/\s*```$/, '');
  }
  cleaned = cleaned.trim();

  // Tier 1: Direct standard parse attempt
  try {
    return JSON.parse(cleaned);
  } catch (_) {
    console.log(`[AI SCAN] Aplicando reparación automática de JSON (longitud ${cleaned.length})...`);
  }

  // Tier 2: Sanitize unescaped inner quotes inside string values
  try {
    const sanitizedQuotes = cleaned
      .replace(/([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\.\-_])"([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\.\-_])/g, "$1'$2")
      .replace(/\s"([a-zA-Z0-9áéíóúÁÉÍÓÚñÑ\.\-_]+)"\s/g, " '$1' ");
    return JSON.parse(sanitizedQuotes);
  } catch (_) {}

  // Tier 3: Truncated JSON recovery - backtrack up to 10 closing braces in "items"
  try {
    const itemsIdx = cleaned.indexOf('"items"');
    if (itemsIdx !== -1) {
      let searchPos = cleaned.length;
      for (let attempt = 0; attempt < 10; attempt++) {
        const lastClosingBrace = cleaned.lastIndexOf('}', searchPos);
        if (lastClosingBrace <= itemsIdx) break;
        const candidate = cleaned.slice(0, lastClosingBrace + 1);
        for (const suffix of [']}', '}']) {
          try {
            const parsed = JSON.parse(candidate + suffix);
            if (Array.isArray(parsed?.items) && parsed.items.length > 0) {
              return parsed;
            }
          } catch (_) {}
        }
        searchPos = lastClosingBrace - 1;
      }
    }
  } catch (_) {}

  // Tier 4: Resilient Brace-Depth Tokenizer & Header Extractor (Recovers complete + cut-off partial items)
  try {
    const fallbackResult: any = {
      tipoDocumento: (cleaned.match(/"tipoDocumento"\s*:\s*"([^"]{1,40})"/i)?.[1]) || 'FACTURA',
      numeroDocumento: (cleaned.match(/"numeroDocumento"\s*:\s*"([^"]{1,80})"/i)?.[1]) || '',
      numeroOrdenCompra: (cleaned.match(/"numeroOrdenCompra"\s*:\s*"([^"]{1,80})"/i)?.[1]) || '',
      proveedor: (cleaned.match(/"proveedor"\s*:\s*"([^"]{1,160})"/i)?.[1]) || 'Proveedor Detectado',
      fecha: (cleaned.match(/"fecha"\s*:\s*"([^"]{1,30})"/i)?.[1]) || new Date().toISOString().split('T')[0],
      quienRecibe: (cleaned.match(/"quienRecibe"\s*:\s*"([^"]{1,160})"/i)?.[1]) || 'Arturo Gómez Echegoyen (Bodega Tránsito)',
      valoresYaIncluyenIva: cleaned.includes('"valoresYaIncluyenIva": true') || cleaned.includes('"valoresYaIncluyenIva":true'),
      montoTotalDocumento: parseChileanNumber(cleaned.match(/"montoTotalDocumento"\s*:\s*([0-9\.]+)/i)?.[1] || 0),
      montoNetoDocumento: parseChileanNumber(cleaned.match(/"montoNetoDocumento"\s*:\s*([0-9\.]+)/i)?.[1] || 0),
      montoIvaDocumento: parseChileanNumber(cleaned.match(/"montoIvaDocumento"\s*:\s*([0-9\.]+)/i)?.[1] || 0),
      items: [] as any[],
    };

    const fallbackParseItemBlock = (str: string) => {
      const prod = (
        str.match(/"producto"\s*:\s*"([^"]{1,200}?)"(?:\s*[,}])/i)?.[1] ||
        str.match(/"producto"\s*:\s*"([^"]{1,200})/i)?.[1] ||
        ''
      ).trim();
      const cant = parseChileanNumber(str.match(/"cantidad"\s*:\s*([0-9\.,]+)/i)?.[1] || '0');
      const unit = parseChileanNumber(str.match(/"valorUnitario"\s*:\s*([0-9\.,]+)/i)?.[1] || '0');
      const iva = parseChileanNumber(str.match(/"porcentajeIva"\s*:\s*([0-9\.,]+)/i)?.[1] || '19');
      const tot = parseChileanNumber(str.match(/"valorTotal"\s*:\s*([0-9\.,]+)/i)?.[1] || '0');
      const um = (str.match(/"unidadMedida"\s*:\s*"([^"]{1,40})"/i)?.[1] || 'unidad').trim();
      const venc = (str.match(/"fechaVencimiento"\s*:\s*"([^"]{1,30})"/i)?.[1] || '').trim();
      const obs = (str.match(/"observaciones"\s*:\s*"([^"]{1,120})"/i)?.[1] || '').trim();

      return {
        producto: prod,
        unidadMedida: um,
        cantidad: cant,
        fechaVencimiento: venc,
        valorUnitario: unit,
        porcentajeIva: iva,
        valorTotal: tot || Math.round(cant * unit),
        observaciones: obs,
      };
    };

    const extractItemsResilient = (jsonStr: string) => {
      const items: any[] = [];
      const MAX_ITEMS = 400;
      const itemsKeyIdx = jsonStr.indexOf('"items"');
      const arrayStart = itemsKeyIdx !== -1 ? jsonStr.indexOf('[', itemsKeyIdx) : -1;
      const scanStart = arrayStart !== -1 ? arrayStart + 1 : 0;

      let inString = false;
      let escape = false;
      let depth = 0;
      let startIdx = -1;

      for (let i = scanStart; i < jsonStr.length; i++) {
        if (items.length >= MAX_ITEMS) break;
        const char = jsonStr[i];
        if (escape) {
          escape = false;
          continue;
        }
        if (char === '\\') {
          escape = true;
          continue;
        }
        if (char === '"') {
          inString = !inString;
          continue;
        }
        if (inString) continue;

        if (char === '{') {
          depth++;
          if (depth === 1 && startIdx === -1) {
            startIdx = i;
          }
        } else if (char === '}') {
          if (depth > 0) depth--;
          if (depth === 0 && startIdx !== -1) {
            const objStr = jsonStr.slice(startIdx, i + 1);
            try {
              items.push(JSON.parse(objStr));
            } catch (_) {
              const parsed = fallbackParseItemBlock(objStr);
              if (parsed.producto) items.push(parsed);
            }
            startIdx = -1;
          }
        } else if (char === ']' && depth === 0) {
          break;
        }
      }

      // If the last item was cut off midway before its closing brace due to token limits
      if (depth >= 1 && startIdx !== -1 && items.length < MAX_ITEMS) {
        const partialStr = jsonStr.slice(startIdx, startIdx + 2000);
        const item = fallbackParseItemBlock(partialStr);
        if (item.producto) {
          items.push(item);
        }
      }

      return items;
    };

    fallbackResult.items = extractItemsResilient(cleaned);

    if (fallbackResult.items.length > 0) {
      console.log(`[AI SCAN] Fallback extraction recovered ${fallbackResult.items.length} items from truncated/malformed response.`);
      return fallbackResult;
    }
  } catch (fallbackErr) {
    console.error('[AI SCAN] Fallback extraction error:', fallbackErr);
  }

  throw new Error('No se pudo interpretar la respuesta estructurada de la IA.');
}

// Helper to sanitize error messages for client display
function sanitizeErrorMessage(err: any): string {
  if (!err) return 'Error desconocido al procesar el documento.';
  let raw = typeof err === 'string' ? err : err.message || JSON.stringify(err);
  try {
    const parsed = typeof raw === 'string' && raw.trim().startsWith('{') ? JSON.parse(raw) : null;
    if (parsed && parsed.error && parsed.error.message) {
      if (parsed.error.code === 503 || parsed.error.status === 'UNAVAILABLE' || parsed.error.message.includes('high demand')) {
        return 'El servicio de Inteligencia Artificial está experimentando alta demanda momentánea. Por favor, presiona "Reintentar Escaneo" en unos segundos.';
      }
      if (parsed.error.code === 429 || parsed.error.status === 'RESOURCE_EXHAUSTED') {
        return 'Límite de solicitudes alcanzado temporalmente. Por favor, espera unos instantes y presiona "Reintentar Escaneo".';
      }
      if (parsed.error.code === 404 || parsed.error.status === 'NOT_FOUND') {
        return 'Modelo de IA no disponible en este momento. Por favor, presiona "Reintentar Escaneo".';
      }
      return parsed.error.message;
    }
  } catch {}

  if (raw.includes('503') || raw.includes('high demand') || raw.includes('UNAVAILABLE')) {
    return 'El servicio de Inteligencia Artificial está experimentando alta demanda momentánea. Por favor, presiona "Reintentar Escaneo" en unos segundos.';
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED') || raw.includes('quota')) {
    return 'Límite de solicitudes alcanzado temporalmente. Por favor, espera unos instantes y presiona "Reintentar Escaneo".';
  }
  if (raw.includes('404') || raw.includes('NOT_FOUND')) {
    return 'Modelo de IA no disponible en este momento. Por favor, presiona "Reintentar Escaneo".';
  }
  if (raw.includes('Timeout') || raw.includes('timed out') || raw.includes('Tiempo de espera')) {
    return 'El escaneo tardó más de lo esperado debido a alta congestión momentánea en los servidores de IA. Por favor, presiona "Reintentar Escaneo".';
  }
  return raw;
}

// Robust Chilean Number & Currency Parser
function parseChileanNumber(val: any): number {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  if (!val) return 0;
  let str = String(val).trim().replace(/[$CLP\s]/gi, '');
  if (!str) return 0;

  // Multiple dots: e.g. "1.928.420" -> "1928420"
  if ((str.match(/\./g) || []).length > 1) {
    str = str.replace(/\./g, '');
  } else if (str.includes('.') && str.includes(',')) {
    // e.g. "1.419,00" -> "1419"
    str = str.replace(/\./g, '').replace(',', '.');
  } else if (str.includes('.')) {
    // If dot followed by 3 digits (e.g. "1.419", "283.800", "1.600", "080") -> thousands separator in Chile!
    if (/\.\d{3}$/.test(str)) {
      str = str.replace(/\./g, '');
    }
  } else if (str.includes(',')) {
    // e.g. "12,5" kg
    str = str.replace(',', '.');
  }

  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
}

// Add new inventory items (batch or single)
app.post('/api/inventory', (req, res) => {
  const body = req.body;
  const newItems: InventoryItem[] = Array.isArray(body) ? body : [body];

  const createdItems: InventoryItem[] = [];

  for (const item of newItems) {
    const cantidad = parseChileanNumber(item.cantidad);
    const valorUnitario = parseChileanNumber(item.valorUnitario);
    const porcentajeIva = item.porcentajeIva !== undefined ? parseChileanNumber(item.porcentajeIva) : 19;
    const valorTotal =
      item.valorTotal !== undefined && parseChileanNumber(item.valorTotal) > 0
        ? parseChileanNumber(item.valorTotal)
        : Math.round(cantidad * valorUnitario);

    const tipoDoc = item.tipoDocumento || 'FACTURA';
    const numDoc = item.numeroDocumento || 'S/N';
    const numOC = item.numeroOrdenCompra || (tipoDoc === 'ORDEN_COMPRA' ? numDoc : undefined);

    const newItem: InventoryItem = {
      id: item.id || `inv-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      fecha: item.fecha || new Date().toISOString().split('T')[0],
      tipoDocumento: tipoDoc,
      numeroDocumento: numDoc,
      numeroOrdenCompra: numOC,
      proveedor: item.proveedor || 'Sin especificar',
      producto: item.producto || 'Producto sin nombre',
      unidadMedida: item.unidadMedida || 'unidad',
      cantidad: cantidad,
      quienRecibe: item.quienRecibe || 'Arturo Gómez Echegoyen (Bodega Tránsito)',
      fechaVencimiento: item.fechaVencimiento || '',
      valorUnitario: valorUnitario,
      porcentajeIva: porcentajeIva,
      valorTotal: valorTotal,
      observaciones: item.observaciones || '',
      creadoEn: new Date().toISOString(),
    };

    inventoryStore.unshift(newItem);
    createdItems.push(newItem);
  }

  res.status(201).json({ success: true, message: 'Items agregados exitosamente', data: createdItems });
});

// Update an existing item
app.put('/api/inventory/:id', (req, res) => {
  const { id } = req.params;
  const index = inventoryStore.findIndex((item) => item.id === id);

  if (index === -1) {
    return res.status(404).json({ success: false, error: 'Registro no encontrado' });
  }

  const existing = inventoryStore[index];
  const updatedBody = req.body;

  const cantidad = updatedBody.cantidad !== undefined ? parseChileanNumber(updatedBody.cantidad) : existing.cantidad;
  const valorUnitario =
    updatedBody.valorUnitario !== undefined ? parseChileanNumber(updatedBody.valorUnitario) : existing.valorUnitario;
  const porcentajeIva =
    updatedBody.porcentajeIva !== undefined ? parseChileanNumber(updatedBody.porcentajeIva) : existing.porcentajeIva;
  const valorTotal =
    updatedBody.valorTotal !== undefined && parseChileanNumber(updatedBody.valorTotal) > 0
      ? parseChileanNumber(updatedBody.valorTotal)
      : Math.round(cantidad * valorUnitario);

  const updatedItem: InventoryItem = {
    ...existing,
    ...updatedBody,
    id: existing.id,
    cantidad,
    valorUnitario,
    porcentajeIva,
    valorTotal,
  };

  inventoryStore[index] = updatedItem;

  res.json({ success: true, message: 'Registro actualizado', data: updatedItem });
});

// Delete an item
app.delete('/api/inventory/:id', (req, res) => {
  const { id } = req.params;
  const initialLength = inventoryStore.length;
  inventoryStore = inventoryStore.filter((item) => item.id !== id);

  if (inventoryStore.length === initialLength) {
    return res.status(404).json({ success: false, error: 'Registro no encontrado' });
  }

  res.json({ success: true, message: 'Registro eliminado' });
});

// Clear all inventory items for real data initialization
app.post('/api/inventory/clear-all', (req, res) => {
  inventoryStore = [];
  res.json({ success: true, message: 'Inventario vaciado exitosamente para datos reales' });
});

// AI Document Scanning Endpoint (Escáner e Inteligencia Artificial para Imágenes, PDFs y Fotos de Cámara)
app.post('/api/scan-document', async (req, res) => {
  try {
    const { imageBase64, mimeType, documentHint } = req.body;

    if (!imageBase64) {
      return res.status(400).json({
        success: false,
        error: 'Se requiere el archivo codificado en base64 para el escaneo.',
      });
    }

    const ai = getGeminiClient();
    const cleanMimeType = mimeType || (imageBase64.startsWith('data:application/pdf') ? 'application/pdf' : 'image/jpeg');
    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, '');

    const promptText = `Eres un extractor OCR de alta precisión para documentos chilenos del Hospital Alto Hospicio (Facturas DTE SII, Guías de Despacho, Órdenes de Compra).
Extrae todos los datos en JSON estricto según el esquema:
- tipoDocumento: "FACTURA", "GUIA" o "ORDEN_COMPRA".
- numeroDocumento: Folio o número del documento.
- numeroOrdenCompra: Folio de Orden de Compra referenciada (ej: "1350296-1077-CM26"); si el documento es una ORDEN_COMPRA, repite numeroDocumento; si no existe, "".
- proveedor: Razón social o nombre del emisor.
- fecha: Fecha de emisión en formato YYYY-MM-DD.
- quienRecibe: Receptor o firma (si no figura, "HOSPITAL DE ALTO HOSPICIO").
- montoNetoDocumento, montoIvaDocumento, montoTotalDocumento: Enteros CLP puros del pie del documento (0 si no figura).
- valoresYaIncluyenIva: false si la suma de ítems corresponde al Monto Neto (antes del 19% IVA); true si ya incluyen IVA o coinciden con el Total final.
- items: TODAS las filas de la tabla sin omitir ninguna. Por cada fila:
  producto (sin comillas dobles), unidadMedida, cantidad (número), valorUnitario (entero CLP), porcentajeIva (19 o 0), valorTotal (entero CLP de la línea), fechaVencimiento (YYYY-MM-DD o ""), observaciones (máx 40 chars).

REGLAS CLP Y JSON:
- En Chile el punto (.) es separador de miles ($1.419 = 1419, $283.800 = 283800), NO decimal.
- Devuelve enteros limpios en montos y precios. No repitas filas ni textos en bucle. Usa comillas simples (') en lugar de dobles dentro de textos.`;

    // Fast-first hedged cascade: ultra-fast 3.1-flash-lite at t=0, backed by gemini-4-hydrogen at 2.5s
    const allCandidates: Array<{ model: string; thinkingLevel?: any; timeoutMs: number }> = [
      { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: cleanMimeType === 'application/pdf' ? 22000 : 15000 },
      { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW, timeoutMs: cleanMimeType === 'application/pdf' ? 35000 : 25000 },
      { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.MEDIUM, timeoutMs: 35000 },
    ];

    const now = Date.now();
    // Put non-cooled-down models first, while keeping all valid candidates available as fallback
    const candidateModels = [
      ...allCandidates.filter((c) => (modelCooldownMap.get(c.model) || 0) <= now),
      ...allCandidates.filter((c) => (modelCooldownMap.get(c.model) || 0) > now),
    ];

    const scanStartTime = Date.now();
    const TOTAL_BUDGET_MS = 65000;
    const HEDGE_DELAY_MS = cleanMimeType === 'application/pdf' ? 3500 : 2500;

    const parsedData = await new Promise<any>((resolve, reject) => {
      let settled = false;
      let nextIdx = 0;
      let inFlightCount = 0;
      let lastError: any = null;
      let hedgeTimer: ReturnType<typeof setTimeout> | null = null;
      const activeControllers = new Set<AbortController>();
      const modelTimers = new Set<ReturnType<typeof setTimeout>>();

      const cleanupAll = () => {
        if (hedgeTimer) {
          clearTimeout(hedgeTimer);
          hedgeTimer = null;
        }
        modelTimers.forEach((t) => clearTimeout(t));
        modelTimers.clear();
        activeControllers.forEach((ctrl) => {
          try {
            ctrl.abort();
          } catch {}
        });
        activeControllers.clear();
      };

      const overallTimer = setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanupAll();
          reject(lastError || new Error('Tiempo de espera agotado al procesar el documento.'));
        }
      }, TOTAL_BUDGET_MS);
      modelTimers.add(overallTimer);

      const maybeFinishOrLaunchNext = () => {
        if (settled) return;
        if (nextIdx >= candidateModels.length && inFlightCount === 0) {
          settled = true;
          cleanupAll();
          reject(lastError || new Error('No se pudo procesar el documento con los modelos de IA disponibles.'));
          return;
        }
        // If no request is currently running and more candidates remain, launch next immediately
        if (inFlightCount === 0 && nextIdx < candidateModels.length) {
          launchNextCandidate();
        }
      };

      const launchNextCandidate = () => {
        if (settled || nextIdx >= candidateModels.length) return;
        const elapsed = Date.now() - scanStartTime;
        const remaining = TOTAL_BUDGET_MS - elapsed;
        if (remaining <= 2000) {
          if (inFlightCount === 0) maybeFinishOrLaunchNext();
          return;
        }

        const candidate = candidateModels[nextIdx++];
        const modelName = candidate.model;
        const abortController = new AbortController();
        activeControllers.add(abortController);
        inFlightCount++;

        const modelTimeoutMs = Math.min(candidate.timeoutMs, remaining - 500);
        const timeoutHandle = setTimeout(() => {
          if (!settled && activeControllers.has(abortController)) {
            console.log(`[AI SCAN] Model ${modelName} exceeded ${Math.round(modelTimeoutMs / 1000)}s; aborting attempt.`);
            modelCooldownMap.set(modelName, Date.now() + 20 * 1000);
            abortController.abort();
          }
        }, modelTimeoutMs);
        modelTimers.add(timeoutHandle);

        // Schedule fast parallel hedge if primary model hasn't returned within 2.5s (3.5s PDF)
        if (hedgeTimer) clearTimeout(hedgeTimer);
        if (nextIdx < candidateModels.length && remaining > HEDGE_DELAY_MS + 3000) {
          hedgeTimer = setTimeout(() => {
            if (!settled && nextIdx < candidateModels.length) {
              console.log(`[AI SCAN] Hedging: launching backup candidate after ${Math.round(HEDGE_DELAY_MS / 1000)}s wait...`);
              launchNextCandidate();
            }
          }, HEDGE_DELAY_MS);
        }

        const configObj: any = {
          responseMimeType: 'application/json',
          abortSignal: abortController.signal,
          responseSchema: {
            type: Type.OBJECT,
            propertyOrdering: [
              'tipoDocumento',
              'numeroDocumento',
              'numeroOrdenCompra',
              'proveedor',
              'fecha',
              'quienRecibe',
              'valoresYaIncluyenIva',
              'montoNetoDocumento',
              'montoIvaDocumento',
              'montoTotalDocumento',
              'items',
            ],
            properties: {
              tipoDocumento: {
                type: Type.STRING,
                description: 'FACTURA, GUIA o ORDEN_COMPRA',
              },
              numeroDocumento: { type: Type.STRING },
              numeroOrdenCompra: { type: Type.STRING, description: 'Código de Orden de Compra vinculada si existe' },
              proveedor: { type: Type.STRING },
              fecha: { type: Type.STRING },
              quienRecibe: { type: Type.STRING },
              valoresYaIncluyenIva: { type: Type.BOOLEAN, description: 'True si los precios o el total del documento ya tienen IVA incluido, False si son netos' },
              montoTotalDocumento: { type: Type.NUMBER, description: 'Monto total final del documento' },
              montoNetoDocumento: { type: Type.NUMBER, description: 'Monto neto impreso en el documento si figura' },
              montoIvaDocumento: { type: Type.NUMBER, description: 'Monto de IVA impreso en el documento si figura' },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  propertyOrdering: [
                    'producto',
                    'unidadMedida',
                    'cantidad',
                    'valorUnitario',
                    'porcentajeIva',
                    'valorTotal',
                    'fechaVencimiento',
                    'observaciones',
                  ],
                  properties: {
                    producto: { type: Type.STRING },
                    unidadMedida: { type: Type.STRING },
                    cantidad: { type: Type.NUMBER },
                    fechaVencimiento: { type: Type.STRING },
                    valorUnitario: { type: Type.NUMBER },
                    porcentajeIva: { type: Type.NUMBER },
                    valorTotal: { type: Type.NUMBER },
                    observaciones: { type: Type.STRING },
                  },
                  required: ['producto', 'cantidad'],
                },
              },
            },
            required: ['tipoDocumento', 'items'],
          },
        };

        if (candidate.thinkingLevel) {
          configObj.thinkingConfig = { thinkingLevel: candidate.thinkingLevel };
        }

        console.log(`[AI SCAN] Launching model: ${modelName} (${remaining}ms remaining)...`);

        ai.models
          .generateContent({
            model: modelName,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: cleanMimeType,
                    data: cleanBase64,
                  },
                },
                {
                  text: promptText,
                },
              ],
            },
            config: configObj,
          })
          .then((response) => {
            clearTimeout(timeoutHandle);
            modelTimers.delete(timeoutHandle);
            activeControllers.delete(abortController);
            inFlightCount--;

            if (settled) return;

            if (response && response.text) {
              try {
                const candidateParsed = robustJsonParse(response.text);
                const finishReason = (response as any)?.candidates?.[0]?.finishReason;
                const itemCount = Array.isArray(candidateParsed?.items) ? candidateParsed.items.length : 0;
                if (finishReason === 'MAX_TOKENS' && (itemCount === 0 || (modelName.includes('flash-lite') && (inFlightCount > 0 || nextIdx < candidateModels.length)))) {
                  throw new Error(`Respuesta truncada en ${modelName}`);
                }
                settled = true;
                console.log(`[AI SCAN] Scan succeeded with model: ${modelName} in ${Date.now() - scanStartTime}ms (${itemCount} items)`);
                cleanupAll();
                resolve(candidateParsed);
              } catch (parseErr: any) {
                console.log(`[AI SCAN] ${modelName} devolvió respuesta incompleta, buscando respaldo:`, parseErr?.message || parseErr);
                lastError = parseErr;
                if (inFlightCount === 0 && hedgeTimer) {
                  clearTimeout(hedgeTimer);
                  hedgeTimer = null;
                }
                maybeFinishOrLaunchNext();
              }
            } else {
              lastError = new Error(`Respuesta vacía de ${modelName}`);
              maybeFinishOrLaunchNext();
            }
          })
          .catch((err: any) => {
            clearTimeout(timeoutHandle);
            modelTimers.delete(timeoutHandle);
            activeControllers.delete(abortController);
            inFlightCount--;

            if (settled) return;

            const errStr = String(err?.message || err);
            console.log(`[AI SCAN] Cambio de respaldo desde ${modelName}: ${sanitizeErrorMessage(errStr)}`);

            if (!errStr.includes('aborted') && !errStr.includes('AbortError')) {
              lastError = err;
            } else if (!lastError) {
              lastError = new Error(`Timeout de respuesta en modelo ${modelName}`);
            }

            const isQuota =
              errStr.includes('429') ||
              errStr.includes('RESOURCE_EXHAUSTED') ||
              errStr.includes('quota') ||
              errStr.includes('Quota exceeded');
            const is503 = errStr.includes('503') || errStr.includes('high demand') || errStr.includes('UNAVAILABLE');

            if (isQuota) {
              modelCooldownMap.set(modelName, Date.now() + 60 * 1000);
            } else if (is503) {
              modelCooldownMap.set(modelName, Date.now() + 25 * 1000);
            }

            if (hedgeTimer) {
              clearTimeout(hedgeTimer);
              hedgeTimer = null;
            }
            if (nextIdx < candidateModels.length && inFlightCount === 0) {
              launchNextCandidate();
            } else {
              maybeFinishOrLaunchNext();
            }
          });
      };

      launchNextCandidate();
    });

    if (!parsedData || typeof parsedData !== 'object') {
      return res.status(500).json({
        success: false,
        error: 'No se pudo interpretar la respuesta estructurada de la IA.',
      });
    }

    // Standardize default fallback fields if missing
    parsedData.tipoDocumento = parsedData.tipoDocumento || documentHint || 'FACTURA';
    parsedData.numeroDocumento = parsedData.numeroDocumento || `DOC-${Math.floor(1000 + Math.random() * 9000)}`;
    parsedData.numeroOrdenCompra = parsedData.numeroOrdenCompra || (parsedData.tipoDocumento === 'ORDEN_COMPRA' ? parsedData.numeroDocumento : '');
    parsedData.proveedor = parsedData.proveedor || 'Proveedor Detectado';
    parsedData.fecha = parsedData.fecha || new Date().toISOString().split('T')[0];
    parsedData.quienRecibe = parsedData.quienRecibe || 'Arturo Gómez Echegoyen (Bodega Tránsito)';

    if (Array.isArray(parsedData.items)) {
      parsedData.items = parsedData.items.map((item: any) => {
        let cant = parseChileanNumber(item.cantidad);
        let valUnit = parseChileanNumber(item.valorUnitario);
        const iva = item.porcentajeIva !== undefined ? parseChileanNumber(item.porcentajeIva) : 19;
        let total = parseChileanNumber(item.valorTotal);

        // Correct Chilean thousand-dot misread as float (e.g. $1.419 parsed as 1.419 when 1419 * cant == total)
        if (valUnit > 0 && valUnit < 50 && cant > 0 && total > 0 && Math.abs(valUnit * 1000 * cant - total) <= Math.max(50, total * 0.02)) {
          valUnit = Math.round(valUnit * 1000);
        }

        // Smart calculations without double IVA
        if (cant <= 0 && valUnit > 0 && total > 0) {
          cant = Math.round(total / valUnit) || 1;
        } else if (cant <= 0) {
          cant = 1;
        }

        if (total <= 0 && valUnit > 0 && cant > 0) {
          total = Math.round(cant * valUnit);
        } else if (valUnit <= 0 && total > 0 && cant > 0) {
          valUnit = Math.round(total / cant);
        }

        // Eliminate IEEE-754 floating point noise (e.g. 1419.0000000000002 -> 1419)
        if (Math.abs(valUnit - Math.round(valUnit)) < 0.01) {
          valUnit = Math.round(valUnit);
        } else {
          valUnit = Math.round(valUnit * 100) / 100;
        }
        total = Math.round(total);

        return {
          producto: String(item.producto || 'Alimento Scanned').trim(),
          unidadMedida: String(item.unidadMedida || 'unidad').trim(),
          cantidad: cant,
          fechaVencimiento: String(item.fechaVencimiento || '').trim(),
          valorUnitario: valUnit,
          porcentajeIva: iva,
          valorTotal: total,
          observaciones: String(item.observaciones || 'Leído automáticamente vía IA').trim(),
        };
      });
    } else {
      parsedData.items = [];
    }

    // Chilean Tax Reconciliation & Integrity Check:
    const totalItemsSum = (parsedData.items || []).reduce(
      (acc: number, it: any) => acc + (Number(it.valorTotal) || 0),
      0
    );
    let docTotal = Math.round(parseChileanNumber(parsedData.montoTotalDocumento));
    let docNeto = Math.round(parseChileanNumber(parsedData.montoNetoDocumento));
    let docIva = Math.round(parseChileanNumber(parsedData.montoIvaDocumento));

    // Chilean electronic invoices (DTE 33 / FACTURA)
    if (parsedData.tipoDocumento === 'FACTURA') {
      // In Chile, the final amount payable on a FACTURA always includes 19% IVA (Neto + IVA = Total)
      // If items sum closely matches the declared docTotal (e.g. $1.928.420):
      if (docTotal > 0 && Math.abs(totalItemsSum - docTotal) <= Math.max(100, docTotal * 0.05)) {
        parsedData.valoresYaIncluyenIva = true;
        if (!docNeto || docNeto <= 0) {
          docNeto = Math.round(docTotal / 1.19);
        }
        if (!docIva || docIva <= 0) {
          docIva = docTotal - docNeto;
        }
      } else if (docNeto > 0 && Math.abs(totalItemsSum - docNeto) <= Math.max(100, docNeto * 0.05)) {
        // Items in the table represent pure Net lines ($1.620.521)
        parsedData.valoresYaIncluyenIva = false;
        if (!docTotal || docTotal <= 0) {
          docTotal = Math.round(docNeto * 1.19);
        }
        if (!docIva || docIva <= 0) {
          docIva = docTotal - docNeto;
        }
      } else if (docTotal > 0 && totalItemsSum > 0 && Math.abs(Math.round(totalItemsSum * 1.19) - docTotal) <= Math.max(150, docTotal * 0.05)) {
        // Even if docNeto was omitted, items * 1.19 matches docTotal -> items are pure Net lines
        parsedData.valoresYaIncluyenIva = false;
        docNeto = totalItemsSum;
        if (!docIva || docIva <= 0) {
          docIva = docTotal - docNeto;
        }
      } else {
        // Default for Factura: prevent double taxation
        parsedData.valoresYaIncluyenIva = true;
        if (docTotal <= 0 && totalItemsSum > 0) {
          docTotal = totalItemsSum;
          docNeto = Math.round(totalItemsSum / 1.19);
          docIva = totalItemsSum - docNeto;
        }
      }
    } else if (docTotal > 0 && Math.abs(totalItemsSum - docTotal) <= Math.max(100, docTotal * 0.05)) {
      parsedData.valoresYaIncluyenIva = true;
    }

    parsedData.montoTotalDocumento = docTotal;
    parsedData.montoNetoDocumento = docNeto;
    parsedData.montoIvaDocumento = docIva;

    res.json({
      success: true,
      data: parsedData,
    });
  } catch (error: any) {
    console.error('Error in /api/scan-document:', error);
    const friendlyError = sanitizeErrorMessage(error);
    res.status(500).json({
      success: false,
      error: friendlyError,
    });
  }
});

// ==================== SERVE FRONTEND ====================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
