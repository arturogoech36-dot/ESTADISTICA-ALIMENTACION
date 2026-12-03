/**
 * ==============================================================================
 * BACKEND GOOGLE APPS SCRIPT - UNIDAD DE ALIMENTACIÓN HAH (HOSPITAL ALTO HOSPICIO)
 * Responsable: Arturo Gómez Echegoyen (Bodega Tránsito)
 * ==============================================================================
 * 
 * Este script actúa como API REST y Backend oficial para la aplicación web.
 * Permite recibir sincronizaciones en tiempo real desde la aplicación, gestionar
 * las 4 pestañas de inventario de forma automática, sin duplicidades, calculando
 * saldos de Órdenes de Compra y aplicando formatos y estilos profesionales.
 * 
 * PESTAÑAS ADMINISTRADAS:
 * 1. "Hoja 1 - Facturas y Guías": Recepciones físicas (Facturas y Guías).
 * 2. "Hoja 2 - Órdenes de Compra": Control de OC, cantidades solicitadas vs recepcionadas y saldos.
 * 3. "Ranking Consumo": Estadísticas de consumo acumulado y montos por alimento.
 * 4. "Catálogo Maestro": Lista oficial de alimentos y formatos solicitados.
 */

// Encabezados oficiales para cada pestaña
var HEADERS_HOJA_1 = [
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
  'OBSERVACIONES'
];

var HEADERS_HOJA_2 = [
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
  'FACTURAS / GUÍAS VINCULADAS'
];

var HEADERS_RANKING = [
  'PRODUCTO O ALIMENTO',
  'CANTIDAD TOTAL CONSUMIDA',
  'VALOR TOTAL ACUMULADO ($ CLP)',
  'FRECUENCIA DE RECEPCIONES'
];

var HEADERS_CATALOGO = [
  'CÓDIGO / ID',
  'CATEGORÍA DE ALIMENTO',
  'PRODUCTO O ALIMENTO',
  'FORMATO SOLICITADO OFICIAL'
];

