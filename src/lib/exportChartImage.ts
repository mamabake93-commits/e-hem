import { SCHOOL_INFO } from '../types';

export interface ChartImageSeries {
  label: string;
  shortLabel: string;
  color: string;
  values: number[]; // ordered chronologically matching chartYears (2023 -> 2027)
  tableValues: number[]; // ordered matching tableYears (2027 -> 2023)
}

export interface ExportChartImageOptions {
  num: string;
  title: string;
  chartYears: number[]; // 2023 -> 2027
  tableYears: number[]; // 2027 -> 2023
  series: ChartImageSeries[];
  format: 'png' | 'jpg';
  lang?: 'bm' | 'en';
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

function drawGlassBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
) {
  if (h <= 0 || w <= 0) return;
  const r = Math.min(9, w / 2, h / 2);

  // Path: rounded top, square bottom
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();

  // Translucent glass gradient fill
  const grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, hexToRgba(color, 0.86));
  grad.addColorStop(0.45, hexToRgba(color, 0.56));
  grad.addColorStop(1, hexToRgba(color, 0.22));
  ctx.fillStyle = grad;
  ctx.fill();

  // Inner bright white glass stroke
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Outer hairline tinted rim
  ctx.strokeStyle = hexToRgba(color, 0.45);
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Vertical left-side glossy specular sheen
  const sheenW = Math.max(2.5, w * 0.26);
  const sheenH = h - r - 4;
  if (sheenH > 6) {
    const sheenX = x + 3;
    const sheenY = y + Math.max(4, r * 0.65);
    const sGrad = ctx.createLinearGradient(sheenX, 0, sheenX + sheenW, 0);
    sGrad.addColorStop(0, 'rgba(255,255,255,0.72)');
    sGrad.addColorStop(1, 'rgba(255,255,255,0.04)');
    drawRoundedRect(ctx, sheenX, sheenY, sheenW, sheenH, sheenW / 2);
    ctx.fillStyle = sGrad;
    ctx.fill();
  }

  // Top bevel specular highlight line
  ctx.beginPath();
  ctx.moveTo(x + r * 0.75, y + 1.6);
  ctx.lineTo(x + w - r * 0.75, y + 1.6);
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.stroke();
}

