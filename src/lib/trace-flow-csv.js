import { formatUnits } from '@/components/Amount';
import { exchangeWallet } from '@/lib/exchange-wallets';

export function walletFlowScope(view, wallet, peers) {
  const loadedPeers = peers ?? new Map();
  const transfers = peers ? [...peers.values()].flatMap(p => [...p.in, ...p.out]) : [];
  if (!peers) {
    for (const t of view.rows) for (const f of t.transfers) {
      if (f.a === f.b || (f.a !== wallet && f.b !== wallet) || BigInt(f.units) <= 0n) continue;
      const incoming = f.b === wallet;
      const other = incoming ? f.a : f.b;
      if (!loadedPeers.has(other)) loadedPeers.set(other, { in: [], out: [] });
      const transfer = { ...f, t };
      loadedPeers.get(other)[incoming ? 'in' : 'out'].push(transfer);
      transfers.push(transfer);
    }
  }
  const signatures = new Set(transfers.map(f => f.t.sig));
  const related = view.accounts.get(wallet);
  const otherTransactions = view.rows.filter(t => !signatures.has(t.sig) && (related?.has(t.sig) || t.transfers.some(f => f.a === wallet || f.b === wallet)));
  return { peers: loadedPeers, transfers, otherTransactions };
}

const columns = ['record_type', 'main_wallet', 'map_wallet', 'route_from', 'route_to', 'coverage', 'signature', 'timestamp_utc', 'status', 'type', 'source', 'programs', 'from_wallet', 'to_wallet', 'asset', 'amount', 'raw_units', 'decimals', 'solscan_url', 'from_exchange', 'from_exchange_source', 'to_exchange', 'to_exchange_source'];

function cell(value) {
  const text = String(value ?? '');
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function downloadTraceFlowCsv({ root, wallet, from, to, partial, transfers, otherTransactions = [] }) {
  const scope = [root, wallet, from, to, partial ? 'partial' : 'retrieved_trace'];
  function row(t, f) {
    const sender = exchangeWallet(f?.a), receiver = exchangeWallet(f?.b);
    return [f ? 'transfer' : 'transaction', ...scope, t.sig, t.time ? new Date(t.time * 1000).toISOString() : '', t.failed ? 'failed' : 'successful', t.type, t.source, t.programs?.join(' '), f?.a, f?.b, f?.token, f ? formatUnits(f.units, f.decimals).replaceAll(',', '') : '', f?.units, f?.decimals, `https://solscan.io/tx/${t.sig}`, sender?.name, sender?.source, receiver?.name, receiver?.source];
  }
  downloadFlowCsv(`soltrace-${wallet ? wallet.slice(0, 10) : `${from.slice(0, 8)}-to-${to.slice(0, 8)}`}.csv`, columns, [...transfers.map(f => row(f.t, f)), ...otherTransactions.map(t => row(t))]);
}

export function downloadFlowCsv(filename, headers, rows) {
  const lines = [headers.join(','), ...rows.map(values => values.map(cell).join(','))];
  const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}