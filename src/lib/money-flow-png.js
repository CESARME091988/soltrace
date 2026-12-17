// Export the money flow as a PNG that stands on its own: the map, the scope it
// was drawn for, its legend, the pricing attribution and the SOLTRACE mark, so
// the image cannot be read out of context once it leaves the app.
const FONT_UI = 'Inter, Arial, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';
const BG = '#080b14';
const RULE = '#1b2740';
const PAD = 20;
const HEADER = 62;

const wrap = (ctx, text, maxWidth) => {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
};

const rule = (ctx, x1, y1, x2, y2) => {
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x1, y1 + 0.5);
  ctx.lineTo(x2, y2 + 0.5);
  ctx.stroke();
};

export async function exportSvgPng(svg, filename = 'soltrace-money-flow.png', meta = {}) {
  if (!svg) return false;
  const clone = svg.cloneNode(true);
  const box = svg.viewBox?.baseVal;
  const width = Math.round(box?.width || svg.clientWidth || 1200);
  const height = Math.round(box?.height || svg.clientHeight || 800);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  const background = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  background.setAttribute('x', '0');
  background.setAttribute('y', '0');
  background.setAttribute('width', String(width));
  background.setAttribute('height', String(height));
  background.setAttribute('fill', BG);
  clone.insertBefore(background, clone.firstChild);

  const markup = new XMLSerializer().serializeToString(clone);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
  const image = new Image();
  const scale = 2;
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = reject;
    image.src = url;
  });

  // Everything below the map is measured first, so the canvas is sized to the
  // content and nothing is clipped.
  const measure = document.createElement('canvas').getContext('2d');
  const legend = Array.isArray(meta.legend) ? meta.legend : [];
  const legendRows = [];
  measure.font = `11px ${FONT_UI}`;
  let row = [];
  let rowWidth = 0;
  for (const item of legend) {
    const itemWidth = 9 + 5 + measure.measureText(item.label).width + 18;
    if (row.length && rowWidth + itemWidth > width - PAD * 2) {
      legendRows.push(row);
      row = [];
      rowWidth = 0;
    }
    row.push(item);
    rowWidth += itemWidth;
  }
  if (row.length) legendRows.push(row);

  measure.font = `10.5px ${FONT_UI}`;
  const noteLines = meta.note ? wrap(measure, meta.note, width - PAD * 2) : [];
  const footer = 30 + legendRows.length * 17 + (meta.population ? 17 : 0) + noteLines.length * 14 + 20;
  const totalHeight = HEADER + height + footer;

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(totalHeight * scale);
  const context = canvas.getContext('2d');
  context.scale(scale, scale);
  context.fillStyle = BG;
  context.fillRect(0, 0, width, totalHeight);
  context.drawImage(image, 0, HEADER, width, height);

  context.textAlign = 'left';
  context.fillStyle = '#f1f5f9';
  context.font = `600 15px ${FONT_UI}`;
  context.fillText(meta.title || 'Money flow', PAD, 26);
  context.fillStyle = '#94a3b8';
  context.font = `11px ${FONT_MONO}`;
  context.fillText(meta.subject || '', PAD, 46);
  context.textAlign = 'right';
  context.fillStyle = '#14e8b5';
  context.font = `700 11px ${FONT_UI}`;
  context.fillText('SOLTRACE', width - PAD, 26);
  if (meta.brandNote) {
    context.fillStyle = '#64748b';
    context.font = `10px ${FONT_UI}`;
    context.fillText(meta.brandNote, width - PAD, 44);
  }
  context.textAlign = 'left';
  rule(context, PAD, HEADER - 12, width - PAD, HEADER - 12);

  let y = HEADER + height + 24;
  for (const items of legendRows) {
    let x = PAD;
    for (const item of items) {
      context.fillStyle = item.color || '#64748b';
      if (item.kind === 'line') {
        context.fillRect(x, y - 5, 12, 2);
      } else {
        context.beginPath();
        context.arc(x + 4.5, y - 3.5, 4.5, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = '#cbd5e1';
      context.font = `11px ${FONT_UI}`;
      context.fillText(item.label, x + (item.kind === 'line' ? 16 : 13), y);
      x += 9 + 5 + context.measureText(item.label).width + 18;
    }
    y += 17;
  }
  if (meta.population) {
    context.fillStyle = '#94a3b8';
    context.font = `10.5px ${FONT_MONO}`;
    context.fillText(meta.population, PAD, y);
    y += 17;
  }
  if (noteLines.length) {
    context.fillStyle = '#64748b';
    context.font = `10.5px ${FONT_UI}`;
    for (const line of noteLines) {
      context.fillText(line, PAD, y);
      y += 14;
    }
  }

  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = filename;
  link.click();
  return true;
}