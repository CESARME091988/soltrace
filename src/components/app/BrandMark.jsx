export default function BrandMark({ size = 26 }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="soltrace-mark" x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
        <stop stopColor="#1BF3C0" />
        <stop offset="0.55" stopColor="#38BDF8" />
        <stop offset="1" stopColor="#9945FF" />
      </linearGradient>
    </defs>
    <path d="M16 2.6 27.3 9v14L16 29.4 4.7 23V9L16 2.6Z" stroke="url(#soltrace-mark)" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M11 12.6 16 9.8l5 2.8v5.6l-5 2.8-5-2.8v-5.6Z" fill="url(#soltrace-mark)" fillOpacity="0.16" stroke="url(#soltrace-mark)" strokeWidth="1.2" strokeLinejoin="round" />
    <circle cx="16" cy="15.4" r="1.9" fill="#14E8B5" />
  </svg>;
}