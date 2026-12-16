// What the network's colours and marks mean. Colour is never the only signal: the
// canvas draws a chevron and a direction glyph as well, and the evidence list
// states each relationship in words.

const ITEMS = [
  ['#14e8b5', 'Subject and incoming'],
  ['#f05268', 'Outgoing'],
  ['#38bdf8', 'Bidirectional, and recognised services'],
  ['#9945ff', 'Bridge related'],
  ['#f5b942', 'Unresolved or needs review'],
  ['#ffffff', 'Selected evidence'],
];

export default function NetworkLegend() {
  return <div className="ns-legend" aria-label="Network legend">
    {ITEMS.map(([color, text]) => <p key={text}><i style={{ background: color }} aria-hidden="true"/>{text}</p>)}
    <p className="ns-legend-note">Motion represents observed transfers in the retrieved pages. It is not live blockchain activity.</p>
  </div>;
}