export function validInvestigatorAlias(value) {
  return typeof value === 'string' && (value === '' || (value.length >= 2 && value.length <= 24 && /^[a-z0-9]/i.test(value) && !/[^a-z0-9 _-]/i.test(value)));
}