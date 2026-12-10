import { useEffect, useMemo, useState } from 'react';
import { Pin, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import Address from '@/components/Address';
import LabelBadge from '@/components/trace/LabelBadge';
import { categoryOptions } from '@/lib/entity-labels';
import { formatUnits } from '@/components/Amount';
import { tokenName, totals, validWallet, short } from '@/lib/trace-model';

export const pinRoles = [
  ['funder', 'Funder'], ['subject', 'Subject'], ['intermediary', 'Intermediary'],
  ['bridge', 'Bridge'], ['exit', 'Exit'], ['deposit', 'Deposit'], ['unknown', 'Unknown'],
];

export default function CasePanel({ view, file, labelFor, labels, onSave, onAddLabel, onDeleteLabel, onDraft, busy }) {
  const [summary, setSummary] = useState(file?.summary ?? '');
  const [pins, setPins] = useState(file?.pins ?? []);
  const [notes, setNotes] = useState(file?.notes ?? []);
  const [pinDraft, setPinDraft] = useState({ address: '', role: 'subject' });
  const [noteDraft, setNoteDraft] = useState({ target: '', target_type: 'node', body: '' });
  const [labelDraft, setLabelDraft] = useState({ address: '', entity: '', category: 'user_defined' });

  const flow = useMemo(() => {
    const map = new Map();
    for (const row of view.rows) {
      for (const f of row.transfers) {
        if (f.a === f.b) continue;
        if (!map.has(f.b)) map.set(f.b, { in: [], out: [] });
        if (!map.has(f.a)) map.set(f.a, { in: [], out: [] });
        map.get(f.b).in.push(f);
        map.get(f.a).out.push(f);
      }
    }
    return map;
  }, [view.rows]);

  const totalsText = list => totals(list).slice(0, 2)
    .map(item => `${formatUnits(item.units, item.decimals)} ${tokenName(item.token)}`).join(' · ') || '—';

  const mine = useMemo(() => [...labels.values()].filter(label => label.private), [labels]);

  // The case report exports the panel as it stands, saved or not.
  useEffect(() => { onDraft?.({ summary, pins, notes }); }, [summary, pins, notes, onDraft]);

  function addPin(event) {
    event.preventDefault();
    const address = pinDraft.address.trim();
    if (!validWallet(address)) { toast.error('That is not a valid Solana address.'); return; }
    if (pins.some(pin => pin.address === address)) { toast.error('That wallet is already pinned.'); return; }
    setPins([...pins, { address, role: pinDraft.role, note: '' }]);
    setPinDraft({ address: '', role: 'subject' });
  }

  function addNote(event) {
    event.preventDefault();
    if (!noteDraft.target.trim() || !noteDraft.body.trim()) { toast.error('Add a target and a note.'); return; }
    setNotes([...notes, { ...noteDraft, target: noteDraft.target.trim(), body: noteDraft.body.trim(), created_at: new Date().toISOString() }]);
    setNoteDraft({ target: '', target_type: 'node', body: '' });
  }

  async function addLabel(event) {
    event.preventDefault();
    const address = labelDraft.address.trim();
    if (!validWallet(address) || !labelDraft.entity.trim()) { toast.error('Add a Solana address and a label name.'); return; }
    await onAddLabel({ address, entity: labelDraft.entity.trim(), category: labelDraft.category });
    setLabelDraft({ address: '', entity: '', category: 'user_defined' });
  }

  return <div className="case-grid">
    <aside className="case-side">
      <h3><Pin size={14} aria-hidden="true"/> Pinned wallets</h3>
      {!pins.length && <p className="doc-line">Pin the wallets that matter and give each one a role. Pins, totals and labels appear in the case report.</p>}
      <ul className="case-pins">
        {pins.map(pin => {
          const flows = flow.get(pin.address);
          return <li key={pin.address}>
            <div className="case-pin-head">
              <Address address={pin.address}/>
              <button type="button" aria-label="Remove pin" onClick={() => setPins(pins.filter(item => item.address !== pin.address))}><Trash2 size={13} aria-hidden="true"/></button>
            </div>
            <select value={pin.role} aria-label="Role" onChange={event => setPins(pins.map(item => item.address === pin.address ? { ...item, role: event.target.value } : item))}>
              {pinRoles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <p className="case-pin-flow"><span>In {flows ? totalsText(flows.in) : '—'}</span><span>Out {flows ? totalsText(flows.out) : '—'}</span></p>
            <LabelBadge label={labelFor(pin.address)}/>
            <input value={pin.note ?? ''} maxLength={200} placeholder="Role note" aria-label="Pin note"
              onChange={event => setPins(pins.map(item => item.address === pin.address ? { ...item, note: event.target.value } : item))}/>
          </li>;
        })}
      </ul>
      <form className="case-inline" onSubmit={addPin}>
        <input value={pinDraft.address} onChange={event => setPinDraft({ ...pinDraft, address: event.target.value })} placeholder="Wallet address" aria-label="Wallet to pin" spellCheck={false}/>
        <select value={pinDraft.role} onChange={event => setPinDraft({ ...pinDraft, role: event.target.value })} aria-label="New pin role">
          {pinRoles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <button type="submit" className="st-btn-quiet">Pin wallet</button>
      </form>
    </aside>

    <div className="case-main">
      <label className="case-field">Investigation summary
        <textarea value={summary} maxLength={4000} rows={4} onChange={event => setSummary(event.target.value)} placeholder="What the retrieved pages show: funding, movement, exits, open questions."/>
      </label>

      <h3>Notes</h3>
      {!notes.length && <p className="doc-line">Notes attach to any wallet or transaction and flow into the report.</p>}
      <ul className="case-notes">
        {notes.map((note, index) => <li key={`${note.target}:${index}`}>
          <div className="case-note-head"><span className="mono">{note.target_type === 'transaction' ? 'tx' : 'wallet'} {note.target.length > 24 ? short(note.target) : note.target}</span>
            <button type="button" aria-label="Delete note" onClick={() => setNotes(notes.filter((_, i) => i !== index))}><Trash2 size={13} aria-hidden="true"/></button>
          </div>
          <p>{note.body}</p>
        </li>)}
      </ul>
      <form className="case-inline" onSubmit={addNote}>
        <input value={noteDraft.target} onChange={event => setNoteDraft({ ...noteDraft, target: event.target.value })} placeholder="Wallet or signature" aria-label="Note target" spellCheck={false}/>
        <select value={noteDraft.target_type} onChange={event => setNoteDraft({ ...noteDraft, target_type: event.target.value })} aria-label="Note target type">
          <option value="node">Wallet</option><option value="transaction">Transaction</option>
        </select>
        <input value={noteDraft.body} onChange={event => setNoteDraft({ ...noteDraft, body: event.target.value })} placeholder="Note" aria-label="Note" maxLength={600}/>
        <button type="submit" className="st-btn-quiet">Add note</button>
      </form>

      <h3>Private labels</h3>
      <p className="doc-line">Your labels stay private to your account. They never change another investigator’s view.</p>
      {mine.length > 0 && <ul className="case-notes">
        {mine.map(label => <li key={label.id}>
          <div className="case-note-head"><span className="mono">{label.address.length > 24 ? short(label.address) : label.address}</span>
            <button type="button" aria-label="Delete label" onClick={() => onDeleteLabel(label.id)}><Trash2 size={13} aria-hidden="true"/></button>
          </div>
          <LabelBadge label={label} withCategory/>
        </li>)}
      </ul>}
      <form className="case-inline" onSubmit={addLabel}>
        <input value={labelDraft.address} onChange={event => setLabelDraft({ ...labelDraft, address: event.target.value })} placeholder="Address" aria-label="Label address" spellCheck={false}/>
        <input value={labelDraft.entity} onChange={event => setLabelDraft({ ...labelDraft, entity: event.target.value })} placeholder="Label name" aria-label="Label name" maxLength={60}/>
        <select value={labelDraft.category} onChange={event => setLabelDraft({ ...labelDraft, category: event.target.value })} aria-label="Label category">
          {categoryOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <button type="submit" className="st-btn-quiet">Add label</button>
      </form>

      <button type="button" className="action" disabled={busy} onClick={() => onSave({ summary, pins, notes })}>{busy ? 'Saving…' : 'Save case file'}</button>
    </div>
  </div>;
}