export function exportAnnualStatChartImage(opts: ExportChartImageOptions): void {
  const { num, title, chartYears, tableYears, series, format, lang = 'bm' } = opts;
  const isEn = lang === 'en';
  const W = 1280;
  const H = 640;
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = W * scale;
  canvas.height = H * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kanvas grafik tidak tersedia pada pelayar ini.');
  ctx.scale(scale, scale);

  const primary = series[0]?.color || '#0E5A36';
  const secondary = series[1]?.color || primary;

  // Background gradient canvas
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#f8fafc');
  bg.addColorStop(0.5, '#f1f5f9');
  bg.addColorStop(1, '#eef2f6');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Soft ambient glowing orbs behind glass card
  const orb1 = ctx.createRadialGradient(180, 120, 10, 180, 120, 340);
  orb1.addColorStop(0, hexToRgba(primary, 0.22));
  orb1.addColorStop(1, hexToRgba(primary, 0));
  ctx.fillStyle = orb1;
  ctx.fillRect(0, 0, W, H);

  const orb2 = ctx.createRadialGradient(W - 180, H - 90, 10, W - 180, H - 90, 360);
  orb2.addColorStop(0, hexToRgba(secondary, 0.18));
  orb2.addColorStop(1, hexToRgba(secondary, 0));
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, W, H);

  // Main outer glass card
  const cardX = 36;
  const cardY = 30;
  const cardW = W - 72;
  const cardH = H - 60;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top color accent strip clipped to rounded card
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.clip();
  ctx.fillStyle = primary;
  ctx.fillRect(cardX, cardY, cardW, 7);
  ctx.restore();

  // Header metadata
  ctx.fillStyle = '#0E5A36';
  ctx.font = '700 13px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${SCHOOL_INFO.program} · ${SCHOOL_INFO.namaRingkas.toUpperCase()}`, cardX + 34, cardY + 42);

  // Number badge + Title
  drawRoundedRect(ctx, cardX + 34, cardY + 56, 36, 36, 10);
  ctx.fillStyle = primary;
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(num, cardX + 52, cardY + 75);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(title, cardX + 82, cardY + 83);

  // Subtitle
  ctx.fillStyle = '#64748b';
  ctx.font = '500 13px system-ui, -apple-system, sans-serif';
  ctx.fillText(isEn ? 'Annual Statistics (2027 – 2023)' : 'Statistik Tahunan (2027 – 2023)', cardX + 82, cardY + 104);

  // Legend (right side of header)
  let lx = cardX + cardW - 34;
  ctx.textBaseline = 'middle';
  ctx.font = '600 13px system-ui, -apple-system, sans-serif';
  for (let i = series.length - 1; i >= 0; i--) {
    const s = series[i];
    const tw = ctx.measureText(s.label).width;
    lx -= tw;
    ctx.fillStyle = '#334155';
    ctx.textAlign = 'left';
    ctx.fillText(s.label, lx, cardY + 76);
    lx -= 20;
    const lg = ctx.createLinearGradient(lx, cardY + 69, lx + 13, cardY + 82);
    lg.addColorStop(0, hexToRgba(s.color, 0.9));
    lg.addColorStop(1, hexToRgba(s.color, 0.45));
    drawRoundedRect(ctx, lx, cardY + 69, 13, 13, 3);
    ctx.fillStyle = lg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1;
    ctx.stroke();
    lx -= 22;
  }

  // Divider line
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.65)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cardX + 34, cardY + 122);
  ctx.lineTo(cardX + cardW - 34, cardY + 122);
  ctx.stroke();

  // ---- Frosted Glass Chart Panel ----
  const chartBoxX = cardX + 34;
  const chartBoxY = cardY + 142;
  const chartBoxW = cardW - 68;
  const chartBoxH = 290;

  drawRoundedRect(ctx, chartBoxX, chartBoxY, chartBoxW, chartBoxH, 16);
  const cpGrad = ctx.createLinearGradient(chartBoxX, chartBoxY, chartBoxX + chartBoxW, chartBoxY + chartBoxH);
  cpGrad.addColorStop(0, 'rgba(255,255,255,0.82)');
  cpGrad.addColorStop(1, 'rgba(241,245,249,0.58)');
  ctx.fillStyle = cpGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Plot area
  const padL = 62;
  const padR = 32;
  const padT = 36;
  const padB = 42;
  const plotX = chartBoxX + padL;
  const plotY = chartBoxY + padT;
  const plotW = chartBoxW - padL - padR;
  const plotH = chartBoxH - padT - padB;

  const allVals = series.flatMap((s) => s.values);
  const rawMax = Math.max(4, ...allVals);
  const yTicks = 4;
  const step = Math.ceil(rawMax / yTicks);
  const maxY = step * yTicks;

  // Gridlines & Y labels
  ctx.font = '600 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let t = 0; t <= yTicks; t++) {
    const val = t * step;
    const yy = plotY + plotH - (val / maxY) * plotH;
    ctx.strokeStyle = t === 0 ? 'rgba(148,163,184,0.65)' : 'rgba(148,163,184,0.32)';
    ctx.lineWidth = 1;
    ctx.setLineDash(t === 0 ? [] : [4, 5]);
    ctx.beginPath();
    ctx.moveTo(plotX, yy);
    ctx.lineTo(plotX + plotW, yy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#64748b';
    ctx.fillText(String(val), plotX - 12, yy);
  }

  // Bars & X labels
  const groupCount = chartYears.length;
  const groupW = plotW / groupCount;
  const seriesCount = series.length;
  const gapBetweenBars = 8;
  const maxSingleBarW = seriesCount === 1 ? 74 : seriesCount === 2 ? 52 : 40;
  const availableGroupW = groupW * 0.68;
  const barW = Math.min(
    maxSingleBarW,
    (availableGroupW - gapBetweenBars * (seriesCount - 1)) / seriesCount
  );
  const totalClusterW = barW * seriesCount + gapBetweenBars * (seriesCount - 1);

  for (let gi = 0; gi < groupCount; gi++) {
    const gxCenter = plotX + groupW * gi + groupW / 2;
    const clusterStart = gxCenter - totalClusterW / 2;

    for (let si = 0; si < seriesCount; si++) {
      const s = series[si];
      const v = s.values[gi] || 0;
      const bh = maxY > 0 ? (v / maxY) * plotH : 0;
      const bx = clusterStart + si * (barW + gapBetweenBars);
      const by = plotY + plotH - bh;
      if (bh > 0) {
        drawGlassBar(ctx, bx, by, barW, bh, s.color);
      }

      // Value label right above each bar
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 12px ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(String(v), bx + barW / 2, by - 5);
    }

    // X year label
    ctx.fillStyle = '#334155';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(String(chartYears[gi]), gxCenter, plotY + plotH + 12);
  }

  // ---- Compact Data Table (2027 – 2023) ----
  const tblX = cardX + 34;
  const tblY = chartBoxY + chartBoxH + 18;
  const tblW = cardW - 68;
  const rowH = Math.min(34, Math.floor((cardY + cardH - 42 - tblY) / (series.length + 1)));
  const labelColW = 240;
  const yearColW = (tblW - labelColW) / tableYears.length;

  // Table header background
  ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.fillRect(tblX, tblY, tblW, rowH);
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.85)';
  ctx.lineWidth = 1;
  ctx.strokeRect(tblX, tblY, tblW, rowH * (series.length + 1));

  ctx.font = '700 13px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(isEn ? 'Item' : 'Perkara', tblX + 14, tblY + rowH / 2);

  tableYears.forEach((yr, idx) => {
    const cx = tblX + labelColW + yearColW * idx;
    ctx.beginPath();
    ctx.moveTo(cx, tblY);
    ctx.lineTo(cx, tblY + rowH * (series.length + 1));
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '700 13px ui-monospace, SFMono-Regular, monospace';
    ctx.fillStyle = '#334155';
    ctx.fillText(String(yr), cx + yearColW / 2, tblY + rowH / 2);
  });

  series.forEach((s, rIdx) => {
    const ry = tblY + rowH * (rIdx + 1);
    ctx.beginPath();
    ctx.moveTo(tblX, ry);
    ctx.lineTo(tblX + tblW, ry);
    ctx.stroke();

    // Swatch + label
    drawRoundedRect(ctx, tblX + 14, ry + rowH / 2 - 5, 11, 11, 3);
    ctx.fillStyle = s.color;
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = '600 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(s.label, tblX + 32, ry + rowH / 2);

    tableYears.forEach((_, idx) => {
      const cx = tblX + labelColW + yearColW * idx;
      ctx.textAlign = 'center';
      ctx.font = '700 13px ui-monospace, SFMono-Regular, monospace';
      ctx.fillStyle = '#0f172a';
      ctx.fillText(String(s.tableValues[idx] ?? 0), cx + yearColW / 2, ry + rowH / 2);
    });
  });

  // Footer note
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '500 11px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#94a3b8';
  const nowStr = new Date().toLocaleDateString('ms-MY', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  ctx.fillText(
    isEn ? `Generated by e-HEM PPKI · ${nowStr}` : `Dijana daripada e-HEM PPKI · ${nowStr}`,
    cardX + cardW - 34,
    cardY + cardH - 14
  );

  // Trigger download
  const mime = format === 'png' ? 'image/png' : 'image/jpeg';
  const dataUrl = canvas.toDataURL(mime, format === 'jpg' ? 0.94 : undefined);
  const safeSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `graf_${num}_${safeSlug}_2023_2027.${format}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