/**
 * Manejador de peticiones GET
 * Permite consultar el estado del backend o leer datos desde la web app
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) || {};
    var action = params.action;

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) {
      return createJsonResponse({
        success: false,
        error: 'El script debe estar vinculado a una Hoja de Cálculo de Google Sheets activa.'
      });
    }

    if (action === 'ping') {
      return createJsonResponse({
        success: true,
        message: 'Backend Google Apps Script de Inventario HAH operativo y en línea.',
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'getData' || action === 'getInventory') {
      var sheet1 = getOrCreateSheet(ss, 'Hoja 1 - Facturas y Guías');
      var data = sheet1.getDataRange().getValues();
      var items = [];
      if (data.length > 1) {
        for (var i = 1; i < data.length; i++) {
          var row = data[i];
          if (!row[0] && !row[5]) continue; // fila vacía
          items.push({
            fecha: formatDateValue(row[0]),
            tipoDocumento: row[1] === 'GUÍA DE DESPACHO' ? 'GUIA' : 'FACTURA',
            numeroDocumento: String(row[2] || ''),
            numeroOrdenCompra: String(row[3] || ''),
            proveedor: String(row[4] || ''),
            producto: String(row[5] || ''),
            unidadMedida: String(row[6] || 'unidad'),
            cantidad: Number(row[7]) || 0,
            quienRecibe: String(row[8] || ''),
            fechaVencimiento: formatDateValue(row[9]),
            valorUnitario: Number(row[10]) || 0,
            porcentajeIva: Math.round((Number(row[11]) || 0.19) * (row[11] <= 1 ? 100 : 1)),
            valorTotal: Number(row[12]) || 0,
            observaciones: String(row[13] || '')
          });
        }
      }

      return createJsonResponse({
        success: true,
        count: items.length,
        items: items
      });
    }

    // URL oficial activa de la aplicación web
    var appUrl = 'https://ais-dev-b3olihsf47xredjxol7dpq-445641019940.us-east1.run.app';

    // Redirección directa y portal oficial de lanzamiento
    var html = '<!DOCTYPE html><html><head><meta charset="utf-8">' +
      '<title>Inventario Unidad Alimentación - HAH</title>' +
      '<meta name="viewport" content="width=device-width,initial-scale=1">' +
      '<meta http-equiv="refresh" content="0; url=' + appUrl + '">' +
      '<script>window.location.replace("' + appUrl + '");</script>' +
      '<style>' +
      'body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#030712;color:#f8fafc;margin:0;padding:24px;display:flex;align-items:center;justify-content:center;min-height:100vh;box-sizing:border-box;}' +
      '.card{background:#0b1329;border:1px solid #00d4ff;border-radius:24px;max-width:520px;width:100%;padding:36px;box-shadow:0 20px 45px -8px rgba(0,0,0,0.8), 0 0 32px rgba(0,212,255,0.38);text-align:center;}' +
      '.badge{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;background:rgba(16,185,129,0.15);color:#34d399;border:1px solid rgba(16,185,129,0.3);border-radius:9999px;font-size:12px;font-weight:700;margin-bottom:18px;}' +
      'h1{font-size:22px;font-weight:900;margin:0 0 8px;color:#ffffff;letter-spacing:-0.02em;}' +
      'p{color:#94a3b8;font-size:13.5px;line-height:1.6;margin:0 0 24px;}' +
      '.btn{display:block;background:linear-gradient(135deg, #00d4ff 0%, #0284c7 100%);color:#030712;text-decoration:none;font-weight:900;font-size:15px;padding:15px 24px;border-radius:14px;transition:all 0.2s;box-shadow:0 10px 25px -3px rgba(0,212,255,0.4);box-sizing:border-box;}' +
      '.btn:hover{transform:translateY(-2px);box-shadow:0 15px 30px -3px rgba(0,212,255,0.6);}' +
      '.hint{font-size:11px;color:#64748b;margin-top:20px;line-height:1.5;}' +
      '</style></head><body>' +
      '<div class="card">' +
      '<div class="badge"><span style="display:inline-block;width:8px;height:8px;background:#34d399;border-radius:50%"></span> SISTEMA ACTIVO Y CONECTADO</div>' +
      '<h1>Inventario Unidad Alimentación</h1>' +
      '<p>Redirigiendo a tu <strong>Aplicación Web Oficial de Bodega</strong> (con Escáner IA Gemini, Reportes PDF y Control de Órdenes de Compra)...</p>' +
      '<a href="' + appUrl + '" class="btn">🚀 Abrir Aplicación Web Principal</a>' +
      '<div class="hint">Hospital Alto Hospicio (HAH) &bull; Responsable: Arturo Gómez Echegoyen<br>Si no redirige automáticamente en 2 segundos, haz clic en el botón.</div>' +
      '</div></body></html>';

    return HtmlService.createHtmlOutput(html)
      .setTitle('Inventario Alimentos - HAH')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');

  } catch (err) {
    return createJsonResponse({
      success: false,
      error: 'Error en doGet: ' + err.toString()
    });
  }
}

/**
 * Función puente invocada directamente desde el HTML de Apps Script con google.script.run
 */
function getInventoryData() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) return [];
  var sheet1 = getOrCreateSheet(ss, 'Hoja 1 - Facturas y Guías');
  var data = sheet1.getDataRange().getValues();
  var items = [];
  if (data.length > 1) {
    for (var i = 1; i < data.length; i++) {
      var row = data[i];
      if (!row[0] && !row[5]) continue;
      items.push({
        fecha: formatDateValue(row[0]),
        tipoDocumento: row[1] === 'GUÍA DE DESPACHO' ? 'GUIA' : 'FACTURA',
        numeroDocumento: String(row[2] || ''),
        numeroOrdenCompra: String(row[3] || ''),
        proveedor: String(row[4] || ''),
        producto: String(row[5] || ''),
        unidadMedida: String(row[6] || 'unidad'),
        cantidad: Number(row[7]) || 0,
        quienRecibe: String(row[8] || ''),
        fechaVencimiento: formatDateValue(row[9]),
        valorUnitario: Number(row[10]) || 0,
        porcentajeIva: Math.round((Number(row[11]) || 0.19) * (row[11] <= 1 ? 100 : 1)),
        valorTotal: Number(row[12]) || 0,
        observaciones: String(row[13] || '')
      });
    }
  }
  return items;
}

