import { SCHOOL_INFO, type BajuOrderRecord } from '../types';
import { formatTarikhPendek } from './dateUtils';
import { formatRm } from './yuranSeedData';

/**
 * Generates a crisp high-DPI PNG or JPEG invoice image entirely on HTML5 Canvas
 * so it downloads reliably on iPhone (Safari), Android (Chrome), and desktop browsers
 * with zero CSS/CORS issues.
 */
export function downloadBajuInvoiceImage(
  order: BajuOrderRecord,
  format: 'png' | 'jpeg',
  showPhone: boolean
): void {
  const width = 920;
  const pad = 44;
  const tableTopPadding = 16;
  const rowHeight = 46;
  const items = order.items.length > 0 ? order.items : [];

  const noteLines = order.catatan?.trim()
    ? wrapTextLines(`Catatan: ${order.catatan.trim()}`, width - pad * 2, 16)
    : [];

  const height =
    340 +
    tableTopPadding +
    46 +
    Math.max(1, items.length) * rowHeight +
    54 +
    (noteLines.length > 0 ? 28 + noteLines.length * 22 : 0) +
    110;

  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(scale, scale);

  // White background (required for JPEG)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Top SMKDWMS color stripe (Green - Gold - Red)
  const stripeW = width / 3;
  ctx.fillStyle = '#0E5A36';
  ctx.fillRect(0, 0, stripeW, 10);
  ctx.fillStyle = '#FACC15';
  ctx.fillRect(stripeW, 0, stripeW, 10);
  ctx.fillStyle = '#C81E1E';
  ctx.fillRect(stripeW * 2, 0, width - stripeW * 2, 10);

  // Outer subtle border
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, width - 2, height - 2);

  let y = 52;

  // School Header
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 21px system-ui, -apple-system, sans-serif';
  ctx.fillText(SCHOOL_INFO.nama, pad, y);

  ctx.fillStyle = '#9D174D';
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('INVOIS', width - pad, y);
  ctx.textAlign = 'left';

  y += 24;
  ctx.fillStyle = '#475569';
  ctx.font = '600 14px system-ui, -apple-system, sans-serif';
  ctx.fillText(SCHOOL_INFO.program, pad, y);

  ctx.fillStyle = '#334155';
  ctx.font = 'bold 14px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(order.noInvois, width - pad, y);
  ctx.textAlign = 'left';

  y += 20;
  ctx.fillStyle = '#64748b';
  ctx.font = '13px system-ui, -apple-system, sans-serif';
  ctx.fillText(SCHOOL_INFO.alamat, pad, y);

  ctx.fillStyle = '#64748b';
  ctx.font = '13px ui-monospace, SFMono-Regular, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`Tarikh: ${formatTarikhPendek(order.tarikh)}`, width - pad, y);
  ctx.textAlign = 'left';

  // Divider
  y += 20;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(pad, y);
  ctx.lineTo(width - pad, y);
  ctx.stroke();

  // Title Tag
  y += 30;
  ctx.fillStyle = '#9D174D';
  ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
  ctx.fillText("TEMPAHAN BAJU MBPK SMK DATO' WAN MOHD SAMAN", pad, y);

  // Buyer Info Box
  y += 18;
  const boxH = 104;
  ctx.fillStyle = '#fdf2f8';
  ctx.strokeStyle = '#fbcfe8';
  ctx.lineWidth = 1.5;
  roundRect(ctx, pad, y, width - pad * 2, boxH, 12);
  ctx.fill();
  ctx.stroke();

  const col1X = pad + 20;
  const col2X = width / 2 + 12;

  ctx.fillStyle = '#831843';
  ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('NAMA MURID', col1X, y + 26);
  ctx.fillText('NAMA WARIS', col2X, y + 26);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(order.namaMurid, 34), col1X, y + 48);
  ctx.fillText(truncateText(order.namaWaris, 34), col2X, y + 48);

  ctx.fillStyle = '#831843';
  ctx.font = 'bold 12px system-ui, -apple-system, sans-serif';
  ctx.fillText('STATUS', col1X, y + 74);
  ctx.fillText('NO. TELEFON', col2X, y + 74);

  ctx.fillStyle = '#0f172a';
  ctx.font = '600 14px system-ui, -apple-system, sans-serif';
  ctx.fillText(order.status, col1X, y + 94);
  ctx.font = '600 14px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(
    showPhone && order.noTelefon ? order.noTelefon : 'Disorok (Admin sahaja)',
    col2X,
    y + 94
  );

  // Table
  y += boxH + 28 + tableTopPadding;
  const tableW = width - pad * 2;
  const cols = [
    { label: 'Bil', w: 50, align: 'center' as const },
    { label: 'Jenis Baju', w: tableW - 50 - 110 - 80 - 125 - 135, align: 'left' as const },
    { label: 'Saiz', w: 110, align: 'center' as const },
    { label: 'Qty', w: 80, align: 'center' as const },
    { label: 'Harga (RM)', w: 125, align: 'right' as const },
    { label: 'Jumlah (RM)', w: 135, align: 'right' as const },
  ];

  // Header row
  ctx.fillStyle = '#fce7f3';
  ctx.fillRect(pad, y, tableW, 40);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad, y, tableW, 40);

  let cx = pad;
  ctx.fillStyle = '#831843';
  ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
  for (const col of cols) {
    if (col.align === 'center') {
      ctx.textAlign = 'center';
      ctx.fillText(col.label, cx + col.w / 2, y + 25);
    } else if (col.align === 'right') {
      ctx.textAlign = 'right';
      ctx.fillText(col.label, cx + col.w - 12, y + 25);
    } else {
      ctx.textAlign = 'left';
      ctx.fillText(col.label, cx + 12, y + 25);
    }
    cx += col.w;
  }
  ctx.textAlign = 'left';
  y += 40;

  // Data rows
  items.forEach((it, idx) => {
    ctx.fillStyle = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
    ctx.fillRect(pad, y, tableW, rowHeight);
    ctx.strokeStyle = '#cbd5e1';
    ctx.strokeRect(pad, y, tableW, rowHeight);

    const vals = [
      String(idx + 1),
      truncateText(it.jenisBaju, 36),
      truncateText(it.saiz || '-', 14),
      String(it.kuantiti),
      `RM ${formatRm(it.harga)}`,
      `RM ${formatRm(it.jumlah)}`,
    ];

    cx = pad;
    vals.forEach((val, vIdx) => {
      const col = cols[vIdx];
      ctx.fillStyle = vIdx === 1 || vIdx === 5 ? '#0f172a' : '#334155';
      ctx.font =
        vIdx === 1 || vIdx === 5
          ? 'bold 13px system-ui, -apple-system, sans-serif'
          : '13px system-ui, -apple-system, sans-serif';
      if (vIdx >= 4 || vIdx === 0 || vIdx === 3) {
        ctx.font =
          vIdx === 5
            ? 'bold 13px ui-monospace, SFMono-Regular, monospace'
            : '13px ui-monospace, SFMono-Regular, monospace';
      }

      if (col.align === 'center') {
        ctx.textAlign = 'center';
        ctx.fillText(val, cx + col.w / 2, y + 28);
      } else if (col.align === 'right') {
        ctx.textAlign = 'right';
        ctx.fillText(val, cx + col.w - 12, y + 28);
      } else {
        ctx.textAlign = 'left';
        ctx.fillText(val, cx + 12, y + 28);
      }
      cx += col.w;
    });
    ctx.textAlign = 'left';
    y += rowHeight;
  });

  // Total Row
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(pad, y, tableW, 50);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('JUMLAH BAYARAN PERLU DIBAYAR', width - pad - 155, y + 31);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 19px ui-monospace, SFMono-Regular, monospace';
  ctx.fillText(`RM ${formatRm(order.jumlahBayaran)}`, width - pad - 12, y + 32);
  ctx.textAlign = 'left';
  y += 50;

  // Notes
  if (noteLines.length > 0) {
    y += 26;
    ctx.fillStyle = '#475569';
    ctx.font = '13px system-ui, -apple-system, sans-serif';
    for (const line of noteLines) {
      ctx.fillText(line, pad, y);
      y += 20;
    }
  }

  // Footer WhatsApp Note
  const footerY = height - 48;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pad, footerY - 22);
  ctx.lineTo(width - pad, footerY - 22);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = '12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    'Sebarang pertanyaan boleh berhubung dengan Cikgu Afiqah di talian 0174689769 (WhatsApp).',
    width / 2,
    footerY
  );
  ctx.fillStyle = '#94a3b8';
  ctx.font = '11px system-ui, -apple-system, sans-serif';
  ctx.fillText('Tarikh Akhir Tempahan Baju: 28/1/2027', width / 2, footerY + 18);
  ctx.textAlign = 'left';

  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const quality = format === 'jpeg' ? 0.94 : undefined;
  const dataUrl = canvas.toDataURL(mime, quality);
  const ext = format === 'jpeg' ? 'jpg' : 'png';
  const safeName = (order.noInvois || 'invois').replace(/[^a-zA-Z0-9_-]/g, '_');

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = `Invois_${safeName}.${ext}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(text: string, maxLen: number): string {
  const clean = (text || '').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

function wrapTextLines(text: string, _maxWidth: number, _fontSize: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length > 92) {
      lines.push(current.trim());
      current = w;
    } else {
      current = `${current} ${w}`.trim();
    }
  }
  if (current.trim()) lines.push(current.trim());
  return lines;
}
