import { wlfiTimeline } from '@/components/wlfi/wlfi-timeline';

export default function WlfiTimeline() {
  return <div className="rwrap wlfi-content">
    <small>03 / TIMELINE</small>
    <h2 id="wlfi-timeline">Timeline.</h2>
    <ol className="wlfi-timeline">
      {wlfiTimeline.map(({ label, title, body, sources, note }) => <li key={title}>
        <figure>
          <small>{label}</small>
          <h3>{title}</h3>
          <p>{body}</p>
          <figcaption>
            {sources.map(([name, url]) => <a key={url} href={url} target="_blank" rel="noreferrer">{name} ↗</a>)}
            {note && <span>{note}</span>}
          </figcaption>
        </figure>
      </li>)}
    </ol>
  </div>;
}