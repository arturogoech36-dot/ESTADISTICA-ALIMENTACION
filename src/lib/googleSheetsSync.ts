import { InventoryItem } from '../types';
import { MASTER_CATALOG } from '../data/masterCatalog';
import { compilePurchaseOrders } from './purchaseOrderHelpers';
import { setCachedAccessToken } from './googleAuth';

export const HOJA_1_REGISTRY_HEADERS = [
  'FECHA DE RECEPCIÓN',
  'TIPO DOCUMENTO',
  'N° FOLIO DOCUMENTO',
  'N° ORDEN DE COMPRA (VINCULADA)',
  'PROVEEDOR',
  'PRODUCTO O ALIMENTO',
  'UNIDAD DE MEDIDA',
  'CANTIDAD RECIBIDA',
  'QUIEN RECIBE (RESPONSABLE)',
  'FECHA DE VENCIMIENTO',
  'VALOR UNITARIO ($ CLP)',
  '% IVA',
  'VALOR TOTAL ($ CLP)',
  'OBSERVACIONES',
];

export const HOJA_2_OC_HEADERS = [
  'N° ORDEN DE COMPRA',
  'FECHA EMISIÓN',
  'PROVEEDOR',
  'PRODUCTO O ALIMENTO',
  'UNIDAD DE MEDIDA',
  'CANTIDAD SOLICITADA (OC)',
  'CANTIDAD RECEPCIONADA (REBAJADA)',
  'SALDO PENDIENTE',
  'VALOR UNITARIO ($ CLP)',
  'VALOR TOTAL SOLICITADO ($ CLP)',
  'ESTADO DE CUMPLIMIENTO',
  'FACTURAS / GUÍAS VINCULADAS',
];

export const RANKING_HEADERS = [
  'PRODUCTO O ALIMENTO',
  'CANTIDAD TOTAL CONSUMIDA',
  'VALOR TOTAL ACUMULADO ($ CLP)',
  'FRECUENCIA DE RECEPCIONES',
];

export const CATALOG_HEADERS = [
  'CÓDIGO / ID',
  'CATEGORÍA DE ALIMENTO',
  'PRODUCTO O ALIMENTO',
  'FORMATO SOLICITADO OFICIAL',
];

export interface SpreadsheetInfo {
  spreadsheetId: string;
  spreadsheetUrl: string;
  title: string;
}

/**
 * Creates a brand new Google Spreadsheet in the user's Google Drive with 4 separate formatted tabs:
 * 1. "Hoja 1 - Facturas y Guías"
 * 2. "Hoja 2 - Órdenes de Compra"
 * 3. "Ranking Consumo"
 * 4. "Catálogo Maestro"
 */
export async function createGoogleSpreadsheet(
  accessToken: string,
  title = 'INVENTARIO ALIMENTACION - HAH HOSPITAL ALTO HOSPICIO'
): Promise<SpreadsheetInfo> {
  const response = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: {
        title,
      },
      sheets: [
        {
          properties: {
            sheetId: 0,
            title: 'Hoja 1 - Facturas y Guías',
            gridProperties: { frozenRowCount: 1 },
          },
        },
        {
          properties: {
            sheetId: 1,
            title: 'Hoja 2 - Órdenes de Compra',
            gridProperties: { frozenRowCount: 1 },
          },
        },
        {
          properties: {
            sheetId: 2,
            title: 'Ranking Consumo',
            gridProperties: { frozenRowCount: 1 },
          },
        },
        {
          properties: {
            sheetId: 3,
            title: 'Catálogo Maestro',
            gridProperties: { frozenRowCount: 1 },
          },
        },
      ],
    }),
  });

  if (!response.ok) {
    if (response.status === 401) {
      setCachedAccessToken(null);
      throw new Error('La sesión de Google expiró. Por favor haz clic en "Conectar con Google Workspace" para renovar la conexión.');
    }
    const errorData = await response.json();
    console.error('Error al crear planilla Google Sheets:', errorData);
    throw new Error(errorData.error?.message || 'Error creando la planilla de Google Sheets');
  }

  const data = await response.json();
  const spreadsheetId = data.spreadsheetId;
  const spreadsheetUrl = data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;

  return {
    spreadsheetId,
    spreadsheetUrl,
    title,
  };
}

