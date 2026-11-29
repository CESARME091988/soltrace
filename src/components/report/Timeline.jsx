import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { events } from '@/components/report/data';
import TimelineEvent from '@/components/report/TimelineEvent';
import '@/components/report/timeline.css';

export default function Timeline() {
  const trackRef = useRef(null);
  const [edges, setEdges] = useState({ start: true, end: false });
  useEffect(() => {
    const track = trackRef.current;
    const sync = () => {
      const start = track.scrollLeft <= 2;
      const end = track.scrollLeft + track.clientWidth >= track.scrollWidth - 2;
      setEdges(previous => previous.start === start && previous.end === end ? previous : { start, end });
    };
    const resize = new ResizeObserver(sync);
    resize.observe(track);
    track.addEventListener('scroll', sync, { passive: true });
    sync();
    return () => { resize.disconnect(); track.removeEventListener('scroll', sync); };
  }, []);
  function move(direction) {
    const track = trackRef.current;
    const [first, second] = track.children;
    track.scrollBy({ left: direction * (second.offsetLeft - first.offsetLeft) });
  }
  function moveFocus(event) {
    const cards = [...event.currentTarget.querySelectorAll('button')];
    const index = cards.indexOf(event.target);
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: cards.length - 1 }[event.key];
    if (index < 0 || next === undefined) return;
    event.preventDefault();
    const card = cards[Math.max(0, Math.min(next, cards.length - 1))];
    card.focus({ preventScroll: true });
    card.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  return <div className="timeline-scene">
    <div className="timeline-heading">
      <div><small>01 / EVENT LOG</small><h2 id="timeline-title">Incident timeline</h2></div>
      <div className="timeline-arrows">
        <button type="button" aria-label="Previous events" aria-controls="timeline-events" disabled={edges.start} onClick={() => move(-1)}><ArrowLeft size={19} /></button>
        <button type="button" aria-label="Next events" aria-controls="timeline-events" disabled={edges.end} onClick={() => move(1)}><ArrowRight size={19} /></button>
      </div>
    </div>
    <div className="timeline-rail">
      <ul id="timeline-events" ref={trackRef} className="timeline-track" aria-label="Timeline events on October 29, UTC" onKeyDown={moveFocus}>
        {events.map((event, index) => <TimelineEvent key={index} event={event} />)}
      </ul>
    </div>
  </div>;
}