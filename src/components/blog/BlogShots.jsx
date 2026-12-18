import { Image } from '@/components/ui/image';
import { ARTICLE_SHOTS } from '@/lib/blog-follow-the-money';

// Three product screenshots. Each entry in ARTICLE_SHOTS renders a labelled slot
// until its `src` is filled, so the layout is final before the images arrive.
export default function BlogShots() {
  return <section id="product-visuals" aria-labelledby="product-visuals-title" className="st-art-shots">
    <p className="st-art-secnum">Gallery</p>
    <h2 id="product-visuals-title">What the product looks like</h2>
    <p>Three screens from the workspace: the trace itself, the money-flow graph, and a published case file.</p>

    <div className="st-shots">
      {ARTICLE_SHOTS.map(shot => <figure className="st-shot" key={shot.id}>
        <div className={`st-shot-frame${shot.src ? ' st-shot-frame--filled' : ''}`}>
          {shot.src
            ? <Image src={shot.src} alt={shot.alt} className="st-shot-img" fittingType="fill" />
            : <span className="st-shot-empty">Screenshot slot</span>}
        </div>
        <figcaption><b>{shot.label}</b>{shot.caption}</figcaption>
      </figure>)}
    </div>
  </section>;
}