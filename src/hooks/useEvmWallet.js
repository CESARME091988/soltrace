import { useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { readCrossChainWallet } from '@/lib/cross-chain-api';
import { crossChain } from '@/lib/cross-chain-config';

const REFRESH_MS = 15000;

// Right-hand drawer state for one destination wallet. Depth starts at 1 and the
// next hop can be followed up to crossChain.maxDepth.
export default function useEvmWallet(reference = []) {
  const read = useServerFn(readCrossChainWallet);
  const lastRefresh = useRef(0);
  const [state, setState] = useState({ open: false, loading: false, wallet: null, error: '', depth: 1, chainId: null, address: '', firstInflow: 0, exits: [], from: '' });

  async function load({ chainId, address, firstInflow = 0, depth = 1, refresh = false, exits = [], from = '' }) {
    setState(current => ({ ...current, open: true, loading: true, error: '', chainId, address, firstInflow, depth, exits, from }));
    try {
      const wallet = await read({ data: { chainId, address, firstInflow, depth, refresh, reference, exits, ...(from ? { from } : {}) } });
      if (!wallet) {
        setState(current => ({ ...current, loading: false, error: 'This destination could not be read.' }));
        return;
      }
      setState(current => ({ ...current, loading: false, wallet }));
    } catch {
      setState(current => ({ ...current, loading: false, error: 'The destination wallet could not be read right now.' }));
    }
  }

  function openWallet({ chainId, address, firstInflow = 0, wallet = null, exits = [], from = '' }) {
    if (wallet) setState(current => ({ ...current, open: true, loading: false, wallet, error: '', chainId, address, firstInflow, depth: 1, exits, from }));
    else void load({ chainId, address, firstInflow, exits, from });
  }

  function follow(hop) {
    if (!state.chainId || state.depth >= crossChain.maxDepth || hop.contract) return;
    void load({ chainId: state.chainId, address: hop.to, firstInflow: hop.time, depth: state.depth + 1, from: state.address });
  }

  function refresh() {
    if (Date.now() - lastRefresh.current < REFRESH_MS) return;
    lastRefresh.current = Date.now();
    void load({ chainId: state.chainId, address: state.address, firstInflow: state.firstInflow, depth: state.depth, refresh: true, exits: state.exits, from: state.from });
  }

  function close() {
    setState(current => ({ ...current, open: false }));
  }

  return { ...state, openWallet, follow, refresh, close, maxDepth: crossChain.maxDepth, canFollow: state.depth < crossChain.maxDepth };
}