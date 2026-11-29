import { Link } from '@tanstack/react-router';
import ShareReport from '@/components/share/ShareReport';
import SolanaSceneEvidence from '@/components/report/SolanaSceneEvidence';
import { wallet } from '@/components/report/data';
import { caseRows } from '@/lib/share-case';

export default function SolanaSceneInspector({ selected, onSelect }) {
  return <div className="solana-scene-inspector">
    <div className="solana-scene-selection">
      <label htmlFor="solana-node">Inspect node</label>
      <select id="solana-node" value={selected} onChange={event => onSelect(Number(event.target.value))}>
        {caseRows.map(([name], index) => <option key={name} value={index}>{name}</option>)}
      </select>
      <div aria-live="polite">
        <p>{caseRows[selected][1]}</p>
        <p className="solana-source-note">Signature not supplied{selected > 1 ? ' · Exact timestamp not supplied' : ''}</p>
      </div>
    </div>
    <div className="solana-scene-actions">
      <SolanaSceneEvidence />
      {selected === 1 && <Link viewTransition to="/trace" search={{ address: wallet }}>Inspect wallet →</Link>}
      <ShareReport key={selected} caseNode={selected} />
    </div>
  </div>;
}