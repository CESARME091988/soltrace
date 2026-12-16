// What TRACE says about the investigation form. Every line is derived from the
// values actually selected, and nothing here claims a completion time, a cost or
// a coverage figure the run cannot know.
import { validWallet } from '@/lib/trace-model';

const DEPTH = {
  1: 'One hop: the wallet you name and every wallet it transacted with directly. Every counterparty you see is a direct peer of the searched wallet.',
  2: 'Two hops: direct counterparties, then each wallet that touched them. A wallet two hops out is an association through an intermediary, not a direct relationship with the searched wallet, and the queue of wallets grows well beyond the first ring.',
  3: 'Three hops: three rounds of discovery. The map grows quickly, the page budget is spent across many more wallets, and a wallet at this distance is an association through two intermediaries.',
  unlimited: 'Every discovered wallet is followed until the queue empties. The run still stops at the page budget when one is set, so treat coverage as bounded by the pages read rather than by the chain.',
};

export function formNarration({ wallet, depthLabel, budget, window: win, notify }) {
  const valid = validWallet(wallet);
  const lines = [
    {
      id: 'wallet',
      label: 'Address',
      tone: !wallet ? 'idle' : valid ? 'ok' : 'warn',
      text: !wallet
        ? 'Paste a public Solana address. Only public chain data is read: no key, signature or permission is involved.'
        : valid
          ? 'Valid Base58 address. The trace reads this wallet and the wallets it touched, and nothing on your behalf.'
          : 'Not a valid 32-byte Base58 Solana address yet, so the run cannot start.',
    },
    { id: 'depth', label: 'Depth', tone: 'idle', text: DEPTH[depthLabel] ?? `${depthLabel} of discovery.` },
    {
      id: 'budget',
      label: 'Page budget',
      tone: 'idle',
      text: budget
        ? `${budget} pages is a ceiling, not a target: the run pauses at ${budget} pages read and keeps its place, so what you see is exactly the history that was retrieved.`
        : 'Run to completion reads until the queue of discovered wallets empties. There is no page ceiling, so a busy wallet can keep the run going for a long time.',
    },
  ];
  const from = win?.from || '';
  const to = win?.to || '';
  if (from || to) {
    lines.push({
      id: 'window',
      label: 'Date range',
      tone: 'idle',
      text: `Only transfers inside ${from || 'the beginning'} to ${to || 'now'} are retrieved. Activity outside that range is absent from every count, chart and total in the report rather than shown as zero.`,
    });
  }
  const startBefore = (win?.startBefore || '').trim();
  if (startBefore) {
    lines.push({
      id: 'start',
      label: 'Starting point',
      tone: 'idle',
      text: `Paging starts at transaction ${startBefore.slice(0, 8)}… and walks backwards from there. Transfers newer than that signature are not part of this run.`,
    });
  }
  lines.push({
    id: 'notify',
    label: 'Email',
    tone: 'idle',
    text: notify
      ? 'You get one email when the run finishes or pauses at its budget, addressed to the account you are signed in with.'
      : 'No email will be sent; the run keeps its place in this investigation until you reopen it.',
  });
  return lines;
}

// What TRACE says while one control has the reader's attention. One sentence,
// about the control in front of them, computed from the value it holds now.
export function focusedNarration({ wallet, depthLabel, budget, window: win, notify, focus }) {
  const valid = validWallet(wallet);
  if (focus === 'depth') return { head: 'depth', text: DEPTH[depthLabel] ?? `${depthLabel} of discovery.` };
  if (focus === 'budget') {
    return {
      head: 'page budget',
      text: budget
        ? `${budget} pages is a ceiling, not a target. I stop at ${budget} pages read and keep my place, so you see exactly the history that was retrieved.`
        : 'Run to completion reads until the queue of discovered wallets empties. There is no ceiling, so a busy wallet can keep the run going for a long time.',
    };
  }
  if (focus === 'window') {
    return {
      head: 'time window',
      text: 'A “From date” stops the read once the window’s oldest transaction is reached; a “To date” skips newer history with cheap signature lookups. A signature starts the paging anywhere in the history. Leave them blank to read everything.',
    };
  }
  if (focus === 'notify') {
    return {
      head: 'email',
      text: notify
        ? 'One email, to the account you are signed in with, when the run finishes or pauses at its ceiling.'
        : 'No email will be sent. The run keeps its place in this investigation until you reopen it.',
    };
  }
  if (focus === 'wallet' || wallet) {
    return {
      head: 'the wallet address',
      text: !wallet
        ? 'Paste a public Solana address. Only public chain data is read: no key, signature or permission is involved.'
        : valid
          ? 'That is a valid Base58 address. I read this wallet and the wallets it touched, and nothing on your behalf.'
          : 'That is not a valid 32-byte Base58 Solana address yet, so the run cannot start.',
    };
  }
  return {
    head: 'reading your settings',
    text: 'Paste a wallet address. I explain each setting as you touch it, and the Trace wallet button starts the read.',
  };
}

// A fixed closing note: what a trace never establishes, whatever the settings.
export const FORM_LIMIT = 'A trace maps transfers. It does not establish ownership of a wallet, intent, or wrongdoing.';