import { useState } from 'react';
import {
  Download, Filter, Maximize2, Minus, Move3d, Plus, RotateCcw, Settings2, X,
} from 'lucide-react';
import { countText } from '@/lib/money-figure';

const DENSITY_OPTIONS = [['smart', 'Smart'], [10, 'Top 10'], [25, 'Top 25'], [50, 'Top 50'], ['all', 'All']];
const SIZE_OPTIONS = [['usd', 'Historical USD value'], ['transfers', 'Transfer count'], ['transactions', 'Unique transactions'], ['asset', 'Token quantity']];
const PRICE_OPTIONS = [['exact', 'Exact historical price'], ['nearest', 'Nearest historical price'], ['unpriced', 'Unpriced activity']];

const DAY = 86400;
const toDateInput = seconds => (seconds ? new Date(seconds * 1000).toISOString().slice(0, 10) : '');
const fromDateInput = value => (value ? Math.floor(new Date(`${value}T00:00:00Z`).getTime() / 1000) : null);

// The active filters as removable chips. Exported so the exported image can
// state the same scope the map was drawn for.
export const filterChips = (filters, showPrograms) => {
  const chips = [];
  if (filters.mode === 'relationship') chips.push(['Relationship minimum', 'mode', { mode: 'individual', minRelationship: 0 }]);
  if (filters.minIndividual > 0) chips.push([`Individual ≥ $${countText(filters.minIndividual)}`, 'min', { minIndividual: 0 }]);
  if (filters.minRelationship > 0 && filters.mode === 'relationship') chips.push([`Relationship ≥ $${countText(filters.minRelationship)}`, 'minr', { minRelationship: 0 }]);
  if (filters.asset) chips.push([`Asset ${filters.asset.slice(0, 6)}…`, 'asset', { asset: '' }]);
  if (filters.search) chips.push([`“${filters.search}”`, 'search', { search: '' }]);
  if ((filters.directions ?? []).length === 1) chips.push([filters.directions[0] === 'in' ? 'Incoming only' : 'Outgoing only', 'dir', { directions: ['in', 'out'] }]);
  if (filters.from || filters.to) chips.push([`${toDateInput(filters.from) || 'start'} → ${toDateInput(filters.to) || 'now'}`, 'range', { from: null, to: null }]);
  if ((filters.price ?? []).length < 3) chips.push([`${(filters.price ?? []).join(', ')}`, 'price', { price: ['exact', 'nearest', 'unpriced'] }]);
  if (filters.entities) chips.push(['Recognized entities', 'entities', { entities: false }]);
  if (filters.bridge) chips.push(['Bridge activity', 'bridge', { bridge: false }]);
  if (filters.churn) chips.push(['Suspected round trips', 'churn', { churn: false }]);
  if (filters.flash) chips.push(['Verified flash loans', 'flash', { flash: false }]);
  if (showPrograms) chips.push(['Programs and token accounts', 'programs', { __programs: false }]);
  return chips;
};

