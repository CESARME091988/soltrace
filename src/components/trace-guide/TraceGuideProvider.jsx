import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { readTraceGuideFlag, subscribeTraceGuideFlag, writeTraceGuideFlag } from '@/lib/trace-guide-flag';

const TraceGuideContext = createContext(null);
const RESUME_KEY = 'soltrace.trace-guide.resume';
const TOUR_KEY = 'soltrace.trace-guide.tour';
const OPENED_KEY = 'soltrace.trace-guide.opened';

// Guide state lives here, never on a case record: preferences, the last case
// the guide saw, and whether the tour was completed.
export default function TraceGuideProvider({ children }) {
  const [enabled, setEnabledState] = useState(false);
  const [open, setOpen] = useState(false);
  const [mood, setMoodState] = useState('idle');
  const [caseContext, setCaseContext] = useState(null);
  const [resume, setResume] = useState(null);
  const [sample, setSample] = useState(false);
  const [tour, setTour] = useState({ active: false, index: 0, paused: false, detail: false });
  const [tourSeen, setTourSeen] = useState(false);
  const signature = useRef('');
  const moodTimer = useRef(null);

  useEffect(() => {
    const on = readTraceGuideFlag();
    setEnabledState(on);
    try {
      const rawResume = window.localStorage.getItem(RESUME_KEY);
      if (rawResume) setResume(JSON.parse(rawResume));
      setTourSeen(window.localStorage.getItem(TOUR_KEY) === 'done');
      // The first time it is available the dock opens itself once, so the guide
      // is visible without hunting for the orb.
      if (on && window.localStorage.getItem(OPENED_KEY) !== '1') {
        setOpen(true);
        window.localStorage.setItem(OPENED_KEY, '1');
      }
    } catch {
      /* storage is optional */
    }
    return subscribeTraceGuideFlag(setEnabledState);
  }, []);

  useEffect(() => () => clearTimeout(moodTimer.current), []);

  const setMood = useCallback(next => {
    clearTimeout(moodTimer.current);
    setMoodState(next);
    if (next !== 'idle') moodTimer.current = setTimeout(() => setMoodState('idle'), 2600);
  }, []);

  const setEnabled = useCallback(on => {
    writeTraceGuideFlag(on);
    setEnabledState(on);
    if (!on) {
      setOpen(false);
      setSample(false);
      setTour(current => ({ ...current, active: false }));
    }
  }, []);

  const publish = useCallback(ctx => {
    if (!ctx) {
      signature.current = '';
      setCaseContext(null);
      return;
    }
    const next = [
      ctx.investigationId, ctx.wallet, ctx.transactions, ctx.legs, ctx.pages,
      ctx.priced?.totalUsd, ctx.partial, ctx.zone, ctx.focused?.address ?? '',
    ].join('|');
    if (next === signature.current) return;
    signature.current = next;
    setCaseContext(ctx);
    setMood('pulse');
    if (ctx.investigationId) {
      const point = { investigationId: ctx.investigationId, wallet: ctx.wallet, name: ctx.name, at: Date.now(), transactions: ctx.transactions, pages: ctx.pages };
      setResume(point);
      try {
        window.localStorage.setItem(RESUME_KEY, JSON.stringify(point));
      } catch {
        /* storage is optional */
      }
    }
  }, [setMood]);

  const requestSection = useCallback(id => {
    if (id) window.dispatchEvent(new CustomEvent('soltrace:trace-guide', { detail: { type: 'section', id } }));
  }, []);

  const requestWallet = useCallback(address => {
    if (address) window.dispatchEvent(new CustomEvent('soltrace:trace-guide', { detail: { type: 'wallet', address } }));
  }, []);

  const startTour = useCallback(() => {
    setOpen(false);
    setSample(false);
    setTour({ active: true, index: 0, paused: false, detail: false });
  }, []);

  const stopTour = useCallback(() => {
    setTour({ active: false, index: 0, paused: false, detail: false });
    setTourSeen(true);
    try {
      window.localStorage.setItem(TOUR_KEY, 'done');
    } catch {
      /* storage is optional */
    }
  }, []);

  const step = useCallback(delta => {
    setTour(current => ({ ...current, index: Math.max(0, current.index + delta), detail: false }));
  }, []);

  const togglePause = useCallback(() => setTour(current => ({ ...current, paused: !current.paused })), []);
  const toggleDetail = useCallback(() => setTour(current => ({ ...current, detail: !current.detail })), []);

  const value = useMemo(() => ({
    enabled, setEnabled, open, setOpen, mood, setMood, caseContext, publish,
    resume, sample, setSample, tour, tourSeen, startTour, stopTour, step, togglePause, toggleDetail,
    requestSection, requestWallet,
  }), [enabled, setEnabled, open, mood, setMood, caseContext, publish, resume, sample, tour, tourSeen, startTour, stopTour, step, togglePause, toggleDetail, requestSection, requestWallet]);

  return <TraceGuideContext.Provider value={value}>{children}</TraceGuideContext.Provider>;
}

export function useTraceGuide() {
  const value = useContext(TraceGuideContext);
  if (!value) throw new Error('useTraceGuide must be used inside TraceGuideProvider');
  return value;
}