/**
 * Agrega un nuevo ítem desde el formulario de Index.html vía google.script.run
 */
function appendItemToSheet(item) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('No hay hoja de cálculo activa');
  var items = getInventoryData();
  items.push(item);
  syncAllTabs(ss, items, []);
  return { success: true };
}

/**
 * Manejador de peticiones POST
 * Recibe datos enviados desde la aplicación web
 */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse({
        success: false,
        error: 'No se recibieron datos en el cuerpo de la petición POST.'
      });
    }

    var body;
    try {
      body = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return createJsonResponse({
        success: false,
        error: 'El cuerpo de la petición no contiene un JSON válido.'
      });
    }

    var action = body.action || 'syncAll';
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (!ss) {
      return createJsonResponse({
        success: false,
        error: 'El script debe estar vinculado a una Hoja de Cálculo activa de Google Sheets.'
      });
    }

    // Acción 1: Ping
    if (action === 'ping') {
      return createJsonResponse({
        success: true,
        message: 'Conexión exitosa con Backend Google Apps Script HAH.',
        timestamp: new Date().toISOString()
      });
    }

    // Acción 2: Sincronización completa (syncAll)
    if (action === 'syncAll' || action === 'syncInventory') {
      var items = body.items || body.inventory || [];
      var result = executeFullSync(ss, items, body.catalog);
      return createJsonResponse({
        success: true,
        message: 'Planilla Google Sheets sincronizada exitosamente en sus 4 pestañas.',
        stats: result,
        timestamp: new Date().toISOString()
      });
    }

    // Acción 3: Agregar nuevos ítems
    if (action === 'appendItems') {
      var newItems = body.newItems || [];
      var fullInventory = body.fullInventory || [];
      // Para garantizar cero duplicados y coherencia matemática en saldos de OC,
      // ejecutamos sincronización completa garantizada
      var itemsToSync = fullInventory.length > 0 ? fullInventory : newItems;
      var syncStats = executeFullSync(ss, itemsToSync, body.catalog);
      return createJsonResponse({
        success: true,
        message: 'Nuevos ítems procesados y planilla actualizada.',
        stats: syncStats,
        timestamp: new Date().toISOString()
      });
    }

    // Acción 4: Limpiar datos (manteniendo encabezados)
    if (action === 'clearData') {
      clearSheetContentsKeepHeaders(ss, 'Hoja 1 - Facturas y Guías');
      clearSheetContentsKeepHeaders(ss, 'Hoja 2 - Órdenes de Compra');
      clearSheetContentsKeepHeaders(ss, 'Ranking Consumo');
      return createJsonResponse({
        success: true,
        message: 'Registros de datos limpiados exitosamente. Encabezados y formatos preservados.'
      });
    }

    return createJsonResponse({
      success: false,
      error: 'Acción no soportada: ' + action
    });

  } catch (fatalErr) {
    return createJsonResponse({
      success: false,
      error: 'Error crítico en doPost: ' + fatalErr.toString()
    });
  }
}

/**
 * Ejecuta la sincronización completa y formateo de las 4 pestañas
 */
