import { walletBalanceAmounts, walletBalanceTime } from '@/lib/wallet-balance-format';

export function downloadSharePng(report, id, balances) {
  const { nodes, edges } = report.graph;
  const canvas = document.createElement('canvas');
  canvas.width = 1800; canvas.height = 1360;
  const c = canvas.getContext('2d');
  const minX = Math.min(...nodes.map(n => n.x)), minY = Math.min(...nodes.map(n => n.y));
  const scale = Math.min(1.8, 1480 / (1 + Math.max(...nodes.map(n => n.x)) - minX), 930 / (1 + Math.max(...nodes.map(n => n.y)) - minY));
  const points = new Map(nodes.map(n => [n.id, [140+(n.x-minX)*scale, 205+(n.y-minY)*scale]]));
  c.fillStyle = '#0b0b0f'; c.fillRect(0, 0, canvas.width, canvas.height);
  c.strokeStyle = '#1b1d23'; c.beginPath();
  for (let x = 0; x < canvas.width; x += 40) { c.moveTo(x, 130); c.lineTo(x, 1230); }
  for (let y = 130; y < 1230; y += 40) { c.moveTo(0, y); c.lineTo(canvas.width, y); }
  c.stroke();
  c.fillStyle = '#a3efa8'; c.font = 'bold 36px sans-serif'; c.fillText('SolTrace', 70, 65);
  c.fillStyle = '#fff'; c.font = '22px sans-serif'; c.fillText(report.title, 70, 105);
  c.font = '18px monospace';
  c.fillText(balances ? `Current wallet balances: ${walletBalanceAmounts(balances).join(' | ')}` : 'Current wallet balances unavailable at export.', 70, 145);
  if (balances) c.fillText(`Solana mainnet | Checked ${walletBalanceTime(balances)}`, 70, 170);
  for (const edge of edges) {
    const a = points.get(edge.source), b = points.get(edge.target);
    if (!a || !b) continue;
    const angle = Math.atan2(b[1]-a[1], b[0]-a[0]);
    const distance = Math.min(22 / Math.max(.25, Math.abs(Math.sin(angle))), 118 / Math.max(.25, Math.abs(Math.cos(angle))));
    const x = b[0]-Math.cos(angle)*distance, y = b[1]-Math.sin(angle)*distance;
    c.strokeStyle = '#548168'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(...a); c.lineTo(x, y);
    c.lineTo(x-10*Math.cos(angle-.55), y-10*Math.sin(angle-.55)); c.moveTo(x,y); c.lineTo(x-10*Math.cos(angle+.55), y-10*Math.sin(angle+.55)); c.stroke();
  }
  for (const n of nodes) {
    const [x, y] = points.get(n.id);
    c.fillStyle = '#141c1d'; c.fillRect(x-118, y-22, 236, 44);
    c.strokeStyle = '#79b68a'; c.strokeRect(x-118, y-22, 236, 44);
    c.fillStyle = '#f0fff6'; c.font = '16px monospace'; c.textAlign = 'center';
    const label = n.label.replace(/[1-9A-HJ-NP-Za-km-z]{32,44}/g, s => `${s.slice(0,5)}…${s.slice(-5)}`);
    c.fillText(label.length > 26 ? label.slice(0,25) + '…' : label, x, y+5);
  }
  c.textAlign = 'start'; c.fillStyle = '#a3efa8'; c.font = '20px monospace';
  c.fillText(`${nodes.length} nodes · ${edges.length} routes · See caption for wallet addresses`, 70, 1290);
  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png'); link.download = `soltrace-${id}.png`; link.click();
}