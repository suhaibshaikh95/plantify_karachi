// Transparent navbar brand emblem (map pin + 5-leaf sprout + pixel burst + perspective grid).
import { useId } from 'react';

export default function BrandEmblem({ className = '' }) {
  const uid = useId().replace(/:/g, '');
  const pinId = `${uid}-pin`;
  const leafId = `${uid}-leaf`;

  return (
    <svg className={className} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={pinId} x1="25%" y1="10%" x2="75%" y2="85%">
          <stop offset="0%" stopColor="#8bb13a" />
          <stop offset="55%" stopColor="#637626" />
          <stop offset="100%" stopColor="#142718" />
        </linearGradient>
        <linearGradient id={leafId} x1="20%" y1="0%" x2="80%" y2="100%">
          <stop offset="0%" stopColor="#cccd53" />
          <stop offset="55%" stopColor="#637626" />
          <stop offset="100%" stopColor="#142718" />
        </linearGradient>
      </defs>

      <g transform="translate(3 2) scale(0.94)">
        <g stroke="none">
          <polygon points="22,74 33,74 28,81 17,81" fill="#8bb13a" />
          <polygon points="35,74 44,74 42,81 31,81" fill="#cccd53" />
          <polygon points="56,74 65,74 69,81 58,81" fill="#637626" />
          <polygon points="67,74 78,74 83,81 72,81" fill="#8bb13a" />

          <polygon points="15,84 26,84 20,93 9,93" fill="#142718" />
          <polygon points="29,84 40,84 37,93 23,93" fill="#637626" />
          <polygon points="43,84 57,84 59,93 41,93" fill="#637626" />
          <polygon points="60,84 71,84 77,93 63,93" fill="#8bb13a" />
          <polygon points="74,84 85,84 91,93 80,93" fill="#cccd53" />
        </g>

        <path
          d="M40.5 76.2 A11.5 5 0 1 0 59.5 76.2"
          fill="none"
          stroke="#142718"
          strokeWidth="3"
          strokeLinecap="round"
        />

        <path
          fillRule="evenodd"
          d="M50 77
             C43 68 25 51 25 38
             A25 25 0 0 1 60.5 15.3
             L58.5 21.4
             A18.6 18.6 0 0 0 31.4 38
             C31.4 47.8 43.2 59.2 50 67.2
             C56.8 59.2 68.6 47.8 68.6 38
             L75 38
             C75 51 57 68 50 77 Z"
          fill={`url(#${pinId})`}
        />

        <g fill={`url(#${leafId})`}>
          <path d="M48.4 66 C48.7 56 49 48 49.4 41 L50.8 41 C51.2 48 51.5 56 51.8 66 Z" />
          <path d="M50 20.5 C43.2 26 42.6 34.5 50 40.8 C57.4 34.5 56.8 26 50 20.5 Z" />
          <path d="M35.5 31.5 C36.5 37.8 41 41.8 48.2 42.8 C47.5 36.2 42.2 31.6 35.5 31.5 Z" />
          <path d="M64.5 31.5 C57.8 31.6 52.5 36.2 51.8 42.8 C59 41.8 63.5 37.8 64.5 31.5 Z" />
          <path d="M38 44.5 C39.2 49.5 43 52.5 48.4 52.5 C47.5 47.8 43.2 44.7 38 44.5 Z" />
          <path d="M62 44.5 C56.8 44.7 52.5 47.8 51.6 52.5 C57 52.5 60.8 49.5 62 44.5 Z" />
        </g>

        <rect x="69.5" y="31.5" width="5.2" height="4.4" rx="0.7" fill="#637626" />
        <rect x="64" y="24.5" width="5" height="5" rx="0.7" fill="#8bb13a" />
        <rect x="71.5" y="23.5" width="4.4" height="4.4" rx="0.7" fill="#cccd53" />
        <rect x="60.5" y="17" width="5.2" height="5.2" rx="0.7" fill="#637626" />
        <rect x="68.5" y="17" width="4.5" height="4.5" rx="0.7" fill="#142718" />
        <rect x="75" y="11.5" width="4.5" height="4.5" rx="0.7" fill="#8bb13a" />
        <rect x="66" y="8.5" width="4.5" height="4.5" rx="0.7" fill="#637626" />
        <rect x="74" y="4.5" width="4.8" height="4.8" rx="0.7" fill="#637626" />
        <rect x="60" y="10" width="4" height="4" rx="0.7" fill="#cccd53" />
        <rect x="66.5" y="3" width="3.8" height="3.8" rx="0.7" fill="#cccd53" />
      </g>
    </svg>
  );
}