function executeFullSync(ss, allItems, customCatalog) {
  // 1. Pestaña 1: Hoja 1 - Facturas y Guías (SOLO recepciones físicas, NUNCA duplica OC)
  var sheet1 = getOrCreateSheet(ss, 'Hoja 1 - Facturas y Guías');
  
  // Migración: si existe "Registro Alimentos" y no "Hoja 1 - Facturas y Guías", renombrarla
  var oldSheet = ss.getSheetByName('Registro Alimentos');
  if (oldSheet && !sheet1) {
    oldSheet.setName('Hoja 1 - Facturas y Guías');
    sheet1 = oldSheet;
  }

  // Filtrar recepciones físicas (FACTURA o GUIA)
  var physicalReceptions = allItems.filter(function(item) {
    return item.tipoDocumento !== 'ORDEN_COMPRA';
  });

  // Preparar matriz de datos para Hoja 1
  var rowsHoja1 = [];
  for (var i = 0; i < physicalReceptions.length; i++) {
    var it = physicalReceptions[i];
    var valTotal = Number(it.valorTotal);
    if (!valTotal || isNaN(valTotal)) {
      valTotal = Math.round((Number(it.cantidad) || 0) * (Number(it.valorUnitario) || 0));
    }
    var ivaPct = Number(it.porcentajeIva);
    if (isNaN(ivaPct)) ivaPct = 19;
    var ivaDecimal = ivaPct > 1 ? ivaPct / 100 : ivaPct;

    rowsHoja1.push([
      it.fecha || '',
      it.tipoDocumento === 'GUIA' ? 'GUÍA DE DESPACHO' : 'FACTURA',
      it.numeroDocumento || 'S/N',
      it.numeroOrdenCompra || 'Sin OC',
      it.proveedor || '',
      it.producto || '',
      it.unidadMedida || 'unidad',
      Number(it.cantidad) || 0,
      it.quienRecibe || '',
      it.fechaVencimiento || 'N/A',
      Number(it.valorUnitario) || 0,
      ivaDecimal,
      valTotal,
      it.observaciones || ''
    ]);
  }

  // Limpiar y escribir Hoja 1
  sheet1.clear();
  sheet1.appendRow(HEADERS_HOJA_1);
  if (rowsHoja1.length > 0) {
    sheet1.getRange(2, 1, rowsHoja1.length, HEADERS_HOJA_1.length).setValues(rowsHoja1);
  }

  // Estilos Hoja 1
  applyHeaderStyle(sheet1, HEADERS_HOJA_1.length, '#132640', '#ffffff');
  var totalRowsH1 = Math.max(rowsHoja1.length, 1);
  if (rowsHoja1.length > 0) {
    // Formato moneda CLP en Valor Unitario (col 11) y Valor Total (col 13)
    sheet1.getRange(2, 11, rowsHoja1.length, 1).setNumberFormat('$#,##0');
    sheet1.getRange(2, 13, rowsHoja1.length, 1).setNumberFormat('$#,##0').setFontWeight('bold');
    // Formato porcentaje en IVA (col 12)
    sheet1.getRange(2, 12, rowsHoja1.length, 1).setNumberFormat('0%');
  }
  setPresetColumnWidths(sheet1, [120, 150, 130, 150, 160, 240, 110, 100, 200, 120, 130, 80, 140, 240]);
  enableFilterSafely(sheet1, HEADERS_HOJA_1.length, rowsHoja1.length + 1);

  // 2. Pestaña 2: Hoja 2 - Órdenes de Compra (Cálculo de solicitados, recepciones y saldos)
  var sheet2 = getOrCreateSheet(ss, 'Hoja 2 - Órdenes de Compra');
  var rowsHoja2 = compilePurchaseOrdersRows(allItems);

  sheet2.clear();
  sheet2.appendRow(HEADERS_HOJA_2);
  if (rowsHoja2.length > 0) {
    sheet2.getRange(2, 1, rowsHoja2.length, HEADERS_HOJA_2.length).setValues(rowsHoja2);
  }

  // Estilos Hoja 2
  applyHeaderStyle(sheet2, HEADERS_HOJA_2.length, '#1e2554', '#ffffff');
  if (rowsHoja2.length > 0) {
    // Formato moneda CLP en Valor Unitario (col 9) y Total Solicitado (col 10)
    sheet2.getRange(2, 9, rowsHoja2.length, 1).setNumberFormat('$#,##0');
    sheet2.getRange(2, 10, rowsHoja2.length, 1).setNumberFormat('$#,##0').setFontWeight('bold');
  }
  setPresetColumnWidths(sheet2, [150, 110, 160, 240, 100, 130, 140, 120, 130, 150, 140, 260]);
  enableFilterSafely(sheet2, HEADERS_HOJA_2.length, rowsHoja2.length + 1);

  // 3. Pestaña 3: Ranking Consumo (Calculado en tiempo real desde recepciones físicas)
  var sheet3 = getOrCreateSheet(ss, 'Ranking Consumo');
  var rowsRanking = computeRankingRowsFromReceptions(physicalReceptions);

  sheet3.clear();
  sheet3.appendRow(HEADERS_RANKING);
  if (rowsRanking.length > 0) {
    sheet3.getRange(2, 1, rowsRanking.length, HEADERS_RANKING.length).setValues(rowsRanking);
  }

  // Estilos Ranking
  applyHeaderStyle(sheet3, HEADERS_RANKING.length, '#1c1917', '#f59e0b');
  if (rowsRanking.length > 0) {
    sheet3.getRange(2, 3, rowsRanking.length, 1).setNumberFormat('$#,##0').setFontWeight('bold');
  }
  setPresetColumnWidths(sheet3, [300, 200, 200, 180]);
  enableFilterSafely(sheet3, HEADERS_RANKING.length, rowsRanking.length + 1);

  // 4. Pestaña 4: Catálogo Maestro
  var sheet4 = getOrCreateSheet(ss, 'Catálogo Maestro');
  if (sheet4.getLastRow() <= 1 && customCatalog && customCatalog.length > 0) {
    sheet4.clear();
    sheet4.appendRow(HEADERS_CATALOGO);
    var rowsCat = [];
    for (var c = 0; c < customCatalog.length; c++) {
      var catItem = customCatalog[c];
      rowsCat.push([
        catItem.codigo || ('ALIM-' + (c + 1)),
        catItem.categoria || 'Alimento',
        catItem.producto || '',
        catItem.formatoSolicitado || ''
      ]);
    }
    sheet4.getRange(2, 1, rowsCat.length, HEADERS_CATALOGO.length).setValues(rowsCat);
    applyHeaderStyle(sheet4, HEADERS_CATALOGO.length, '#0f172a', '#ffffff');
    setPresetColumnWidths(sheet4, [120, 180, 300, 260]);
  } else if (sheet4.getLastRow() === 0) {
    sheet4.appendRow(HEADERS_CATALOGO);
    applyHeaderStyle(sheet4, HEADERS_CATALOGO.length, '#0f172a', '#ffffff');
  }

  SpreadsheetApp.flush();

  return {
    receptionsCount: physicalReceptions.length,
    purchaseOrderRows: rowsHoja2.length,
    rankedProducts: rowsRanking.length
  };
}

