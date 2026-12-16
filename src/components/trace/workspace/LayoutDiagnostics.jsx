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
  return { w: round(rect.width), h: round(rect.height), top: round(rect.top), bottom: round(rect.bottom) };
}

const nameOf = element => `${element.tagName.toLowerCase()}.${String(element.className || '').split(' ').filter(Boolean).slice(0, 2).join('.')}`;

// The nearest ancestor that can clip the element, so a control cut off by its
// own panel is reported rather than blamed on the window.
function clipper(element) {
  let parent = element.parentElement;
  while (parent && parent !== document.body) {
    const style = window.getComputedStyle(parent);
    if (/(hidden|auto|scroll|clip)/.test(style.overflowY) || /(hidden|auto|scroll|clip)/.test(style.overflowX)) return parent;
    parent = parent.parentElement;
  }
  return null;
}

function clipping(selector, viewport) {
  return [...document.querySelectorAll(selector)]
    .map(element => {
      const rect = element.getBoundingClientRect();
      const label = (element.textContent || element.getAttribute('aria-label') || '').trim().slice(0, 28);
      const edges = [];
      if (rect.top < -1) edges.push('top');
      if (rect.left < -1) edges.push('left');
      if (rect.right > viewport.width + 1) edges.push('right');
      if (rect.bottom > viewport.height + 1) edges.push('bottom');
      const parent = clipper(element);
      if (parent) {
        const bounds = parent.getBoundingClientRect();
        if (rect.bottom > bounds.bottom + 1) edges.push(`parent:${nameOf(parent)}`);
        if (rect.right > bounds.right + 1) edges.push(`parent:${nameOf(parent)}:right`);
      }
      return edges.length ? { control: label, edges } : null;
    })
    .filter(Boolean);
}

function scrollers(root) {
  if (!root) return [];
  return [...root.querySelectorAll('*')]
    .filter(element => {
      const style = window.getComputedStyle(element);
      return /(auto|scroll)/.test(style.overflowY) && element.scrollHeight - element.clientHeight > 2;
    })
    .slice(0, 12)
    .map(element => ({ el: nameOf(element), overflow: element.scrollHeight - element.clientHeight }));
}

export function measureLayout() {
  const pick = selector => box(document.querySelector(selector));
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  // Both presentations stay mounted; only the active one is visible, so the
  // active layer is measured and the inactive one is reported, not compared.
  const layers = ['capture', 'workspace'].map(stage => {
    const element = document.querySelector(`.trace-stage-layer[data-stage="${stage}"]`);
    const active = element?.getAttribute('data-active') === 'true';
    return { stage, active, ...(box(element) ?? { w: null, h: null }) };
  });
  const activeLayer = document.querySelector('.trace-stage-layer[data-active="true"]');
  const frame = pick('.st-ws-route');
  const topbar = pick('.st-topbar');
  const centre = pick('.ws-center');
  const captureVisual = pick('.ai-visual');
  const capturePanel = pick('.ai-panel');
  const bodyHeight = centre?.h ?? captureVisual?.h ?? null;
  const stageHeight = activeLayer?.getBoundingClientRect().height ?? null;

  return {
    window: { innerWidth: viewport.width, innerHeight: viewport.height, dpr: window.devicePixelRatio },
    chrome: { topbar: topbar?.h ?? null, chromeVar: window.getComputedStyle(document.documentElement).getPropertyValue('--ws-chrome').trim() },
    layers,
    activeStage: activeLayer?.getAttribute('data-stage') ?? null,
    frame,
    stageHeight: stageHeight ? round(stageHeight) : null,
    commandBar: pick('.ws-bar')?.h ?? null,
    kpiStrip: pick('.ws-kpis-wrap')?.h ?? null,
    body: { rail: pick('.ws-rail')?.w ?? null, centre, panel: pick('.ws-panel'), graph: captureVisual ?? pick('.mf-graph') },
    capture: { top: pick('.ai-top')?.h ?? null, visual: captureVisual, panel: capturePanel, bottom: pick('.ai-bottom')?.h ?? null },
    bodyPercentOfViewport: bodyHeight ? Math.round((bodyHeight / viewport.height) * 100) : null,
    bodyPercentOfFrame: bodyHeight && frame?.h ? Math.round((bodyHeight / frame.h) * 100) : null,
    document: {
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight,
      horizontalOverflow: document.documentElement.scrollWidth - viewport.width,
    },
    scrollContainers: scrollers(document.querySelector('.st-ws-route')),
    clipped: [
      ...clipping('.ws-bar-actions button, .ws-bar-actions summary, .ws-bar-actions a', viewport),
      ...clipping('.ai-controls button', viewport),
      ...clipping('.ws-panel-actions button', viewport),
      ...clipping('.ov-evidence button, .ov-panel header button', viewport),
    ],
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