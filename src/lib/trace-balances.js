// The traced wallet's own balance movement inside one transaction.
//
// A bridge can move funds without leaving an ordinary transfer row: Circle CCTP
// burns USDC, the Wormhole token bridge escrows into a custody account, Mayan
// Swift locks the order. The wallet's balances still record what left, so these
// deltas are read first and transfer rows only stand in for older saved traces.

const SOL_DECIMALS = 9;

const integer = value => {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return BigInt(value);
  if (typeof value === 'string' && /^-?\d+$/.test(value)) return BigInt(value);
  return 0n;
};

const decimalsOf = value => {
  const decimals = Number(value);
  return Number.isInteger(decimals) && decimals >= 0 && decimals <= 18 ? decimals : 0;
};

// Raw getTransaction records: preTokenBalances/postTokenBalances are keyed by
// account index, and the wallet's lamports sit in preBalances/postBalances.
function fromMeta(record, owner) {
  const meta = record?.meta;
  const keys = (record?.transaction?.message?.accountKeys ?? [])
    .map(key => (typeof key === 'string' ? key : key?.pubkey ?? ''));
  if (!meta || !keys.length) return null;
  const tokens = new Map();
  const read = (list, sign) => {
    for (const balance of list ?? []) {
      if (balance?.owner !== owner || !balance.mint) continue;
      const units = integer(balance.uiTokenAmount?.amount);
      if (units === 0n) continue;
      const entry = tokens.get(balance.mint) ?? { units: 0n, decimals: decimalsOf(balance.uiTokenAmount?.decimals) };
      entry.units += sign * units;
      tokens.set(balance.mint, entry);
    }
  };
  read(meta.preTokenBalances, -1n);
  read(meta.postTokenBalances, 1n);
  let sol = 0n;
  const index = keys.indexOf(owner);
  if (index >= 0 && Number.isSafeInteger(meta.preBalances?.[index]) && Number.isSafeInteger(meta.postBalances?.[index])) {
    sol = BigInt(meta.postBalances[index] - meta.preBalances[index]);
  }
  return { sol, tokens };
}

// Helius enhanced records: accountData carries the net change per account.
function fromAccountData(record, owner) {
  if (!Array.isArray(record?.accountData)) return null;
  const tokens = new Map();
  let sol = 0n;
  for (const account of record.accountData) {
    if (account?.account === owner) sol += integer(account.nativeBalanceChange);
    for (const change of account?.tokenBalanceChanges ?? []) {
      if (change?.userAccount !== owner || !change.mint) continue;
      const units = integer(change.rawTokenAmount?.tokenAmount);
      if (units === 0n) continue;
      const entry = tokens.get(change.mint) ?? { units: 0n, decimals: decimalsOf(change.rawTokenAmount?.decimals) };
      entry.units += units;
      tokens.set(change.mint, entry);
    }
  }
  return { sol, tokens };
}

// { sol, tokens: [{ t: mint, u: signed base units, d: decimals }] } or null when
// the record carries no balance data at all.
export function walletDeltas(record, owner) {
  if (!record || !owner) return null;
  const source = fromMeta(record, owner) ?? fromAccountData(record, owner);
  if (!source) return null;
  const tokens = [...source.tokens.entries()]
    .filter(([, entry]) => entry.units !== 0n)
    .map(([mint, entry]) => ({ t: mint, u: entry.units.toString(), d: entry.decimals }));
  if (!tokens.length && source.sol === 0n) return null;
  return { sol: source.sol.toString(), solDecimals: SOL_DECIMALS, tokens };
}