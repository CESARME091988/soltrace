import { useMemo } from 'react';
import { solanaPayQr } from '@/lib/solana-pay-qr';

export default function PaymentQr({ request, amount }) {
  const grid = useMemo(() => solanaPayQr(request), [request]);
  if (!grid) return null; // The wallet link and copy button remain available.
  const path = grid.map((row, y) => row.map((dark, x) => dark ? `M${x+4} ${y+4}h1v1h-1z` : '').join('')).join('');
  const size = grid.length + 8;
  return <figure className="my-4 w-fit max-w-full">
    <svg role="img" aria-label={`Solana Pay QR code for ${amount} SOL`} viewBox={`0 0 ${size} ${size}`} width="305" height="305" className="block h-auto max-w-full rounded-md" shapeRendering="crispEdges">
      <rect width={size} height={size} fill="white"/><path d={path} fill="black"/>
    </svg>
    <figcaption className="mt-2 text-sm text-muted-foreground">Scan with a wallet that supports Solana Pay.</figcaption>
  </figure>;
}