export default function FlowToolbar({
  view, onView, networkAvailable, density, onDensity, metric, onMetric,
  filters, onFilters, onReset, showPrograms, onPrograms, particles, onParticles,
  labels, onLabels, onFit, onZoomIn, onZoomOut, onResetView, onFullscreen, fullscreen,
  onPng, onPngFrame, canExport, assets, disabled, analysis,
}) {
  const [panel, setPanel] = useState(false);
  const [menu, setMenu] = useState(false);
  const set = patch => onFilters({ ...filters, ...patch });

  const chips = filterChips(filters, showPrograms);

  return <div className="mfx-toolbar">
    <div className="mfx-toolbar-main">
      {networkAvailable && <div className="mfx-seg" role="group" aria-label="View">
        <button type="button" data-active={view === 'flow'} onClick={() => onView('flow')}>Flow</button>
        <button type="button" data-active={view === 'network'} onClick={() => onView('network')}>Network</button>
      </div>}

      <label className="mfx-field" title="How many wallets the map draws. Smart adapts to the space available; the rest are grouped and stay in the evidence list.">
        <span>Density</span>
        <select value={String(density)} onChange={event => onDensity(event.target.value === 'smart' || event.target.value === 'all' ? event.target.value : Number(event.target.value))}>
          {DENSITY_OPTIONS.map(([value, label]) => <option key={value} value={String(value)}>{label}</option>)}
        </select>
      </label>

      <label className="mfx-field" title="What node size represents. Token quantity is only used when one asset is selected.">
        <span>Size</span>
        <select value={metric} onChange={event => onMetric(event.target.value)}>
          {SIZE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>

      <button type="button" className="mfx-tbtn mfx-tbtn-wide" aria-expanded={panel} onClick={() => setPanel(value => !value)}>
        <Filter size={13} aria-hidden="true" /> Filters{chips.length ? ` (${chips.length})` : ''}
      </button>

      <button type="button" className="mfx-tbtn mfx-tbtn-wide" aria-pressed={filters.churn} onClick={() => set({ churn: !filters.churn })}>
        {filters.churn ? 'Showing' : 'Hide'} suspected round trips
      </button>

      <div className="mfx-spacer" />

      <button type="button" className="mfx-tbtn" onClick={onFit} title="Fit the whole visible flow" aria-label="Fit visible flow">
        <Maximize2 size={13} aria-hidden="true" />
      </button>
      <button type="button" className="mfx-tbtn" onClick={onFullscreen} aria-pressed={fullscreen} title="Fullscreen" aria-label="Fullscreen">
        <Move3d size={13} aria-hidden="true" />
      </button>
      <div className="mfx-menu-wrap">
        <button type="button" className="mfx-tbtn" aria-expanded={menu} onClick={() => setMenu(value => !value)} title="More controls" aria-label="More controls">
          <Settings2 size={13} aria-hidden="true" />
        </button>
        {menu && <div className="mfx-menu" role="menu">
          <button type="button" role="menuitem" aria-pressed={showPrograms} onClick={() => onPrograms(!showPrograms)}>
            {showPrograms ? 'Hide' : 'Show'} programs and token accounts
          </button>
          <button type="button" role="menuitem" aria-pressed={labels} onClick={() => onLabels(!labels)}>
            {labels ? 'Hide' : 'Show'} labels
          </button>
          <button type="button" role="menuitem" aria-pressed={particles} onClick={() => onParticles(!particles)}>
            {particles ? 'Stop' : 'Start'} particles
          </button>
          <button type="button" role="menuitem" onClick={onZoomIn}><Plus size={12} aria-hidden="true" /> Zoom in</button>
          <button type="button" role="menuitem" onClick={onZoomOut}><Minus size={12} aria-hidden="true" /> Zoom out</button>
          <button type="button" role="menuitem" onClick={onResetView}><RotateCcw size={12} aria-hidden="true" /> Reset view</button>
          <button type="button" role="menuitem" disabled={!canExport} onClick={onPng}><Download size={12} aria-hidden="true" /> Export complete flow</button>
          <button type="button" role="menuitem" disabled={!canExport} onClick={onPngFrame}><Download size={12} aria-hidden="true" /> Export current frame</button>
        </div>}
      </div>
    </div>

    {panel && <div className="mfx-filters" role="group" aria-label="Financial filters">
      <fieldset className="mfx-mode">
        <legend>Minimum value applies to</legend>
        <label>
          <input type="radio" name="mfx-mode" checked={filters.mode !== 'relationship'} onChange={() => set({ mode: 'individual' })} />
          Individual transfer value
        </label>
        <label>
          <input type="radio" name="mfx-mode" checked={filters.mode === 'relationship'} onChange={() => set({ mode: 'relationship' })} />
          Aggregated relationship value
        </label>
      </fieldset>

      <label className="mfx-field">
        <span>{filters.mode === 'relationship' ? 'Relationship minimum (USD)' : 'Individual minimum (USD)'}</span>
        <input
          type="number" min="0" step="100" inputMode="decimal" disabled={disabled}
          value={filters.mode === 'relationship' ? (filters.minRelationship || '') : (filters.minIndividual || '')}
          placeholder="0"
          onChange={event => set(filters.mode === 'relationship'
            ? { minRelationship: Number(event.target.value) || 0 }
            : { minIndividual: Number(event.target.value) || 0 })} />
      </label>

      <label className="mfx-field">
        <span>Asset</span>
        <select value={filters.asset} onChange={event => set({ asset: event.target.value })}>
          <option value="">All assets</option>
          {assets.map(([mint, symbol]) => <option key={mint} value={mint}>{symbol}</option>)}
        </select>
      </label>

      <label className="mfx-field">
        <span>Counterparty</span>
        <input type="search" value={filters.search} placeholder="Address or entity"
          onChange={event => set({ search: event.target.value })} />
      </label>

      <fieldset className="mfx-dirs">
        <legend>Direction</legend>
        {[['in', 'Incoming'], ['out', 'Outgoing']].map(([value, label]) => <label key={value}>
          <input type="checkbox" checked={(filters.directions ?? []).includes(value)}
            onChange={event => set({
              directions: event.target.checked
                ? [...new Set([...(filters.directions ?? []), value])]
                : (filters.directions ?? []).filter(item => item !== value),
            })} />
          {label}
        </label>)}
      </fieldset>

      <label className="mfx-field">
        <span>From (UTC)</span>
        <input type="date" value={toDateInput(filters.from)} onChange={event => set({ from: fromDateInput(event.target.value) })} />
      </label>
      <label className="mfx-field">
        <span>To (UTC)</span>
        <input type="date" value={toDateInput(filters.to)} onChange={event => set({ to: event.target.value ? fromDateInput(event.target.value) + DAY - 1 : null })} />
      </label>

      <fieldset className="mfx-prices">
        <legend>Pricing evidence</legend>
        {PRICE_OPTIONS.map(([value, label]) => <label key={value}>
          <input type="checkbox" checked={(filters.price ?? []).includes(value)}
            onChange={event => set({
              price: event.target.checked
                ? [...new Set([...(filters.price ?? []), value])]
                : (filters.price ?? []).filter(item => item !== value),
            })} />
          {label}
        </label>)}
      </fieldset>

      <fieldset className="mfx-flags">
        <legend>Evidence type</legend>
        {[
          ['entities', 'Recognized entities'],
          ['bridge', 'Bridge-related activity'],
          ['churn', 'Suspected round trips'],
          ['flash', 'Verified flash-loan activity'],
        ].map(([key, label]) => <label key={key}>
          <input type="checkbox" checked={!!filters[key]} onChange={event => set({ [key]: event.target.checked })} />
          {label}
        </label>)}
      </fieldset>

      {analysis?.truncated && <p className="mfx-warn">
        Path ranking reached its bounded traversal limit ({countText(analysis.visited)} nodes visited). The ranking is a bounded analysis, not proof that no larger route exists.
      </p>}

      <button type="button" className="mfx-tbtn mfx-tbtn-wide" onClick={onReset}>Clear all filters</button>
    </div>}

    {chips.length > 0 && <div className="mfx-chips" aria-label="Active filters">
      {chips.map(([label, key, patch]) => <button key={key} type="button" className="mfx-chip" onClick={() => {
        if (patch.__programs === false) { onPrograms(false); return; }
        set(patch);
      }}>
        {label} <X size={10} aria-hidden="true" />
      </button>)}
    </div>}
  </div>;
}