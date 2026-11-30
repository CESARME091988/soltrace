// The existing storage format requires an access date, including for free traces without a pass expiry.
export const FREE_INVESTIGATION_UNTIL = '9999-01-01T00:00:00.000Z';
export const isFreeInvestigation = item => Date.parse(item.access_until) === Date.parse(FREE_INVESTIGATION_UNTIL);