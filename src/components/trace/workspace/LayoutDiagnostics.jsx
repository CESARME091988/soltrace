import { useCallback, useEffect, useState } from 'react';
import { Copy, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import '@/components/trace/workspace/diagnostics.css';

// Development-only layout diagnostics. It measures the rendered DOM in the
// preview, so a layout claim can be checked instead of asserted. It reads
// geometry and element names only: no wallet, amount or transaction text.
const round = value => Math.round(value * 10) / 10;

function box(element) {
  if (!element) return null;
  const rect = element.getBoundingClientRect();
  return { w: round(rect.width), h: round(rect.height), top: round(rect.top) };
}

export function measureLayout() {
  const pick = selector => box(document.querySelector(selector));
  const topbar = pick('.st-topbar');
  const frame = pick('.st-ws-route');
  const bar = pick('.ws-bar');
  const kpis = pick('.ws-kpis-wrap');
  const main = pick('.ws-main');
  const rail = pick('.ws-rail');
  const centre = pick('.ws-center');
  const panel = pick('.ws-panel');
  const graph = pick('.mf-graph') ?? pick('.doc-graph') ?? pick('.neuron-view');

  // Every element that is actually scrolling, so a competing scrollbar is named
  // rather than guessed at.
  const scrollers = [...document.querySelectorAll('.st-ws-route *')]
    .filter(element => {
      const overflow = getComputedStyle(element).overflowY;
      return (overflow === 'auto' || overflow === 'scroll') && element.scrollHeight - element.clientHeight > 2;
    })
    .slice(0, 14)
    .map(element => ({
      el: `${element.tagName.toLowerCase()}.${String(element.className || '').split(' ').filter(Boolean).slice(0, 2).join('.')}`,
      overflow: element.scrollHeight - element.clientHeight,
    }));

  const clipped = [...document.querySelectorAll('.ws-bar-actions button, .ws-bar-actions summary, .ws-bar-actions a')]
    .filter(element => {
      const rect = element.getBoundingClientRect();
      return rect.right > window.innerWidth + 1 || rect.bottom > window.innerHeight + 1;
    })
    .map(element => (element.textContent || element.getAttribute('aria-label') || '').trim().slice(0, 28));

  const available = frame?.h ?? Math.round(window.innerHeight - (topbar?.h ?? 0));
  const root = document.documentElement;

  return {
    window: { innerWidth: window.innerWidth, innerHeight: window.innerHeight, dpr: window.devicePixelRatio },
    appViewport: available,
    chrome: { topbar: topbar?.h ?? null },
    commandBar: bar?.h ?? null,
    kpiStrip: kpis?.h ?? null,
    body: { rail: rail?.w ?? null, centre, panel, graph },
    bodyHeight: main?.h ?? null,
    bodyPercentOfViewport: available && main ? Math.round((main.h / available) * 100) : null,
    document: {
      scrollHeight: root.scrollHeight,
      clientHeight: root.clientHeight,
      horizontalOverflow: root.scrollWidth - window.innerWidth,
    },
    scrollContainers: scrollers,
    clippedActions: clipped,
    panelExpanded: !!document.querySelector('.ws-inv[data-panel]'),
    module: document.querySelector('.ws-center')?.getAttribute('data-module') ?? null,
  };
}

export default function LayoutDiagnostics({ onClose }) {
  const [report, setReport] = useState(null);
  const read = useCallback(() => setReport(measureLayout()), []);

  useEffect(() => { read(); }, [read]);

  const text = report ? JSON.stringify(report, null, 2) : '';

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Layout measurements copied.');
    } catch {
      toast.error('Clipboard unavailable. Select the text to copy it.');
    }
  }

  return <aside className="ws-diag" aria-label="Layout diagnostics">
    <header>
      <h3>Layout diagnostics</h3>
      <div>
        <button type="button" onClick={read} title="Measure again" aria-label="Measure again"><RefreshCw size={13} aria-hidden="true"/></button>
        <button type="button" onClick={copy} title="Copy measurements" aria-label="Copy measurements"><Copy size={13} aria-hidden="true"/></button>
        <button type="button" onClick={onClose} title="Close" aria-label="Close diagnostics"><X size={13} aria-hidden="true"/></button>
      </div>
    </header>
    <pre className="mono">{text}</pre>
  </aside>;
}