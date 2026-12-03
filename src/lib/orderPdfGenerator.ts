import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PurchaseOrderSummary } from '../types';

/**
 * Generates an official PDF report for a Purchase Order status (Partial / Completed)
 */
export function generatePurchaseOrderPDF(order: PurchaseOrderSummary) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const nowStr = new Date().toLocaleDateString('es-CL') + ' ' + new Date().toLocaleTimeString('es-CL');
  const isCompletada = order.estado === 'COMPLETADA';
  const isParcial = order.estado === 'PARCIAL';

  // 1. Header Banner
  doc.setFillColor(28, 25, 23); // Dark Charcoal
  doc.rect(0, 0, 210, 28, 'F');

  // Status-colored accent line: Green if Completed, Orange/Amber if Partial, Slate if Pending
  if (isCompletada) {
    doc.setFillColor(16, 185, 129); // Emerald
  } else if (isParcial) {
    doc.setFillColor(249, 113, 14); // Orange
  } else {
    doc.setFillColor(120, 113, 108); // Slate
  }
  doc.rect(0, 28, 210, 2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('HAH HOSPITAL ALTO HOSPICIO - UNIDAD DE ALIMENTACIÓN', 14, 11);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(254, 183, 75); // Ámbar
  doc.text('CONTROL Y ESTADO DE RECEPCIÓN DE ORDEN DE COMPRA', 14, 17);

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(220, 215, 205);
  doc.text(`Responsable: Arturo Gómez Echegoyen (Bodega Tránsito) | Emisión: ${nowStr} | N° OC: ${order.numeroOrdenCompra}`, 14, 23);

  // 2. Order Metadata Box
  doc.setFillColor(254, 249, 240); // Soft warm cream
  doc.roundedRect(14, 34, 182, 26, 2, 2, 'F');

  doc.setTextColor(28, 25, 23);
  doc.setFontSize(8.5);

  doc.setFont('helvetica', 'bold');
  doc.text('N° Orden de Compra:', 18, 40);
  doc.setFont('helvetica', 'normal');
  doc.text(order.numeroOrdenCompra, 58, 40);

  doc.setFont('helvetica', 'bold');
  doc.text('Proveedor / Emisor:', 18, 46);
  doc.setFont('helvetica', 'normal');
  doc.text(order.proveedor, 58, 46);

  doc.setFont('helvetica', 'bold');
  doc.text('Fecha Emisión OC:', 18, 52);
  doc.setFont('helvetica', 'normal');
  doc.text(order.fechaEmision, 58, 52);

  // Right column of metadata box
  doc.setFont('helvetica', 'bold');
  doc.text('Estado de la OC:', 115, 40);
  doc.setFont('helvetica', 'bold');
  if (isCompletada) {
    doc.setTextColor(5, 150, 105);
    doc.text('COMPLETADA (100% Recibido)', 148, 40);
  } else if (isParcial) {
    doc.setTextColor(217, 119, 6);
    doc.text(`PARCIAL (${order.porcentajeCumplimientoTotal}% Avance)`, 148, 40);
  } else {
    doc.setTextColor(100, 116, 139);
    doc.text('PENDIENTE (Sin Recepciones)', 148, 40);
  }

  doc.setTextColor(28, 25, 23);
  doc.setFont('helvetica', 'bold');
  doc.text('Última Recepción:', 115, 46);
  doc.setFont('helvetica', 'normal');
  doc.text(order.fechaUltimaRecepcion || 'Sin recepciones a la fecha', 148, 46);

  doc.setFont('helvetica', 'bold');
  doc.text('Doc. Vinculados:', 115, 52);
  doc.setFont('helvetica', 'normal');
  doc.text(`${order.documentosVinculados.length} Guías / Facturas`, 148, 52);

  // 3. KPI Metrics Summary
  doc.setFillColor(255, 245, 230); // Amber tint
  doc.setDrawColor(254, 183, 75); // Amber border
  doc.roundedRect(14, 63, 182, 16, 2, 2, 'FD');

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(194, 65, 12);
  doc.text('RESUMEN DE CANTIDADES Y VALORES:', 18, 69);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(28, 25, 23);
  doc.text('Total Solicitado:', 18, 75);
  doc.setFont('helvetica', 'bold');
  doc.text(`${order.totalCantidadSolicitada.toLocaleString('es-CL')} un/kg`, 42, 75);

  doc.setFont('helvetica', 'normal');
  doc.text('Total Recibido:', 78, 75);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(16, 185, 129);
  doc.text(`${order.totalCantidadRecibida.toLocaleString('es-CL')} un/kg`, 100, 75);

  doc.setTextColor(28, 25, 23);
  doc.setFont('helvetica', 'normal');
  doc.text('Saldo Pendiente:', 135, 75);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(order.totalCantidadPendiente > 0 ? 225 : 100, order.totalCantidadPendiente > 0 ? 29 : 116, order.totalCantidadPendiente > 0 ? 72 : 139);
  doc.text(`${order.totalCantidadPendiente.toLocaleString('es-CL')} un/kg`, 160, 75);

  // 4. Products Table (Solicitado vs Recibido vs Pendiente)
  const itemsTableData = order.items.map((item) => {
    const estadoLabel = item.estado === 'COMPLETADA' 
      ? 'COMPLETADA' 
      : item.estado === 'PARCIAL' 
      ? `PARCIAL (${item.porcentajeCumplimiento}%)` 
      : 'PENDIENTE';

    // Summary of linked reception docs for this item
    const recDetails = item.recepciones.length > 0
      ? item.recepciones.map((r) => `${r.tipoDocumento === 'GUIA' ? 'Guía' : 'Fac.'} ${r.numeroDocumento} (${r.cantidad})`).join(', ')
      : 'Sin recepciones';

    return [
      item.producto,
      item.unidadMedida,
      item.cantidadSolicitada.toString(),
      item.cantidadRecibida.toString(),
      item.cantidadPendiente.toString(),
      `${item.porcentajeCumplimiento}%`,
      recDetails,
      estadoLabel,
    ];
  });

  autoTable(doc, {
    startY: 83,
    head: [['Producto / Alimento', 'U.M.', 'Sol.', 'Rec.', 'Pend.', '% Cumpl.', 'Guías / Facturas de Entrega', 'Estado Línea']],
    body: itemsTableData,
    theme: 'grid',
    headStyles: {
      fillColor: [249, 113, 14], // Orange
      textColor: [255, 255, 255],
      fontSize: 7.5,
      fontStyle: 'bold',
      halign: 'left',
    },
    bodyStyles: {
      fontSize: 7,
      textColor: [28, 25, 23],
    },
    alternateRowStyles: {
      fillColor: [255, 253, 249],
    },
    columnStyles: {
      0: { cellWidth: 38, fontStyle: 'bold' },
      1: { cellWidth: 14 },
      2: { cellWidth: 12, halign: 'center' },
      3: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 12, halign: 'center' },
      5: { cellWidth: 14, halign: 'center' },
      6: { cellWidth: 54 },
      7: { cellWidth: 26, fontStyle: 'bold' },
    },
    foot: [[
      'TOTAL GENERAL OC',
      '',
      order.totalCantidadSolicitada.toString(),
      order.totalCantidadRecibida.toString(),
      order.totalCantidadPendiente.toString(),
      `${order.porcentajeCumplimientoTotal}%`,
      `${order.documentosVinculados.length} documentos recibidos`,
      order.estado,
    ]],
    footStyles: {
      fillColor: [254, 243, 225],
      textColor: [28, 25, 23],
      fontSize: 7.5,
      fontStyle: 'bold',
    },
    margin: { left: 14, right: 14 },
  });

  let currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 8 : 160;

  // 5. Linked Documents Detail Table
  if (order.documentosVinculados.length > 0 && currentY < 230) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(28, 25, 23);
    doc.text('DOCUMENTOS DE RECEPCIÓN VINCULADOS A ESTA ORDEN DE COMPRA (GUÍAS Y FACTURAS):', 14, currentY);
    currentY += 4;

    const docsTableData = order.documentosVinculados.map((d) => [
      d.tipoDocumento === 'GUIA' ? 'GUÍA DE DESPACHO' : 'FACTURA',
      d.numeroDocumento,
      d.fecha,
      d.quienRecibe,
      `${d.itemsCount} productos`,
      `${d.totalCantidad.toLocaleString('es-CL')} un/kg`,
      `$${d.totalMonto.toLocaleString('es-CL')} CLP`,
    ]);

    autoTable(doc, {
      startY: currentY,
      head: [['Tipo Documento', 'N° Folio', 'Fecha Recepción', 'Responsable que Recibió', 'N° Ítems', 'Cant. Total', 'Monto Total']],
      body: docsTableData,
      theme: 'plain',
      headStyles: {
        fillColor: [28, 25, 23],
        textColor: [255, 255, 255],
        fontSize: 7,
        fontStyle: 'bold',
      },
      bodyStyles: {
        fontSize: 6.5,
        textColor: [40, 40, 40],
      },
      alternateRowStyles: {
        fillColor: [250, 247, 242],
      },
      margin: { left: 14, right: 14 },
    });

    currentY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 12 : currentY + 30;
  } else {
    currentY += 8;
  }

  // 6. Signatures Block
  if (currentY > 250) {
    doc.addPage();
    currentY = 40;
  }

  doc.setLineWidth(0.4);
  doc.setDrawColor(254, 183, 75);

  doc.line(20, currentY + 15, 75, currentY + 15);
  doc.line(80, currentY + 15, 135, currentY + 15);
  doc.line(140, currentY + 15, 195, currentY + 15);

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(28, 25, 23);
  doc.text('ARTURO GÓMEZ ECHEGOYEN', 47.5, currentY + 19, { align: 'center' });
  doc.text('JEFATURA UNIDAD ALIMENTACIÓN', 107.5, currentY + 19, { align: 'center' });
  doc.text('PROVEEDOR / TRANSPORTISTA', 167.5, currentY + 19, { align: 'center' });

  doc.setFontSize(6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(120, 113, 108);
  doc.text('Responsable Bodega Tránsito HAH', 47.5, currentY + 23, { align: 'center' });
  doc.text('HAH Hospital Alto Hospicio', 107.5, currentY + 23, { align: 'center' });
  doc.text('Recepción Conforme Entrega', 167.5, currentY + 23, { align: 'center' });

  const fileName = `ESTADO_ORDEN_COMPRA_${order.numeroOrdenCompra.replace(/[^a-zA-Z0-9_-]/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(fileName);
}

/**
 * Opens a print-formatted window to print the Purchase Order status directly
 */
export function openPrintablePurchaseOrderWindow(order: PurchaseOrderSummary) {
  const nowStr = new Date().toLocaleDateString('es-CL') + ' ' + new Date().toLocaleTimeString('es-CL');
  const isCompletada = order.estado === 'COMPLETADA';
  const isParcial = order.estado === 'PARCIAL';

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Por favor habilite las ventanas emergentes en su navegador para imprimir el informe.');
    return;
  }

  const itemsRowsHtml = order.items.map((item, idx) => `
    <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#fdfaf5'};">
      <td style="padding: 7px; border-bottom: 1px solid #fed7aa; font-weight: 700; color: #1c1917;">${item.producto}</td>
      <td style="padding: 7px; border-bottom: 1px solid #fed7aa; color: #44403c;">${item.unidadMedida}</td>
      <td style="padding: 7px; border-bottom: 1px solid #fed7aa; text-align: center; font-weight: 600;">${item.cantidadSolicitada}</td>
      <td style="padding: 7px; border-bottom: 1px solid #fed7aa; text-align: center; font-weight: 700; color: #047857;">${item.cantidadRecibida}</td>
      <td style="padding: 7px; border-bottom: 1px solid #fed7aa; text-align: center; font-weight: 700; color: ${item.cantidadPendiente > 0 ? '#b91c1c' : '#78716c'};">${item.cantidadPendiente}</td>
      <td style="padding: 7px; border-bottom: 1px solid #fed7aa; text-align: center; font-weight: bold;">${item.porcentajeCumplimiento}%</td>
      <td style="padding: 7px; border-bottom: 1px solid #fed7aa; font-size: 10px; color: #57534e;">
        ${item.recepciones.length > 0
          ? item.recepciones.map((r) => `<strong>${r.tipoDocumento === 'GUIA' ? 'Guía' : 'Fac.'} ${r.numeroDocumento}</strong> (${r.cantidad}) - ${r.fecha}`).join('<br>')
          : '<span style="color: #a8a29e; font-style: italic;">Sin entregas registradas</span>'
        }
      </td>
      <td style="padding: 7px; border-bottom: 1px solid #fed7aa; text-align: center;">
        <span style="display: inline-block; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: bold; ${
          item.estado === 'COMPLETADA'
            ? 'background: #d1fae5; color: #065f46;'
            : item.estado === 'PARCIAL'
            ? 'background: #fef3c7; color: #92400e;'
            : 'background: #f1f5f9; color: #475569;'
        }">
          ${item.estado}
        </span>
      </td>
    </tr>
  `).join('');

  const docsRowsHtml = order.documentosVinculados.map((d, idx) => `
    <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
      <td style="padding: 6px 8px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">
        ${d.tipoDocumento === 'GUIA' ? 'GUÍA DE DESPACHO' : 'FACTURA'}
      </td>
      <td style="padding: 6px 8px; border-bottom: 1px solid #e2e8f0; font-family: monospace; font-weight: bold;">${d.numeroDocumento}</td>
      <td style="padding: 6px 8px; border-bottom: 1px solid #e2e8f0;">${d.fecha}</td>
      <td style="padding: 6px 8px; border-bottom: 1px solid #e2e8f0;">${d.quienRecibe}</td>
      <td style="padding: 6px 8px; border-bottom: 1px solid #e2e8f0; text-align: center;">${d.itemsCount}</td>
      <td style="padding: 6px 8px; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: bold;">${d.totalCantidad.toLocaleString('es-CL')}</td>
      <td style="padding: 6px 8px; border-bottom: 1px solid #e2e8f0; text-align: right; font-weight: bold; color: #ea580c; font-family: monospace;">$${d.totalMonto.toLocaleString('es-CL')}</td>
    </tr>
  `).join('');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>Estado Orden de Compra ${order.numeroOrdenCompra} - HAH</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 24px; color: #1c1917; background: #fffdfa; line-height: 1.4; }
        .header { border-bottom: 3px solid #f9710e; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-start; }
        .header h1 { margin: 0; font-size: 18px; font-weight: 900; text-transform: uppercase; color: #1c1917; }
        .header h2 { margin: 2px 0; font-size: 13px; color: #ea580c; text-transform: uppercase; font-weight: 700; }
        .status-badge { display: inline-block; padding: 4px 12px; border-radius: 9999px; font-weight: 900; font-size: 13px; text-transform: uppercase; }
        .badge-completada { background: #10b981; color: white; }
        .badge-parcial { background: #f9710e; color: white; }
        .badge-pendiente { background: #64748b; color: white; }
        .meta-box { background: #fef8ee; border: 1px solid #fed7aa; border-radius: 8px; padding: 12px; font-size: 11px; margin-bottom: 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .summary-box { background: #fff5e6; border: 1px solid #feb74b; border-radius: 8px; padding: 12px; font-size: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
        table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 20px; }
        th { background: #f9710e; color: #ffffff; text-transform: uppercase; font-size: 10px; padding: 8px; text-align: left; }
        .th-sub { background: #1c1917; color: #ffffff; text-transform: uppercase; font-size: 10px; padding: 6px 8px; text-align: left; }
        .signatures { margin-top: 40px; display: flex; justify-content: space-between; text-align: center; font-size: 11px; }
        .sig-line { border-top: 1px solid #feb74b; width: 180px; margin: 0 auto 6px auto; }
        @media print {
          .no-print { display: none; }
          body { margin: 0; background: #ffffff; }
        }
      </style>
    </head>
    <body>
      <div class="no-print" style="margin-bottom: 16px; text-align: right;">
        <button onclick="window.print()" style="background: #f9710e; color: white; border: none; padding: 10px 20px; font-weight: bold; border-radius: 6px; cursor: pointer;">🖨️ Imprimir / Guardar como PDF</button>
      </div>

      <div class="header">
        <div>
          <h1>HAH HOSPITAL ALTO HOSPICIO</h1>
          <h2>UNIDAD DE ALIMENTACIÓN Y NUTRICIÓN</h2>
          <div style="font-size: 11px; color: #78716c;">Control y Seguimiento de Órdenes de Compra y Recepción de Alimentos &bull; Arturo Gómez Echegoyen (Bodega Tránsito)</div>
        </div>
        <div style="text-align: right; font-size: 11px; color: #78716c;">
          <strong>ESTADO DE ORDEN DE COMPRA</strong><br>
          Fecha de Informe: ${nowStr}<br>
          <div style="margin-top: 4px;">
            <span class="status-badge ${isCompletada ? 'badge-completada' : isParcial ? 'badge-parcial' : 'badge-pendiente'}">
              ${order.estado} (${order.porcentajeCumplimientoTotal}%)
            </span>
          </div>
        </div>
      </div>

      <div class="meta-box">
        <div><strong>N° Orden de Compra:</strong> <span style="font-family: monospace; font-size: 13px; font-weight: bold; color: #ea580c;">${order.numeroOrdenCompra}</span></div>
        <div><strong>Estado Actual:</strong> <strong>${order.estado}</strong> (${order.porcentajeCumplimientoTotal}% recibido)</div>
        <div><strong>Proveedor / Razón Social:</strong> ${order.proveedor}</div>
        <div><strong>Última Recepción:</strong> ${order.fechaUltimaRecepcion || 'Sin entregas'}</div>
        <div><strong>Fecha Emisión OC:</strong> ${order.fechaEmision}</div>
        <div><strong>Documentos Vinculados:</strong> ${order.documentosVinculados.length} Guías / Facturas</div>
      </div>

      <div class="summary-box">
        <div><strong>Total Solicitado en OC:</strong> <span style="font-weight: 800; font-size: 13px;">${order.totalCantidadSolicitada.toLocaleString('es-CL')} un/kg</span></div>
        <div><strong>Total Recibido:</strong> <span style="font-weight: 800; font-size: 13px; color: #059669;">${order.totalCantidadRecibida.toLocaleString('es-CL')} un/kg</span></div>
        <div><strong>Saldo Pendiente:</strong> <span style="font-weight: 800; font-size: 13px; color: ${order.totalCantidadPendiente > 0 ? '#b91c1c' : '#475569'};">${order.totalCantidadPendiente.toLocaleString('es-CL')} un/kg</span></div>
        <div><strong>Monto Estimado OC:</strong> <span style="font-weight: 800; font-size: 13px; color: #ea580c;">$${order.totalMontoSolicitado.toLocaleString('es-CL')} CLP</span></div>
      </div>

      <h3 style="font-size: 12px; text-transform: uppercase; margin-bottom: 6px; color: #1c1917;">Detalle de Alimentos e Historial de Recepciones</h3>
      <table>
        <thead>
          <tr>
            <th>Producto / Alimento</th>
            <th>U. Medida</th>
            <th style="text-align: center;">Cant. Sol.</th>
            <th style="text-align: center;">Cant. Rec.</th>
            <th style="text-align: center;">Pendiente</th>
            <th style="text-align: center;">% Cumpl.</th>
            <th>Guías y Facturas de Entrega</th>
            <th style="text-align: center;">Estado</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRowsHtml}
        </tbody>
        <tfoot>
          <tr style="background: #fef3c7; font-weight: bold;">
            <td colspan="2" style="padding: 8px; text-transform: uppercase;">Total General (${order.items.length} productos)</td>
            <td style="padding: 8px; text-align: center;">${order.totalCantidadSolicitada.toLocaleString('es-CL')}</td>
            <td style="padding: 8px; text-align: center; color: #059669;">${order.totalCantidadRecibida.toLocaleString('es-CL')}</td>
            <td style="padding: 8px; text-align: center; color: ${order.totalCantidadPendiente > 0 ? '#b91c1c' : '#475569'};">${order.totalCantidadPendiente.toLocaleString('es-CL')}</td>
            <td style="padding: 8px; text-align: center;">${order.porcentajeCumplimientoTotal}%</td>
            <td style="padding: 8px;">${order.documentosVinculados.length} documentos recibidos</td>
            <td style="padding: 8px; text-align: center;">${order.estado}</td>
          </tr>
        </tfoot>
      </table>

      ${order.documentosVinculados.length > 0 ? `
        <h3 style="font-size: 12px; text-transform: uppercase; margin-bottom: 6px; color: #1c1917; margin-top: 24px;">Registro de Documentos Vinculados (Guías y Facturas)</h3>
        <table>
          <thead>
            <tr>
              <th class="th-sub">Tipo Documento</th>
              <th class="th-sub">N° Folio</th>
              <th class="th-sub">Fecha Recepción</th>
              <th class="th-sub">Responsable que Recibió</th>
              <th class="th-sub" style="text-align: center;">N° Ítems</th>
              <th class="th-sub" style="text-align: right;">Cantidad Total</th>
              <th class="th-sub" style="text-align: right;">Monto Total</th>
            </tr>
          </thead>
          <tbody>
            ${docsRowsHtml}
          </tbody>
        </table>
      ` : ''}

      <div class="signatures">
        <div>
          <div class="sig-line"></div>
          <strong>ARTURO GÓMEZ ECHEGOYEN</strong><br>
          <span style="color: #78716c;">Responsable Bodega Tránsito HAH</span>
        </div>
        <div>
          <div class="sig-line"></div>
          <strong>JEFATURA UNIDAD DE ALIMENTACIÓN</strong><br>
          <span style="color: #78716c;">HAH Hospital Alto Hospicio</span>
        </div>
        <div>
          <div class="sig-line"></div>
          <strong>PROVEEDOR / TRANSPORTISTA</strong><br>
          <span style="color: #78716c;">Recepción Conforme</span>
        </div>
      </div>

      <script>
        setTimeout(() => { window.print(); }, 400);
      </script>
    </body>
    </html>
  `);

  printWindow.document.close();
}
