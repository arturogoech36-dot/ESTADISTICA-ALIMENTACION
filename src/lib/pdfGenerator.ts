import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { InventoryItem } from '../types';
import { CategoryKey, CATEGORY_OPTIONS, getItemCategory } from './reportHelpers';

export function generateReportPDF(
  items: InventoryItem[],
  categoryKey: CategoryKey,
  dateLabel: string,
  recipients: string[],
  notes: string = ''
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const catOption = CATEGORY_OPTIONS.find((c) => c.key === categoryKey);
  const catLabel = catOption?.label || 'General';
  const nowStr = new Date().toLocaleDateString('es-CL') + ' ' + new Date().toLocaleTimeString('es-CL');

  // Naranja Vivo: [249, 113, 14], Ambar: [254, 183, 75], Dark Charcoal: [28, 25, 23], Cream: [255, 253, 249]
  const orangeColor = [249, 113, 14];
  const amberColor = [254, 183, 75];
  const darkColor = [28, 25, 23];

  // 1. Header Title Banner
  doc.setFillColor(28, 25, 23); // Dark Charcoal
  doc.rect(0, 0, 210, 28, 'F');

  // Orange accent line
  doc.setFillColor(249, 113, 14); // Naranja Vivo
  doc.rect(0, 28, 210, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('HAH HOSPITAL ALTO HOSPICIO - UNIDAD DE ALIMENTACIÓN', 14, 11);

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(254, 183, 75); // Ámbar
  doc.text('INFORME Y RESPALDO OFICIAL DE INVENTARIO Y RECEPCIÓN DE ALIMENTOS', 14, 17);

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(220, 215, 205);
  doc.text(`Responsable: Arturo Gómez Echegoyen (Bodega Tránsito) | Emisión: ${nowStr} | CÓD: HAH-ALIM-${Date.now().toString().slice(-6)}`, 14, 23);

  // 2. Metadata Box (Warm cream / white background)
  doc.setFillColor(254, 249, 240); // Soft warm cream
  doc.roundedRect(14, 34, 182, 22, 2, 2, 'F');

  doc.setTextColor(28, 25, 23);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text(`Categoría Alimentos:`, 18, 40);
  doc.setFont('helvetica', 'normal');
  doc.text(`${catLabel}`, 54, 40);

  doc.setFont('helvetica', 'bold');
  doc.text(`Período Evaluado:`, 18, 46);
  doc.setFont('helvetica', 'normal');
  doc.text(`${dateLabel}`, 54, 46);

  doc.setFont('helvetica', 'bold');
  doc.text(`Destinatarios:`, 18, 52);
  doc.setFont('helvetica', 'normal');
  doc.text(`${recipients.join(', ')}`, 54, 52);

  // 3. Executive Summary Metrics
  const totalMonto = items.reduce((sum, i) => sum + (i.valorTotal || 0), 0);
  const totalCantidad = items.reduce((sum, i) => sum + (i.cantidad || 0), 0);

  doc.setFillColor(255, 245, 230); // Amber tint
  doc.setDrawColor(254, 183, 75); // Amber border
  doc.roundedRect(14, 60, 182, 18, 2, 2, 'FD');

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(194, 65, 12); // Deep Orange
  doc.text(`RESUMEN EJECUTIVO CATEGORÍA:`, 18, 67);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(28, 25, 23);
  doc.text(`Entregas: `, 68, 67);
  doc.setFont('helvetica', 'bold');
  doc.text(`${items.length} Lotes`, 84, 67);

  doc.setFont('helvetica', 'normal');
  doc.text(`Volumen: `, 108, 67);
  doc.setFont('helvetica', 'bold');
  doc.text(`${totalCantidad.toLocaleString('es-CL')} Unid/Kg`, 124, 67);

  doc.setFont('helvetica', 'normal');
  doc.text(`Monto Total: `, 152, 67);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(249, 113, 14); // Naranja Vivo
  doc.text(`$${totalMonto.toLocaleString('es-CL')} CLP`, 172, 67);

  let startY = 82;

  if (notes.trim()) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(28, 25, 23);
    doc.text('Observaciones de Jefatura:', 14, startY);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.text(notes, 14, startY + 4);
    startY += 10;
  }

  // 4. Products Table
  const tableData = items.map((item, index) => [
    item.fecha,
    item.producto,
    item.unidadMedida,
    item.cantidad.toString(),
    item.quienRecibe,
    item.fechaVencimiento || 'N/A',
    `$${(item.valorUnitario || 0).toLocaleString('es-CL')}`,
    `$${(item.valorTotal || 0).toLocaleString('es-CL')}`
  ]);

  autoTable(doc, {
    startY: startY,
    head: [['Fecha', 'Producto / Alimento', 'U. Medida', 'Cant.', 'Recibió', 'Vencim.', 'Val. Unit', 'Val. Total']],
    body: tableData,
    theme: 'grid',
    headStyles: {
      fillColor: [249, 113, 14], // Naranja Vivo
      textColor: [255, 255, 255],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'left'
    },
    bodyStyles: {
      fontSize: 7.5,
      textColor: [28, 25, 23]
    },
    alternateRowStyles: {
      fillColor: [255, 253, 249] // Cream
    },
    columnStyles: {
      0: { cellWidth: 20 },
      1: { cellWidth: 45, fontStyle: 'bold' },
      2: { cellWidth: 22 },
      3: { cellWidth: 15, halign: 'center' },
      4: { cellWidth: 25 },
      5: { cellWidth: 20 },
      6: { cellWidth: 18, halign: 'right' },
      7: { cellWidth: 20, halign: 'right', fontStyle: 'bold' }
    },
    foot: [[
      'TOTALES',
      `${items.length} productos`,
      '',
      `${totalCantidad.toLocaleString('es-CL')}`,
      '',
      '',
      'TOTAL:',
      `$${totalMonto.toLocaleString('es-CL')} CLP`
    ]],
    footStyles: {
      fillColor: [254, 243, 225],
      textColor: [28, 25, 23],
      fontSize: 8,
      fontStyle: 'bold'
    },
    margin: { left: 14, right: 14 }
  });

  // 5. Signatures Block at bottom
  const finalY = (doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY + 25 : 220;

  // Ensure page limit check
  if (finalY < 250) {
    doc.setLineWidth(0.5);
    doc.setDrawColor(254, 183, 75);

    doc.line(20, finalY, 85, finalY);
    doc.line(125, finalY, 190, finalY);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(28, 25, 23);
    doc.text('FIRMA JEFATURA UNIDAD ALIMENTACIÓN', 525 / 10, finalY + 5, { align: 'center' });
    doc.text('ARTURO GÓMEZ ECHEGOYEN', 1575 / 10, finalY + 5, { align: 'center' });

    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(120, 113, 108);
    doc.text('HAH HOSPITAL ALTO HOSPICIO', 525 / 10, finalY + 9, { align: 'center' });
    doc.text('Responsable Bodega Tránsito HAH', 1575 / 10, finalY + 9, { align: 'center' });
  }

  // Save PDF file
  const fileName = `RESPALDO_INVENTARIO_HAH_${categoryKey}_${new Date().toISOString().split('T')[0]}.pdf`;
  doc.save(fileName);
}

/**
 * Print window handler that works seamlessly outside or inside iframe
 */
export function openPrintableWindow(
  items: InventoryItem[],
  categoryKey: CategoryKey,
  dateLabel: string,
  recipients: string[],
  notes: string = ''
) {
  const catOption = CATEGORY_OPTIONS.find((c) => c.key === categoryKey);
  const catLabel = catOption?.label || 'General';
  const nowStr = new Date().toLocaleDateString('es-CL') + ' ' + new Date().toLocaleTimeString('es-CL');

  const totalMonto = items.reduce((sum, i) => sum + (i.valorTotal || 0), 0);
  const totalCantidad = items.reduce((sum, i) => sum + (i.cantidad || 0), 0);

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Por favor habilite las ventanas emergentes en su navegador para imprimir el documento.');
    return;
  }

  const rowsHtml = items.map((item, idx) => `
    <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#fdfaf5'};">
      <td style="padding: 8px; border-bottom: 1px solid #fed7aa; font-weight: 500;">${item.fecha}</td>
      <td style="padding: 8px; border-bottom: 1px solid #fed7aa; font-weight: 700; color: #1c1917;">
        ${item.producto}
        ${item.observaciones ? `<br><span style="font-size: 10px; color: #78716c; font-weight: 400; italic;">${item.observaciones}</span>` : ''}
      </td>
      <td style="padding: 8px; border-bottom: 1px solid #fed7aa; color: #44403c;">${item.unidadMedida}</td>
      <td style="padding: 8px; border-bottom: 1px solid #fed7aa; text-align: center; font-weight: 700;">${item.cantidad}</td>
      <td style="padding: 8px; border-bottom: 1px solid #fed7aa; color: #44403c;">${item.quienRecibe}</td>
      <td style="padding: 8px; border-bottom: 1px solid #fed7aa; color: #44403c;">${item.fechaVencimiento || 'N/A'}</td>
      <td style="padding: 8px; border-bottom: 1px solid #fed7aa; text-align: right; font-family: monospace;">$${(item.valorUnitario || 0).toLocaleString('es-CL')}</td>
      <td style="padding: 8px; border-bottom: 1px solid #fed7aa; text-align: right; font-weight: 700; color: #ea580c; font-family: monospace;">$${(item.valorTotal || 0).toLocaleString('es-CL')}</td>
    </tr>
  `).join('');

  printWindow.document.write(`
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8">
      <title>Respaldo HAH - ${catLabel}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 20px; color: #1c1917; background: #fffdfa; line-height: 1.4; }
        .header { border-bottom: 3px solid #f9710e; padding-bottom: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-start; }
        .header h1 { margin: 0; font-size: 18px; font-weight: 900; text-transform: uppercase; color: #1c1917; }
        .header h2 { margin: 2px 0; font-size: 13px; color: #ea580c; text-transform: uppercase; font-weight: 700; }
        .meta-box { background: #fef8ee; border: 1px solid #fed7aa; border-radius: 8px; padding: 12px; font-size: 11px; margin-bottom: 16px; display: grid; grid-template-cols: 1fr 1fr; gap: 8px; }
        .summary-box { background: #fff5e6; border: 1px solid #feb74b; border-radius: 8px; padding: 12px; font-size: 12px; margin-bottom: 20px; }
        table { width: 100%; border-collapse: collapse; font-size: 11px; }
        th { background: #f9710e; color: #ffffff; text-transform: uppercase; font-size: 10px; padding: 8px; text-align: left; }
        .signatures { margin-top: 50px; display: flex; justify-content: space-between; text-align: center; font-size: 11px; }
        .sig-line { border-top: 1px solid #feb74b; width: 200px; margin: 0 auto 6px auto; }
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
          <div style="font-size: 11px; color: #78716c;">Sistema de Control, Inventario Estadístico y Control de Alimentos &bull; Responsable: Arturo Gómez Echegoyen (Bodega Tránsito)</div>
        </div>
        <div style="text-align: right; font-size: 11px; color: #78716c;">
          <strong>DOCUMENTO OFICIAL DE RESPALDO</strong><br>
          Fecha: ${nowStr}<br>
          CÓD: HAH-ALIM-${Date.now().toString().slice(-6)}
        </div>
      </div>

      <div class="meta-box">
        <div><strong>Categoría:</strong> ${catLabel}</div>
        <div><strong>Período:</strong> ${dateLabel}</div>
        <div style="grid-column: span 2;"><strong>Destinatarios:</strong> ${recipients.join(', ')}</div>
      </div>

      <div class="summary-box">
        <strong style="color: #c2410c;">RESUMEN EJECUTIVO CATEGORÍA:</strong>
        <span style="margin-left: 12px;"><strong>Entregas:</strong> ${items.length} Lotes</span>
        <span style="margin-left: 12px;"><strong>Volumen:</strong> ${totalCantidad.toLocaleString('es-CL')} Unid/Kg</span>
        <span style="margin-left: 12px; color: #f9710e;"><strong>Monto Total:</strong> $${totalMonto.toLocaleString('es-CL')} CLP</span>
        ${notes ? `<div style="margin-top: 6px; font-style: italic;">Obs: ${notes}</div>` : ''}
      </div>

      <table>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Producto / Alimento</th>
            <th>U. Medida</th>
            <th style="text-align: center;">Cant.</th>
            <th>Recibió</th>
            <th>Vencim.</th>
            <th style="text-align: right;">Val. Unit</th>
            <th style="text-align: right;">Val. Total</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
        <tfoot>
          <tr style="background: #fef3c7; font-weight: bold;">
            <td colspan="3" style="padding: 10px; text-transform: uppercase;">Total Categoría (${items.length} lotes)</td>
            <td style="padding: 10px; text-align: center;">${totalCantidad.toLocaleString('es-CL')}</td>
            <td colSpan="3" style="padding: 10px; text-align: right; text-transform: uppercase;">Monto Total Invertido:</td>
            <td style="padding: 10px; text-align: right; color: #f9710e; font-family: monospace; font-size: 13px;">$${totalMonto.toLocaleString('es-CL')} CLP</td>
          </tr>
        </tfoot>
      </table>

      <div class="signatures">
        <div>
          <div class="sig-line"></div>
          <strong>JEFATURA UNIDAD DE ALIMENTACIÓN</strong><br>
          <span style="color: #78716c;">HAH HOSPITAL ALTO HOSPICIO</span>
        </div>
        <div>
          <div class="sig-line"></div>
          <strong>ARTURO GÓMEZ ECHEGOYEN</strong><br>
          <span style="color: #78716c;">Responsable Bodega Tránsito (HAH)</span>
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
