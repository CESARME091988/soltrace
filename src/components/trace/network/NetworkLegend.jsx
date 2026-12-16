// What the network's colours and marks mean. Colour is never the only signal: the
// canvas draws a chevron and a direction glyph as well, the recognised services
// carry a ring of their own, and the evidence list states each relationship in
// words.

const ITEMS = [
  ['#14e8b5', 'Incoming to the subject'],
  ['#f05268', 'Outgoing from the subject'],
  ['#38bdf8', 'Bidirectional'],
  ['#9945ff', 'Bridge service (ring)'],
  ['#f5b942', 'Needs review'],
  ['#ffffff', 'Selected evidence'],
];

export default function NetworkLegend() {
  return <div className="ns-legend" aria-label="Network legend">
    {ITEMS.map(([color, text]) => <p key={text}><i style={{ background: color }} aria-hidden="true"/>{text}</p>)}
    <p className="ns-legend-note">Chevrons and packets show the direction of transfers already retrieved. Motion is not live blockchain activity.</p>
  </div>;
}