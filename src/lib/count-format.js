// One way to print a count. Every figure a reader can compare is grouped with
// thousands separators and labelled with the population it belongs to, so 1300
// and 1,300 are never read as two different numbers.
export function count(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  return number.toLocaleString('en-US');
}

export function countOf(value, one, many) {
  const number = Number(value);
  if (!Number.isFinite(number)) return `— ${many}`;
  return `${count(number)} ${number === 1 ? one : many}`;
}