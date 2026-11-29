import { Link } from '@tanstack/react-router';
import ShareReport from '@/components/share/ShareReport';
import { caseFlowCsv, caseFlowScope, firstCaseRoute } from '@/lib/case-flow-evidence';
import { downloadFlowCsv } from '@/lib/trace-flow-csv';
import { wallet } from '@/components/report/data';
import { caseRows } from '@/lib/share-case';

export default function SolanaSceneInspector({ selected, onSelect, onRoute }) {
  function exportOverview() {
    const scope = { kind: 'overview', id: 'overview' };
    const { columns, rows } = caseFlowCsv(scope, caseFlowScope(scope));
    downloadFlowCsv('soltrace-solana-case-overview.csv', columns, rows);
  }
  return <div className="solana-scene-inspector">
    <div className="solana-scene-selection">
      <label htmlFor="solana-node">Inspect node</label>
      <select id="solana-node" value={selected} onChange={event => onSelect(Number(event.target.value), event.currentTarget)}>
        {caseRows.map(([name], index) => <option key={name} value={index}>{name}</option>)}
      </select>
      <div aria-live="polite">
        <p>{caseRows[selected][1]}</p>
        <p className="solana-source-note">Signature not supplied{selected > 1 ? ' · Exact timestamp not supplied' : ''}</p>
      </div>
    </div>
    <div className="solana-scene-actions">
      <button type="button" className="solana-evidence-trigger" onClick={event => onRoute(firstCaseRoute, event.currentTarget)}>Transfer evidence</button>
      <button type="button" className="solana-evidence-trigger" onClick={exportOverview}>Export CSV</button>
      {selected === 1 && <Link viewTransition to="/trace" search={{ address: wallet }}>Inspect wallet →</Link>}
      <ShareReport key={selected} caseNode={selected} />
    </div>
  </div>;
}