/**
 * Helper to convert Hoja 1 items (Facturas y Guías físicas) to 2D rows
 * STRICTLY filters out ORDEN_COMPRA to prevent duplication in Hoja 1.
 */
export function mapHoja1InventoryToRows(inventory: InventoryItem[]): (string | number)[][] {
  const recepciones = inventory.filter((item) => item.tipoDocumento !== 'ORDEN_COMPRA');
  return recepciones.map((item) => [
    item.fecha || '',
    item.tipoDocumento === 'GUIA' ? 'GUÍA DE DESPACHO' : 'FACTURA',
    item.numeroDocumento || 'S/N',
    item.numeroOrdenCompra || 'Sin OC',
    item.proveedor || '',
    item.producto || '',
    item.unidadMedida || 'unidad',
    item.cantidad ?? 0,
    item.quienRecibe || '',
    item.fechaVencimiento || 'N/A',
    item.valorUnitario ?? 0,
    (item.porcentajeIva ?? 19) / 100,
    item.valorTotal ?? 0,
    item.observaciones || '',
  ]);
}

/**
 * Helper to convert Hoja 2 items (Órdenes de Compra y Saldos) to 2D rows
 */
export function mapHoja2OCToRows(inventory: InventoryItem[]): (string | number)[][] {
  const purchaseOrders = compilePurchaseOrders(inventory);
  const rows: (string | number)[][] = [];

  purchaseOrders.forEach((oc) => {
    oc.items.forEach((item) => {
      const vinculadas = item.recepciones
        .map((r) => `${r.tipoDocumento === 'GUIA' ? 'Guía' : 'Factura'} ${r.numeroDocumento} (${r.cantidad} ${item.unidadMedida})`)
        .join(', ');

      const totalSolicitado = Math.round(item.cantidadSolicitada * item.valorUnitario);

      rows.push([
        oc.numeroOrdenCompra,
        oc.fechaEmision,
        oc.proveedor,
        item.producto,
        item.unidadMedida,
        item.cantidadSolicitada,
        item.cantidadRecibida,
        item.cantidadPendiente,
        item.valorUnitario,
        item.valorTotalSolicitado || totalSolicitado,
        item.estado,
        vinculadas || 'Sin recepciones aún',
      ]);
    });
  });

  return rows;
}

/**
 * Helper to compute ranking statistics from physical receptions
 */
export function computeRankingRows(inventory: InventoryItem[]): (string | number)[][] {
  const recepciones = inventory.filter((item) => item.tipoDocumento !== 'ORDEN_COMPRA');
  const map = new Map<string, { cant: number; val: number; freq: number }>();
  recepciones.forEach((item) => {
    const p = item.producto?.trim();
    if (!p) return;
    const curr = map.get(p) || { cant: 0, val: 0, freq: 0 };
    map.set(p, {
      cant: curr.cant + (item.cantidad || 0),
      val: curr.val + (item.valorTotal || 0),
      freq: curr.freq + 1,
    });
  });

  return Array.from(map.entries())
    .map(([prod, stats]) => [prod, stats.cant, stats.val, stats.freq])
    .sort((a, b) => (b[1] as number) - (a[1] as number));
}

/**
 * Helper to compute master catalog rows
 */
export function computeCatalogRows(): (string | number)[][] {
  return MASTER_CATALOG.map((item) => [
    item.codigo || `ALIM-${item.id.toString().padStart(3, '0')}`,
    item.categoria || 'Alimento',
    item.producto,
    item.formatoSolicitado || '',
  ]);
}

/**
 * Ensures required tabs exist and renames legacy tab names if present
 */
