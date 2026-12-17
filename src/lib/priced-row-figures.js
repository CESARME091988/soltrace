// The two dollar figures a stored priced row is allowed to state.
//
// A stablecoin's peg is not a historical price. If the pricing run found no
// price point for the moment the transfer moved, the row has no dollar value at
// all, whatever the token is intended to be worth. Assuming $1 would invent a
// valuation the evidence does not support, and every confirmed historical figure
// in the app reads these functions rather than its own fallback.
import { optionalNumber } from './number-guard.js';

export const rowPrice = row => (row?.confidence === 'unpriced' ? null : optionalNumber(row?.price_usd));

export const rowValue = row => (row?.confidence === 'unpriced' ? null : optionalNumber(row?.value_usd));