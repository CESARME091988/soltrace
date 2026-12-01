import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { events } from '@/components/report/data';
import TimelineEvent from '@/components/report/TimelineEvent';
import useTimelineDrag from '@/hooks/useTimelineDrag';
import { observeFrameSize } from '@/lib/observe-frame-size';
import '@/components/report/timeline.css';

function stops(track) {
  const max = track.scrollWidth - track.clientWidth;
  const first = track.firstElementChild.getBoundingClientRect().left;
  return [...new Set([...track.children].map(card => Math.min(max, Math.round(card.getBoundingClientRect().left - first))))];
}

export default function Timeline() {
  const trackRef = useRef(null);
  const destination = useRef(null);
  const clearDestination = () => { destination.current = null; };
  const drag = useTimelineDrag(clearDestination, (track, start, current) => {
    const positions = stops(track);
    const closest = offset => positions.reduce((a, b) => Math.abs(a - offset) <= Math.abs(b - offset) ? a : b);
    const nearest = closest(current);
    const delta = current - start;
    const adjacent = positions[positions.indexOf(nearest) + Math.sign(delta)];
    const target = Math.abs(delta) >= 48 && nearest === closest(start) ? adjacent ?? nearest : nearest;
    track.scrollTo({ left: target });
  });
  const [edges, setEdges] = useState({ start: true, end: false });
  useEffect(() => {
    const track = trackRef.current;
    const sync = () => {
      const start = track.scrollLeft <= 2;
      const end = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
      if (destination.current !== null && Math.abs(track.scrollLeft - destination.current) <= 2) destination.current = null;
      setEdges(previous => previous.start === start && previous.end === end ? previous : { start, end });
    };
    const stopResize = observeFrameSize(track, () => { destination.current = null; sync(); });
    track.addEventListener('scroll', sync, { passive: true });
    sync();
    return () => { stopResize(); track.removeEventListener('scroll', sync); };
  }, []);
  function move(direction) {
    const track = trackRef.current;
    const origin = destination.current ?? track.scrollLeft;
    const positions = stops(track);
    const next = direction > 0 ? positions.find(left => left > origin + 2) : positions.findLast(left => left < origin - 2);
    if (next === undefined) return;
    destination.current = next;
    track.scrollTo({ left: next });
  }
  function moveFocus(event) {
    const cards = [...event.currentTarget.querySelectorAll('button')];
    const index = cards.indexOf(event.target);
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: cards.length - 1 }[event.key];
    if (index < 0 || next === undefined) return;
    event.preventDefault();
    clearDestination();
    const card = cards[Math.max(0, Math.min(next, cards.length - 1))];
    card.focus({ preventScroll: true });
    card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  return <div className="timeline-scene">
    <div className="timeline-heading">
      <div><small>01 / EVENT LOG</small><h2 id="timeline-title">Incident timeline</h2><p id="timeline-hint">Drag or swipe to browse. Select a card for details.</p></div>
      <div className="timeline-arrows">
        <button type="button" aria-label="Previous events" aria-controls="timeline-events" disabled={edges.start} onClick={() => move(-1)}><ArrowLeft size={19} /></button>
        <button type="button" aria-label="Next events" aria-controls="timeline-events" disabled={edges.end} onClick={() => move(1)}><ArrowRight size={19} /></button>
      </div>
    </div>
    <div className="timeline-rail">
      <ul id="timeline-events" ref={trackRef} className="timeline-track" aria-label="Timeline events on October 29, UTC" aria-describedby="timeline-hint" onKeyDown={moveFocus} onWheel={clearDestination} {...drag}>
        {events.map((event, index) => <TimelineEvent key={index} event={event} />)}
      </ul>
    </div>
  </div>;
}