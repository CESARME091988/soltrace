// Selecting one transfer inside a transaction. The stable identifier is the
// transaction signature plus the transfer's own index in that transaction, so a
// transaction with several similar legs can never resolve to the wrong one.

// Every leg of a transaction, each carrying its original index. Retrieved
// transfers name their endpoints a and b; the panel reads from and to, so both
// are set here and nothing downstream has to guess which field is which.
export function legsOf(row) {
  return (row?.transfers ?? []).map((flow, index) => ({
    ...flow,
    from: flow.from ?? flow.a,
    to: flow.to ?? flow.b,
    index,
    id: `${row.sig}:${index}`,
  }));
}

// Returns { legs, leg, ambiguous }. leg is null when the requested transfer
// cannot be identified; the caller then asks which one to inspect. It never
// falls back to the first leg.
export function selectTransfer(row, descriptor) {
  const legs = legsOf(row);
  if (!legs.length) return { legs, leg: null, ambiguous: false };
  const index = descriptor?.legIndex;
  if (Number.isInteger(index)) {
    const leg = legs.find(item => item.index === index) ?? null;
    return { legs, leg, ambiguous: !leg };
  }
  // A selection that carries no index: match the full evidence it recorded.
  const matches = legs.filter(item => item.from === descriptor?.from && item.to === descriptor?.to && item.units === descriptor?.units && item.token === descriptor?.token);
  if (matches.length === 1) return { legs, leg: matches[0], ambiguous: false };
  if (!matches.length && legs.length === 1) return { legs, leg: legs[0], ambiguous: false };
  return { legs, leg: null, ambiguous: true };
}