/**
 * Calcula las filas de Órdenes de Compra y cruce con recepciones físicas
 */
function compilePurchaseOrdersRows(allItems) {
  var ocMap = {};
  var receptionsByOC = {};

  // Clasificar recepciones físicas por número de OC vinculada
  for (var i = 0; i < allItems.length; i++) {
    var item = allItems[i];
    var ocNum = normalizeOC(item.numeroOrdenCompra);

    if (item.tipoDocumento === 'ORDEN_COMPRA' || (!item.tipoDocumento && item.numeroOrdenCompra)) {
      // Registro maestro de Orden de Compra
      var ocKey = ocNum || ('OC-SIN-NUMERO-' + i);
      if (!ocMap[ocKey]) {
        ocMap[ocKey] = {
          numeroOrdenCompra: item.numeroOrdenCompra || 'Sin N° OC',
          fechaEmision: item.fecha || '',
          proveedor: item.proveedor || '',
          items: {}
        };
      }
      var pName = (item.producto || '').trim().toLowerCase();
      if (!ocMap[ocKey].items[pName]) {
        ocMap[ocKey].items[pName] = {
          producto: item.producto || '',
          unidadMedida: item.unidadMedida || 'unidad',
          cantidadSolicitada: Number(item.cantidad) || 0,
          valorUnitario: Number(item.valorUnitario) || 0,
          valorTotalSolicitado: Number(item.valorTotal) || Math.round((Number(item.cantidad) || 0) * (Number(item.valorUnitario) || 0))
        };
      } else {
        ocMap[ocKey].items[pName].cantidadSolicitada += Number(item.cantidad) || 0;
      }
    } else if (ocNum) {
      // Recepción física con OC vinculada
      if (!receptionsByOC[ocNum]) {
        receptionsByOC[ocNum] = [];
      }
      receptionsByOC[ocNum].push(item);
    }
  }

  // Generar filas para Hoja 2
  var rows = [];
  var ocKeys = Object.keys(ocMap);

  for (var k = 0; k < ocKeys.length; k++) {
    var oc = ocMap[ocKeys[k]];
    var ocClean = normalizeOC(oc.numeroOrdenCompra);
    var linkedReceptions = receptionsByOC[ocClean] || [];

    var itemNames = Object.keys(oc.items);
    for (var j = 0; j < itemNames.length; j++) {
      var it = oc.items[itemNames[j]];
      var targetProd = itemNames[j];

      // Sumar recepciones recibidas de este producto
      var cantRecibida = 0;
      var docsVinculadosArr = [];

      for (var r = 0; r < linkedReceptions.length; r++) {
        var rec = linkedReceptions[r];
        var recProd = (rec.producto || '').trim().toLowerCase();
        if (recProd === targetProd || recProd.indexOf(targetProd) !== -1 || targetProd.indexOf(recProd) !== -1) {
          var cant = Number(rec.cantidad) || 0;
          cantRecibida += cant;
          var labelDoc = (rec.tipoDocumento === 'GUIA' ? 'Guía' : 'Factura') + ' ' + (rec.numeroDocumento || 'S/N') + ' (' + cant + ' ' + it.unidadMedida + ')';
          docsVinculadosArr.push(labelDoc);
        }
      }

      var cantSolicitada = it.cantidadSolicitada;
      var saldo = Math.max(0, cantSolicitada - cantRecibida);

      var estado = 'PENDIENTE';
      if (cantRecibida >= cantSolicitada && cantSolicitada > 0) {
        estado = 'COMPLETADA';
      } else if (cantRecibida > 0) {
        estado = 'PARCIAL';
      }

      var docsText = docsVinculadosArr.length > 0 ? docsVinculadosArr.join(', ') : 'Sin recepciones aún';

      rows.push([
        oc.numeroOrdenCompra,
        oc.fechaEmision,
        oc.proveedor,
        it.producto,
        it.unidadMedida,
        cantSolicitada,
        cantRecibida,
        saldo,
        it.valorUnitario,
        it.valorTotalSolicitado,
        estado,
        docsText
      ]);
    }
  }

  return rows;
}

