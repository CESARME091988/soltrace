// Decorative hero schematic: a subject wallet with observed inbound and
// outbound legs, one exit to a bridge program and one leg with no price point.
// No numbers and no text: the caption carries the meaning, so the drawing stays
// legible at any width and never reads as a screenshot of real data.
export default function BlogSpine() {
  return <svg className="st-art-svg" viewBox="0 0 900 240" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="artSpineGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#14e8b5" stopOpacity="0.34" />
        <stop offset="100%" stopColor="#14e8b5" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="artSpineIn" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="#14e8b5" stopOpacity="0.05" />
        <stop offset="100%" stopColor="#14e8b5" stopOpacity="0.75" />
      </linearGradient>
    </defs>

    <circle cx="350" cy="120" r="86" fill="url(#artSpineGlow)" />

    <g fill="none" strokeLinecap="round">
      <path d="M96 76 C 190 76, 220 108, 330 116" stroke="url(#artSpineIn)" strokeWidth="1.4" />
      <path d="M96 168 C 190 168, 224 136, 330 126" stroke="url(#artSpineIn)" strokeWidth="1.4" />
      <path d="M368 110 C 470 96, 560 70, 686 62" stroke="#f05268" strokeOpacity="0.62" strokeWidth="1.4" />
      <path d="M368 122 C 500 122, 600 120, 716 120" stroke="#9945ff" strokeOpacity="0.62" strokeWidth="1.4" />
      <path d="M366 132 C 480 150, 570 178, 686 186" stroke="#64748b" strokeOpacity="0.75" strokeWidth="1.4" strokeDasharray="5 6" />
    </g>

    <g fill="#14e8b5">
      <circle cx="96" cy="76" r="6" opacity="0.55" />
      <circle cx="96" cy="168" r="6" opacity="0.55" />
    </g>
    <circle cx="350" cy="120" r="17" fill="#0b1120" stroke="#14e8b5" strokeWidth="1.6" />
    <circle cx="350" cy="120" r="6" fill="#14e8b5" />
    <g>
      <circle cx="694" cy="61" r="7" fill="#0b1120" stroke="#f05268" strokeWidth="1.5" />
      <circle cx="724" cy="120" r="7" fill="#0b1120" stroke="#9945ff" strokeWidth="1.5" />
      <circle cx="694" cy="187" r="7" fill="#0b1120" stroke="#64748b" strokeWidth="1.5" strokeDasharray="3 3" />
    </g>
  </svg>;
}