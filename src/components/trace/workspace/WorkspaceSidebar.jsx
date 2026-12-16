import { PanelLeftClose, PanelLeftOpen, Plus } from 'lucide-react';
import { MODULES } from '@/components/trace/workspace/modules';

// The module rail. Collapsed it keeps its icons and labels as tooltips, so the
// analytical view gains the width without losing the navigation.
export default function WorkspaceSidebar({ active, onSelect, collapsed, onToggle, onStartAnother }) {
  return <nav className="ws-rail" data-collapsed={collapsed || undefined} aria-label="Investigation modules">
    <button type="button" className="ws-rail-toggle" onClick={onToggle} aria-expanded={!collapsed} aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'}>
      {collapsed ? <PanelLeftOpen size={16} aria-hidden="true"/> : <PanelLeftClose size={16} aria-hidden="true"/>}
      {!collapsed && <span>Modules</span>}
    </button>
    <ul>
      {MODULES.map(({ id, label, Icon }) => <li key={id}>
        <button type="button" data-active={id === active || undefined} title={label} aria-label={label} aria-current={id === active ? 'page' : undefined} onClick={() => onSelect(id)}>
          <Icon size={16} aria-hidden="true"/>
          {!collapsed && <span>{label}</span>}
        </button>
      </li>)}
    </ul>
    <button type="button" className="ws-rail-new" onClick={onStartAnother} title="Start another investigation">
      <Plus size={16} aria-hidden="true"/>
      {!collapsed && <span>Start another</span>}
    </button>
  </nav>;
}