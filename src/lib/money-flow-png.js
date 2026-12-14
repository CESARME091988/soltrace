// Export the money flow canvas as a PNG. The SVG carries its own fills, so the
// serialized copy needs no stylesheet; the attribution line is inside the SVG
// and therefore travels with the image.
export async function exportSvgPng(svg, filename = 'soltrace-money-flow.png') {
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
  background.setAttribute('fill', '#080b14');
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
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext('2d');
  context.scale(scale, scale);
  context.drawImage(image, 0, 0, width, height);
  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = filename;
  link.click();
  return true;
}