async function ensureSpreadsheetTabs(accessToken: string, spreadsheetId: string): Promise<Map<string, number>> {
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets(properties(sheetId,title))`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!metaRes.ok) {
    if (metaRes.status === 401 || metaRes.status === 403) {
      const errData = await metaRes.json().catch(() => ({}));
      const errText = JSON.stringify(errData);
      setCachedAccessToken(null);
      if (errText.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT') || errText.includes('insufficient authentication scopes')) {
        throw new Error('Permisos insuficientes de Google Sheets: Haz clic en "Reconectar Cuenta Google" y asegúrate de autorizar los permisos de Hojas de Cálculo.');
      }
      throw new Error('Sesión de Google Sheets no válida o expirada. Vuelve a iniciar sesión.');
    }
    return new Map();
  }

  const meta = await metaRes.json();
  const sheets: Array<{ properties: { sheetId: number; title: string } }> = meta.sheets || [];
  const map = new Map<string, number>();
  sheets.forEach((s) => map.set(s.properties.title, s.properties.sheetId));

  const requests: any[] = [];

  // Migration: If old "Registro Alimentos" exists and "Hoja 1 - Facturas y Guías" does not, rename it
  if (map.has('Registro Alimentos') && !map.has('Hoja 1 - Facturas y Guías')) {
    const sId = map.get('Registro Alimentos')!;
    requests.push({
      updateSheetProperties: {
        properties: {
          sheetId: sId,
          title: 'Hoja 1 - Facturas y Guías',
        },
        fields: 'title',
      },
    });
    map.delete('Registro Alimentos');
    map.set('Hoja 1 - Facturas y Guías', sId);
  }

  // Ensure "Hoja 1 - Facturas y Guías"
  if (!map.has('Hoja 1 - Facturas y Guías')) {
    requests.push({
      addSheet: {
        properties: {
          title: 'Hoja 1 - Facturas y Guías',
          gridProperties: { frozenRowCount: 1 },
        },
      },
    });
  }

  // Ensure "Hoja 2 - Órdenes de Compra"
  if (!map.has('Hoja 2 - Órdenes de Compra')) {
    requests.push({
      addSheet: {
        properties: {
          title: 'Hoja 2 - Órdenes de Compra',
          gridProperties: { frozenRowCount: 1 },
        },
      },
    });
  }

  // Ensure "Ranking Consumo"
  if (!map.has('Ranking Consumo')) {
    requests.push({
      addSheet: {
        properties: {
          title: 'Ranking Consumo',
          gridProperties: { frozenRowCount: 1 },
        },
      },
    });
  }

  // Ensure "Catálogo Maestro"
  if (!map.has('Catálogo Maestro')) {
    requests.push({
      addSheet: {
        properties: {
          title: 'Catálogo Maestro',
          gridProperties: { frozenRowCount: 1 },
        },
      },
    });
  }

  if (requests.length > 0) {
    const updateRes = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests }),
    });

    if (updateRes.ok) {
      const updateData = await updateRes.json();
      // Update our map with newly added sheet IDs
      if (updateData.replies) {
        updateData.replies.forEach((rep: any) => {
          if (rep.addSheet?.properties) {
            map.set(rep.addSheet.properties.title, rep.addSheet.properties.sheetId);
          }
        });
      }
    }
  }

  return map;
}

/**
 * Applies formatting and styles to all 4 tabs in Google Sheets
 */
export async function formatGoogleSheetTables(
  accessToken: string,
  spreadsheetId: string,
  inventoryCount = 50
): Promise<void> {
  try {
    const metaRes = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets(properties(sheetId,title))`,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      }
    );

    if (!metaRes.ok) return;
    const meta = await metaRes.json();
    const sheets: Array<{ properties: { sheetId: number; title: string } }> = meta.sheets || [];

    const hoja1Sheet = sheets.find((s) => s.properties.title === 'Hoja 1 - Facturas y Guías' || s.properties.title === 'Registro Alimentos');
    const hoja2Sheet = sheets.find((s) => s.properties.title === 'Hoja 2 - Órdenes de Compra');
    const rankSheet = sheets.find((s) => s.properties.title === 'Ranking Consumo');
    const catSheet = sheets.find((s) => s.properties.title === 'Catálogo Maestro');

    const requests: any[] = [];

    // Colors
    const headerBlueDark = { red: 0.08, green: 0.16, blue: 0.28 }; // Slate 900
    const headerIndigoDark = { red: 0.12, green: 0.14, blue: 0.32 }; // Indigo 900
    const headerCharcoal = { red: 0.11, green: 0.11, blue: 0.11 };
    const amberText = { red: 0.99, green: 0.75, blue: 0.3 };
    const whiteText = { red: 1.0, green: 1.0, blue: 1.0 };
    const borderGray = { red: 0.85, green: 0.85, blue: 0.85 };
    const headerBorderDark = { red: 0.04, green: 0.1, blue: 0.2 };

    // =========================================================================
    // FORMAT TAB 1: "Hoja 1 - Facturas y Guías"
    // =========================================================================
    if (hoja1Sheet) {
      const sId = hoja1Sheet.properties.sheetId;
      const numCols = HOJA_1_REGISTRY_HEADERS.length;
      const totalRows = Math.max(inventoryCount + 10, 100);

      // Freeze Header Row
      requests.push({
        updateSheetProperties: {
          properties: {
            sheetId: sId,
            gridProperties: { frozenRowCount: 1 },
          },
          fields: 'gridProperties.frozenRowCount',
        },
      });

      // Filter
      requests.push({
        setBasicFilter: {
          filter: {
            range: {
              sheetId: sId,
              startRowIndex: 0,
              endRowIndex: totalRows,
              startColumnIndex: 0,
              endColumnIndex: numCols,
            },
          },
        },
      });

      // Header style
      requests.push({
        repeatCell: {
          range: {
            sheetId: sId,
            startRowIndex: 0,
            endRowIndex: 1,
            startColumnIndex: 0,
            endColumnIndex: numCols,
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: headerBlueDark,
              textFormat: {
                foregroundColor: whiteText,
                bold: true,
                fontSize: 10,
              },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE',
              wrapStrategy: 'WRAP',
            },
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)',
        },
      });

      // Header height
      requests.push({
        updateDimensionProperties: {
          range: {
            sheetId: sId,
            dimension: 'ROWS',
            startIndex: 0,
            endIndex: 1,
          },
          properties: {
            pixelSize: 40,
          },
          fields: 'pixelSize',
        },
      });

      // Currency format on Valor Unitario (Col 10) and Valor Total (Col 12)
      requests.push({
        repeatCell: {
          range: {
            sheetId: sId,
            startRowIndex: 1,
            endRowIndex: totalRows,
            startColumnIndex: 10,
            endColumnIndex: 11,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: {
                type: 'CURRENCY',
                pattern: '$#,##0',
              },
              horizontalAlignment: 'RIGHT',
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat(numberFormat,horizontalAlignment,verticalAlignment)',
        },
      });

      requests.push({
        repeatCell: {
          range: {
            sheetId: sId,
            startRowIndex: 1,
            endRowIndex: totalRows,
            startColumnIndex: 12,
            endColumnIndex: 13,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: {
                type: 'CURRENCY',
                pattern: '$#,##0',
              },
              textFormat: {
                bold: true,
              },
              horizontalAlignment: 'RIGHT',
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat(numberFormat,textFormat,horizontalAlignment,verticalAlignment)',
        },
      });

      // Percent format on % IVA (Col 11)
      requests.push({
        repeatCell: {
          range: {
            sheetId: sId,
            startRowIndex: 1,
            endRowIndex: totalRows,
            startColumnIndex: 11,
            endColumnIndex: 12,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: {
                type: 'PERCENT',
                pattern: '0%',
              },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat(numberFormat,horizontalAlignment,verticalAlignment)',
        },
      });

      // Column Widths
      const hoja1Widths = [120, 150, 130, 150, 160, 240, 110, 100, 200, 120, 130, 80, 140, 240];
      hoja1Widths.forEach((px, colIdx) => {
        requests.push({
          updateDimensionProperties: {
            range: {
              sheetId: sId,
              dimension: 'COLUMNS',
              startIndex: colIdx,
              endIndex: colIdx + 1,
            },
            properties: {
              pixelSize: px,
            },
            fields: 'pixelSize',
          },
        });
      });
    }

    // =========================================================================
    // FORMAT TAB 2: "Hoja 2 - Órdenes de Compra"
    // =========================================================================
    if (hoja2Sheet) {
      const sId = hoja2Sheet.properties.sheetId;
      const numCols = HOJA_2_OC_HEADERS.length;
      const totalRows = 150;

      // Freeze Header
      requests.push({
        updateSheetProperties: {
          properties: {
            sheetId: sId,
            gridProperties: { frozenRowCount: 1 },
          },
          fields: 'gridProperties.frozenRowCount',
        },
      });

      // Filter
      requests.push({
        setBasicFilter: {
          filter: {
            range: {
              sheetId: sId,
              startRowIndex: 0,
              endRowIndex: totalRows,
              startColumnIndex: 0,
              endColumnIndex: numCols,
            },
          },
        },
      });

      // Header style
      requests.push({
        repeatCell: {
          range: {
            sheetId: sId,
            startRowIndex: 0,
            endRowIndex: 1,
            startColumnIndex: 0,
            endColumnIndex: numCols,
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: headerIndigoDark,
              textFormat: {
                foregroundColor: whiteText,
                bold: true,
                fontSize: 10,
              },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE',
              wrapStrategy: 'WRAP',
            },
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)',
        },
      });

      // Currency format on Valor Unitario (Col 8) and Valor Total Solicitado (Col 9)
      requests.push({
        repeatCell: {
          range: {
            sheetId: sId,
            startRowIndex: 1,
            endRowIndex: totalRows,
            startColumnIndex: 8,
            endColumnIndex: 9,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: {
                type: 'CURRENCY',
                pattern: '$#,##0',
              },
              horizontalAlignment: 'RIGHT',
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat(numberFormat,horizontalAlignment,verticalAlignment)',
        },
      });

      requests.push({
        repeatCell: {
          range: {
            sheetId: sId,
            startRowIndex: 1,
            endRowIndex: totalRows,
            startColumnIndex: 9,
            endColumnIndex: 10,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: {
                type: 'CURRENCY',
                pattern: '$#,##0',
              },
              textFormat: {
                bold: true,
              },
              horizontalAlignment: 'RIGHT',
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat(numberFormat,textFormat,horizontalAlignment,verticalAlignment)',
        },
      });

      // Column widths
      const hoja2Widths = [150, 110, 160, 240, 100, 130, 140, 120, 130, 150, 140, 260];
      hoja2Widths.forEach((px, colIdx) => {
        requests.push({
          updateDimensionProperties: {
            range: {
              sheetId: sId,
              dimension: 'COLUMNS',
              startIndex: colIdx,
              endIndex: colIdx + 1,
            },
            properties: {
              pixelSize: px,
            },
            fields: 'pixelSize',
          },
        });
      });
    }

    // =========================================================================
    // FORMAT TAB 3: "Ranking Consumo"
    // =========================================================================
    if (rankSheet) {
      const sId = rankSheet.properties.sheetId;
      const numCols = RANKING_HEADERS.length;
      const totalRows = 200;

      // Freeze Header
      requests.push({
        updateSheetProperties: {
          properties: {
            sheetId: sId,
            gridProperties: { frozenRowCount: 1 },
          },
          fields: 'gridProperties.frozenRowCount',
        },
      });

      // Filter
      requests.push({
        setBasicFilter: {
          filter: {
            range: {
              sheetId: sId,
              startRowIndex: 0,
              endRowIndex: totalRows,
              startColumnIndex: 0,
              endColumnIndex: numCols,
            },
          },
        },
      });

      // Header style
      requests.push({
        repeatCell: {
          range: {
            sheetId: sId,
            startRowIndex: 0,
            endRowIndex: 1,
            startColumnIndex: 0,
            endColumnIndex: numCols,
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: headerCharcoal,
              textFormat: {
                foregroundColor: amberText,
                bold: true,
                fontSize: 10,
              },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE',
              wrapStrategy: 'WRAP',
            },
          },
          fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)',
        },
      });

      // Currency on Col 2
      requests.push({
        repeatCell: {
          range: {
            sheetId: sId,
            startRowIndex: 1,
            endRowIndex: totalRows,
            startColumnIndex: 2,
            endColumnIndex: 3,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: {
                type: 'CURRENCY',
                pattern: '$#,##0',
              },
              textFormat: {
                bold: true,
              },
              horizontalAlignment: 'RIGHT',
              verticalAlignment: 'MIDDLE',
            },
          },
          fields: 'userEnteredFormat(numberFormat,textFormat,horizontalAlignment,verticalAlignment)',
        },
      });

      const rankWidths = [300, 200, 200, 180];
      rankWidths.forEach((px, colIdx) => {
        requests.push({
          updateDimensionProperties: {
            range: {
              sheetId: sId,
              dimension: 'COLUMNS',
              startIndex: colIdx,
              endIndex: colIdx + 1,
            },
            properties: {
              pixelSize: px,
            },
            fields: 'pixelSize',
          },
        });
      });
    }

    // =========================================================================
    // FORMAT TAB 4: "Catálogo Maestro"
    // =========================================================================
    if (catSheet) {
      const sId = catSheet.properties.sheetId;
      const numCols = CATALOG_HEADERS.length;
      const totalRows = MASTER_CATALOG.length + 10;

      // Freeze Header
      requests.push({
        updateSheetProperties: {
          properties: {
            sheetId: sId,
            gridProperties: { frozenRowCount: 1 },
          },
          fields: 'gridProperties.frozenRowCount',
        },
      });

      // Filter
      requests.push({
        setBasicFilter: {
          filter: {
            range: {
              sheetId: sId,
              startRowIndex: 0,
              endRowIndex: totalRows,
              startColumnIndex: 0,
              endColumnIndex: numCols,
            },
          },
        },
      });

      const catWidths = [120, 180, 300, 260];
      catWidths.forEach((px, colIdx) => {
        requests.push({
          updateDimensionProperties: {
            range: {
              sheetId: sId,
              dimension: 'COLUMNS',
              startIndex: colIdx,
              endIndex: colIdx + 1,
            },
            properties: {
              pixelSize: px,
            },
            fields: 'pixelSize',
          },
        });
      });
    }

    if (requests.length > 0) {
      await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests }),
      });
    }
  } catch (err) {
    console.warn('Advertencia al aplicar formato visual a Google Sheets:', err);
  }
}

