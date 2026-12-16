import { useCallback, useEffect, useState } from 'react';
import { Copy, RefreshCw, X } from 'lucide-react';
import { toast } from 'sonner';
import '@/components/trace/workspace/diagnostics.css';

// Development-only layout diagnostics. It measures the rendered DOM in the
// preview, so a layout claim can be checked instead of asserted. It reads
// geometry and element names only: no wallet, amount or transaction text.
const round = value => Math.round(value * 10) / 10;
const CLIPS = /(hidden|auto|scroll|clip)/;
// Every edge is checked, in one order, against the window and every clipper.
const EDGES = ['top', 'left', 'right', 'bottom'];

function boxOf(rect) {
  return { w: round(rect.width), h: round(rect.height), top: round(rect.top), bottom: round(rect.bottom), left: round(rect.left), right: round(rect.right) };
}

function box(element) {
  return element ? boxOf(element.getBoundingClientRect()) : null;
}

const nameOf = element => `${element.tagName.toLowerCase()}.${String(element.className || '').split(' ').filter(Boolean).slice(0, 2).join('.')}`;

// Every ancestor that can clip, nearest first, so a control cut off by its own
// panel is never blamed on the window.
function clippers(element) {
  const found = [];
  let parent = element.parentElement;
  while (parent && parent !== document.body) {
    const style = window.getComputedStyle(parent);
    if (CLIPS.test(style.overflowX) || CLIPS.test(style.overflowY)) found.push(parent);
    parent = parent.parentElement;
  }
  return found;
}

// A scroll container's visible box: its border box inset by the border and
// clipped to its client area.
function innerBounds(element) {
  const rect = element.getBoundingClientRect();
  return {
    top: rect.top + element.clientTop,
    left: rect.left + element.clientLeft,
    right: rect.left + element.clientLeft + element.clientWidth,
    bottom: rect.top + element.clientTop + element.clientHeight,
  };
}

// All four edges, against the viewport and against every clipping ancestor.
function clipping(root, selector, viewport) {
  return [...(root ?? document).querySelectorAll(selector)]
    .map(element => {
      const rect = element.getBoundingClientRect();
      const edges = [];
      const past = {
        top: rect.top < -1,
        left: rect.left < -1,
        right: rect.right > viewport.width + 1,
        bottom: rect.bottom > viewport.height + 1,
      };
      for (const edge of EDGES) if (past[edge]) edges.push(`viewport:${edge}`);
      for (const parent of clippers(element)) {
        const bounds = innerBounds(parent);
        const inside = {
          top: rect.top < bounds.top - 1,
          left: rect.left < bounds.left - 1,
          right: rect.right > bounds.right + 1,
          bottom: rect.bottom > bounds.bottom + 1,
        };
        for (const edge of EDGES) if (inside[edge]) edges.push(`parent:${nameOf(parent)}:${edge}`);
      }
      if (!edges.length) return null;
      return {
        control: (element.textContent || element.getAttribute('aria-label') || '').trim().slice(0, 28),
        edges: [...new Set(edges)],
      };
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
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  // Both presentations stay mounted; only the active one is visible. Hidden
  // layers are named and left out of every measurement, so a zero-size box from
  // an inactive layer can never be reported as a layout fault.
  const layers = ['capture', 'workspace'].map(stage => {
    const element = document.querySelector(`.trace-stage-layer[data-stage="${stage}"]`);
    const active = element?.getAttribute('data-active') === 'true';
    const rect = active && element ? element.getBoundingClientRect() : null;
    return { stage, active, excluded: !active, ...(rect ? boxOf(rect) : { w: null, h: null }) };
  });
  const activeLayer = document.querySelector('.trace-stage-layer[data-active="true"]');
  const scope = activeLayer ?? document.body;
  const pick = selector => box(scope.querySelector(selector));
  const centre = pick('.ws-center');
  const captureVisual = pick('.ai-visual');
  const bodyHeight = centre?.h ?? captureVisual?.h ?? null;
  const stageHeight = activeLayer?.getBoundingClientRect().height ?? null;

  return {
    window: { innerWidth: viewport.width, innerHeight: viewport.height, dpr: window.devicePixelRatio },
    measuredScope: activeLayer?.getAttribute('data-stage') ?? 'document',
    chrome: { topbar: pick('.st-topbar')?.h ?? null, chromeVar: window.getComputedStyle(document.documentElement).getPropertyValue('--ws-chrome').trim() },
    layers,
    activeStage: activeLayer?.getAttribute('data-stage') ?? null,
    frame: pick('.st-ws-route'),
    stageHeight: stageHeight ? round(stageHeight) : null,
    commandBar: pick('.ws-bar')?.h ?? null,
    kpiStrip: pick('.ws-kpis-wrap')?.h ?? null,
    body: { rail: pick('.ws-rail')?.w ?? null, centre, panel: pick('.ws-panel'), graph: captureVisual ?? pick('.mf-graph') },
    capture: { top: pick('.ai-top')?.h ?? null, visual: captureVisual, panel: pick('.ai-panel'), bottom: pick('.ai-bottom')?.h ?? null },
    bodyPercentOfViewport: bodyHeight ? Math.round((bodyHeight / viewport.height) * 100) : null,
    bodyPercentOfFrame: bodyHeight && pick('.st-ws-route')?.h ? Math.round((bodyHeight / pick('.st-ws-route').h) * 100) : null,
    document: {
      scrollHeight: document.documentElement.scrollHeight,
      clientHeight: document.documentElement.clientHeight,
      horizontalOverflow: document.documentElement.scrollWidth - viewport.width,
    },
    scrollContainers: scrollers(scope),
    clipped: [
      ...clipping(scope, '.ws-bar-actions button, .ws-bar-actions summary, .ws-bar-actions a', viewport),
      ...clipping(scope, '.ai-controls button', viewport),
      ...clipping(scope, '.ws-panel-actions button', viewport),
      ...clipping(scope, '.ov-evidence button, .ov-panel header button, .ov-peer-foot button', viewport),
    ],
    panelExpanded: !!scope.querySelector('.ws-inv[data-panel]'),
    module: scope.querySelector('.ws-center')?.getAttribute('data-module') ?? null,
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