/**
 * Calcula ranking de consumo acumulado por producto
 */
function computeRankingRowsFromReceptions(receptions) {
  var map = {};
  for (var i = 0; i < receptions.length; i++) {
    var it = receptions[i];
    var p = (it.producto || '').trim();
    if (!p) continue;
    if (!map[p]) {
      map[p] = { cant: 0, val: 0, freq: 0 };
    }
    map[p].cant += (Number(it.cantidad) || 0);
    map[p].val += (Number(it.valorTotal) || 0);
    map[p].freq += 1;
  }

  var list = [];
  var prods = Object.keys(map);
  for (var j = 0; j < prods.length; j++) {
    var name = prods[j];
    list.push([name, map[name].cant, map[name].val, map[name].freq]);
  }

  // Ordenar de mayor a menor cantidad consumida
  list.sort(function(a, b) {
    return b[1] - a[1];
  });

  return list;
}

// ==============================================================================
// UTILIDADES Y FORMATEO VISUAL
// ==============================================================================

function getOrCreateSheet(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  return sheet;
}

function clearSheetContentsKeepHeaders(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) return;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow > 1 && lastCol > 0) {
    sheet.getRange(2, 1, lastRow - 1, lastCol).clearContent();
  }
}

function applyHeaderStyle(sheet, numCols, bgColorHex, textColorHex) {
  sheet.setFrozenRows(1);
  var headerRange = sheet.getRange(1, 1, 1, numCols);
  headerRange
    .setBackground(bgColorHex)
    .setFontColor(textColorHex)
    .setFontWeight('bold')
    .setFontSize(10)
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle')
    .setWrap(true);
  sheet.setRowHeight(1, 40);
}

function setPresetColumnWidths(sheet, widths) {
  for (var i = 0; i < widths.length; i++) {
    try {
      sheet.setColumnWidth(i + 1, widths[i]);
    } catch (e) {}
  }
}

function enableFilterSafely(sheet, numCols, numRows) {
  try {
    var existingFilter = sheet.getFilter();
    if (existingFilter) {
      existingFilter.remove();
    }
    sheet.getRange(1, 1, Math.max(numRows, 2), numCols).createFilter();
  } catch (e) {}
}

function normalizeOC(ocStr) {
  if (!ocStr) return '';
  return String(ocStr).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function formatDateValue(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(val);
}

function createJsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
