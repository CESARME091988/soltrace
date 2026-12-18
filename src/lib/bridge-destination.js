// One definition of "this bridge transfer has an identified destination", used
// by every surface that prints a bridge destination count. A hop counts when the
// bridge lookup resolved it (or classified it as likely) or when the cross-chain
// resolver attached a destination address, so the bridge panel, Signals, the
// metrics strip and the graph can never disagree.
export const destinationIdentified = hop =>
  hop?.enrichment === 'resolved' || hop?.enrichment === 'likely' || !!hop?.crossChain?.dest;

export function destinationSummary(hops) {
  const list = hops ?? [];
  const resolved = list.filter(destinationIdentified).length;
  return { detected: list.length, resolved, unresolved: list.length - resolved };
}