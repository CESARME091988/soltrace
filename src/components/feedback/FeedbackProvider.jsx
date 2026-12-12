import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouterState } from '@tanstack/react-router';
import FeedbackDialog from '@/components/feedback/FeedbackDialog';

const FeedbackContext = createContext(null);

// The dialog is reachable from the top bar, from the Grok Bot modal, and from a
// plain link (?feedback=1) that a Grok Bot can open on its own.
export function FeedbackProvider({ children }) {
  const [state, setState] = useState({ open: false, via: 'Manual', traceAddress: '', seq: 0 });
  const traceRef = useRef('');
  const openedFromUrl = useRef(false);
  const search = useRouterState({ select: current => current.location.searchStr });

  useEffect(() => {
    if (openedFromUrl.current) return;
    if (!/(?:^|[?&])feedback=1(?:&|$)/.test(search ?? '')) return;
    openedFromUrl.current = true;
    setState(current => ({ open: true, via: 'Manual', traceAddress: traceRef.current, seq: current.seq + 1 }));
  }, [search]);

  const open = useCallback(options => setState(current => ({
    open: true,
    via: options?.via === 'Grok Bot' ? 'Grok Bot' : 'Manual',
    traceAddress: options?.traceAddress ?? traceRef.current,
    seq: current.seq + 1,
  })), []);
  const close = useCallback(() => setState(current => ({ ...current, open: false })), []);
  // A trace page reports the wallet it is showing so the form can offer it.
  const setTrace = useCallback(address => { traceRef.current = address ?? ''; }, []);
  const value = useMemo(() => ({ open, close, setTrace }), [open, close, setTrace]);

  return <FeedbackContext.Provider value={value}>
    {children}
    <FeedbackDialog
      key={state.seq}
      open={state.open}
      defaultVia={state.via}
      traceAddress={state.traceAddress}
      onClose={close}
    />
  </FeedbackContext.Provider>;
}

export function useFeedback() {
  const ctx = useContext(FeedbackContext);
  if (!ctx) throw new Error('useFeedback must be used within <FeedbackProvider>');
  return ctx;
}