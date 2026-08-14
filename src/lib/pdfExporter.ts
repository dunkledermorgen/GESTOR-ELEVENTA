import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { RowData } from '../types';

export function generateOrderPDF(
  rows: RowData[],
  branchName: string,
  operatorName: string
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  const now = new Date();
  const dateStr = now.toLocaleDateString('es-MX', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const timeStr = now.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit'
  });

  // Filter rows with pedido > 0, or use all confirmed rows
  const exportRows = rows.filter(r => Number(r.pedido || 0) > 0);
  const targetRows = exportRows.length > 0 ? exportRows : rows;

  const totalPieces = targetRows.reduce((sum, r) => sum + Number(r.pedido || 0), 0);
  const totalVend = targetRows.reduce((sum, r) => sum + Number(r.vend || 0), 0);
  const totalValuation = targetRows.reduce((sum, r) => sum + (Number(r.pedido || 0) * Number(r.price || 0)), 0);

  // Header Banner - Eleventa corporate look
  doc.setFillColor(23, 50, 92); // Eleventa Navy Blue #17325C
  doc.rect(0, 0, 297, 24, 'F');

  // Accent line
  doc.setFillColor(0, 43, 153); // Eleventa Royal Blue #002B99
  doc.rect(0, 24, 297, 1.5, 'F');

  // Header Text
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('GESTOR PEDIDOS ELEVENTA - REPORTE OFICIAL DE PEDIDO', 12, 12);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(186, 230, 253);
  doc.text(`SUCURSAL: ${branchName.toUpperCase()}   |   OPERADOR: ${operatorName.toUpperCase()}   |   FECHA: ${dateStr} ${timeStr}`, 12, 19);

  // Right badges
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`SKUs: ${targetRows.length}`, 240, 11);
  doc.text(`PIEZAS: ${totalPieces} pz`, 240, 18);

  // Summary Metrics Bar
  doc.setFillColor(241, 245, 249);
  doc.rect(12, 28, 273, 10, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.rect(12, 28, 273, 10, 'S');

  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.text(`CÓDIGOS EVALUADOS: ${targetRows.length} SKUs`, 16, 34.5);
  doc.text(`TOTAL PIEZAS VENDIDAS: ${totalVend} pz`, 90, 34.5);
  doc.text(`TOTAL PIEZAS PEDIDAS: ${totalPieces} pz`, 160, 34.5);
  doc.text(`VALORIZACIÓN VENTA: $${totalValuation.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, 220, 34.5);

  // Table Data Columns
  const tableData = targetRows.map((r, index) => {
    const provClean = r.provText ? r.provText.trim() : (r.prov || 'GENERAL');
    const priceVal = Number(r.price || 0);

    return [
      (index + 1).toString(),
      r.code || '—',
      (r.desc || 'SIN DESCRIPCIÓN').toUpperCase(),
      (r.dept || 'GENERAL').toUpperCase(),
      (r.vend || 0).toString(),
      (r.inv || 0).toString(),
      (r.pedido || 0).toString(),
      `$${priceVal.toFixed(2)}`,
      String(provClean).toUpperCase()
    ];
  });

  autoTable(doc, {
    startY: 41,
    head: [[
      '#',
      'CÓDIGO',
      'DESCRIPCIÓN',
      'DEPARTAMENTO',
      'VENDIDAS',
      'INVENTARIO',
      'PEDIDO',
      'PRECIO VENTA',
      'PROVEEDOR ASIGNADO'
    ]],
    body: tableData,
    theme: 'grid',
    styles: {
      fontSize: 7.5,
      cellPadding: 1.8,
      overflow: 'linebreak',
      valign: 'middle',
      font: 'helvetica'
    },
    headStyles: {
      fillColor: [14, 39, 76], // Deep ocean navy
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'center'
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { halign: 'center', cellWidth: 30, fontStyle: 'bold' },
      2: { halign: 'left', cellWidth: 'auto', fontStyle: 'bold' },
      3: { halign: 'center', cellWidth: 30 },
      4: { halign: 'center', cellWidth: 20 },
      5: { halign: 'center', cellWidth: 20 },
      6: { halign: 'center', cellWidth: 20, fontStyle: 'bold', textColor: [2, 132, 199] },
      7: { halign: 'right', cellWidth: 26 },
      8: { halign: 'left', cellWidth: 40 }
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    margin: { left: 12, right: 12, top: 41, bottom: 15 },
    didDrawPage: (data) => {
      // Footer page numbering
      const totalPages = (doc as any).internal.getNumberOfPages();
      const currentPage = data.pageNumber;
      doc.setFontSize(8);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Farmacia Omega - Documento Oficial de Pedido - Página ${currentPage} de ${totalPages}`,
        12,
        202
      );
      doc.text(
        `Impreso el ${dateStr} a las ${timeStr}`,
        240,
        202
      );
    }
  });

  const fileName = `PEDIDO_${branchName.toUpperCase().replace(/\s+/g, '_')}_${now.toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);
}