/**
 * Overwrites / populates all 4 tabs in the Google Spreadsheet:
 * 1. Hoja 1 - Facturas y Guías (Only physical receptions, strictly NO duplicates with OC)
 * 2. Hoja 2 - Órdenes de Compra (Only Purchase orders with balances and requested vs received)
 * 3. Ranking Consumo (From Hoja 1)
 * 4. Catálogo Maestro (Official catalog)
 */
export async function syncAllTabsToGoogleSheets(
  accessToken: string,
  spreadsheetId: string,
  inventory: InventoryItem[]
): Promise<void> {
  // 1. Ensure required tabs exist and handle migrations
  await ensureSpreadsheetTabs(accessToken, spreadsheetId);

  // 2. Clear existing sheet contents to eliminate any ghost / duplicated rows from previous syncs
  const clearRanges = [
    "'Hoja 1 - Facturas y Guías'!A1:Z5000",
    "'Hoja 2 - Órdenes de Compra'!A1:Z5000",
    "'Ranking Consumo'!A1:Z5000",
    "'Catálogo Maestro'!A1:Z5000",
  ];

  for (const r of clearRanges) {
    try {
      const clearRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(r)}:clear`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
        }
      );
      if (!clearRes.ok) {
        if (clearRes.status === 403 || clearRes.status === 401) {
          const errData = await clearRes.json().catch(() => ({}));
          const errStr = JSON.stringify(errData);
          if (errStr.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT') || errStr.includes('insufficient authentication scopes')) {
            setCachedAccessToken(null);
            throw new Error('Permisos insuficientes de Google Sheets: Por favor haz clic en "Reconectar Cuenta Google" y autoriza el acceso a Hojas de Cálculo.');
          }
        }
      }
    } catch (e: any) {
      if (e.message?.includes('Permisos insuficientes')) {
        throw e;
      }
      // ignore if tab name didn't match during first creation
    }
  }

  // 3. Prepare data for all 4 tabs
  const hoja1Values = [HOJA_1_REGISTRY_HEADERS, ...mapHoja1InventoryToRows(inventory)];
  const hoja2Values = [HOJA_2_OC_HEADERS, ...mapHoja2OCToRows(inventory)];
  const rankingValues = [RANKING_HEADERS, ...computeRankingRows(inventory)];
  const catalogValues = [CATALOG_HEADERS, ...computeCatalogRows()];

  const batchUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`;

  const body = {
    valueInputOption: 'USER_ENTERED',
    data: [
      {
        range: "'Hoja 1 - Facturas y Guías'!A1",
        values: hoja1Values,
      },
      {
        range: "'Hoja 2 - Órdenes de Compra'!A1",
        values: hoja2Values,
      },
      {
        range: "'Ranking Consumo'!A1",
        values: rankingValues,
      },
      {
        range: "'Catálogo Maestro'!A1",
        values: catalogValues,
      },
    ],
  };

  const response = await fetch(batchUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    if (response.status === 401) {
      setCachedAccessToken(null);
      throw new Error('La sesión de Google expiró. Por favor reconecta tu cuenta.');
    }

    let errMsg = `Error HTTP ${response.status} (${response.statusText})`;
    try {
      const text = await response.text();
      try {
        const json = JSON.parse(text);
        if (json?.error?.message) {
          errMsg = json.error.message;
        } else if (json?.message) {
          errMsg = json.message;
        }
      } catch {
        if (text && text.length < 300) errMsg = text;
      }
    } catch {}

    console.warn('Google Sheets API response error:', {
      status: response.status,
      statusText: response.statusText,
      message: errMsg,
    });

    if (
      errMsg.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT') ||
      errMsg.includes('insufficient authentication scopes') ||
      response.status === 403
    ) {
      setCachedAccessToken(null);
      throw new Error(
        'Permisos insuficientes de Google Sheets: Para sincronizar directamente por OAuth, la API de Google Sheets debe estar autorizada. Te recomendamos usar la pestaña "Backend Apps Script (Recomendado)" que conecta de forma automática y directa sin errores de permisos.'
      );
    }

    throw new Error(errMsg || 'Falló la sincronización con Google Sheets');
  }

  // Apply formatting (filters, headers, frozen rows, widths)
  await formatGoogleSheetTables(accessToken, spreadsheetId, inventory.length);
}

/**
 * Appends new items or refreshes sheets with full consistency between Hoja 1 and Hoja 2
 */
export async function appendItemsToGoogleSheets(
  accessToken: string,
  spreadsheetId: string,
  newItems: InventoryItem[],
  fullInventory: InventoryItem[]
): Promise<void> {
  // To ensure 100% integrity, zero duplication, and accurate OC balance deductions,
  // we perform a clean sync of the 4 tabs.
  await syncAllTabsToGoogleSheets(accessToken, spreadsheetId, fullInventory);
}
