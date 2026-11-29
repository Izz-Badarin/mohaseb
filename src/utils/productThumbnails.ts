// Clean local SVG thumbnail generators for seeded solar/wind/electrical products

function svgToDataUri(svg: string): string {
  const cleaned = svg.trim().replace(/\s+/g, ' ');
  return `data:image/svg+xml;utf8,${encodeURIComponent(cleaned)}`;
}

export function getCategoryFallbackImage(category: string, label?: string): string {
  const title = (label || category).slice(0, 18);
  switch (category) {
    case 'panels':
      return svgToDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
          <defs>
            <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#0f172a"/>
              <stop offset="100%" stop-color="#1e293b"/>
            </linearGradient>
            <linearGradient id="cell" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#0ea5e9"/>
              <stop offset="100%" stop-color="#1d4ed8"/>
            </linearGradient>
          </defs>
          <rect width="240" height="180" rx="16" fill="url(#bg)"/>
          <polygon points="58,34 182,34 202,144 38,144" fill="#cbd5e1" stroke="#f8fafc" stroke-width="3"/>
          <polygon points="64,40 176,40 194,138 46,138" fill="url(#cell)"/>
          <g stroke="#93c5fd" stroke-width="1.2" opacity="0.75">
            <line x1="92" y1="40" x2="83" y2="138"/>
            <line x1="120" y1="40" x2="120" y2="138"/>
            <line x1="148" y1="40" x2="157" y2="138"/>
            <line x1="58" y1="64" x2="182" y2="64"/>
            <line x1="53" y1="89" x2="187" y2="89"/>
            <line x1="49" y1="114" x2="191" y2="114"/>
          </g>
          <circle cx="198" cy="34" r="14" fill="#f59e0b" opacity="0.9"/>
          <text x="120" y="168" fill="#fbbf24" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${title}</text>
        </svg>
      `);
    case 'inverters':
      return svgToDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
          <rect width="240" height="180" rx="16" fill="#0f172a"/>
          <rect x="66" y="22" width="108" height="122" rx="12" fill="#e2e8f0" stroke="#94a3b8" stroke-width="3"/>
          <rect x="78" y="34" width="84" height="36" rx="6" fill="#06294e"/>
          <rect x="86" y="42" width="44" height="20" rx="3" fill="#0ea5e9" opacity="0.9"/>
          <circle cx="146" cy="52" r="5" fill="#10b981"/>
          <path d="M98 92 L120 92 L112 106 L128 106 L104 126 L112 110 L96 110 Z" fill="#f37021"/>
          <g fill="#475569">
            <rect x="76" y="144" width="12" height="10" rx="2"/>
            <rect x="96" y="144" width="12" height="10" rx="2"/>
            <rect x="132" y="144" width="12" height="10" rx="2"/>
            <rect x="152" y="144" width="12" height="10" rx="2"/>
          </g>
          <text x="120" y="170" fill="#fbbf24" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${title}</text>
        </svg>
      `);
    case 'batteries':
      return svgToDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
          <rect width="240" height="180" rx="16" fill="#0f172a"/>
          <rect x="54" y="32" width="132" height="108" rx="10" fill="#1e293b" stroke="#64748b" stroke-width="3"/>
          <rect x="72" y="22" width="22" height="10" rx="3" fill="#ef4444"/>
          <rect x="146" y="22" width="22" height="10" rx="3" fill="#38bdf8"/>
          <rect x="70" y="50" width="100" height="22" rx="4" fill="#0f172a" stroke="#334155"/>
          <rect x="76" y="55" width="76" height="12" rx="2" fill="#10b981"/>
          <rect x="70" y="84" width="100" height="40" rx="6" fill="#020617" stroke="#334155"/>
          <text x="120" y="109" fill="#34d399" font-family="monospace" font-size="14" font-weight="bold" text-anchor="middle">LiFePO4</text>
          <text x="120" y="166" fill="#fbbf24" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${title}</text>
        </svg>
      `);
    case 'wind':
      return svgToDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
          <rect width="240" height="180" rx="16" fill="#0f172a"/>
          <line x1="120" y1="68" x2="120" y2="146" stroke="#cbd5e1" stroke-width="6" stroke-linecap="round"/>
          <rect x="96" y="144" width="48" height="8" rx="4" fill="#64748b"/>
          <ellipse cx="120" cy="64" rx="8" ry="8" fill="#f59e0b"/>
          <path d="M120 64 C112 36, 118 20, 126 18 C128 36, 126 52, 120 64 Z" fill="#e2e8f0"/>
          <path d="M120 64 C146 72, 162 84, 158 94 C142 86, 130 74, 120 64 Z" fill="#cbd5e1"/>
          <path d="M120 64 C94 72, 78 84, 82 94 C98 86, 110 74, 120 64 Z" fill="#94a3b8"/>
          <path d="M38 48 Q58 40 78 48" stroke="#38bdf8" stroke-width="2" fill="none"/>
          <path d="M32 62 Q54 54 74 62" stroke="#38bdf8" stroke-width="2" fill="none" opacity="0.6"/>
          <text x="120" y="168" fill="#fbbf24" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${title}</text>
        </svg>
      `);
    case 'breakers':
      return svgToDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
          <rect width="240" height="180" rx="16" fill="#0f172a"/>
          <rect x="64" y="28" width="112" height="114" rx="8" fill="#f1f5f9" stroke="#94a3b8" stroke-width="3"/>
          <line x1="120" y1="28" x2="120" y2="142" stroke="#cbd5e1" stroke-width="2"/>
          <rect x="78" y="64" width="84" height="32" rx="4" fill="#334155"/>
          <rect x="88" y="72" width="24" height="16" rx="3" fill="#ef4444"/>
          <rect x="128" y="72" width="24" height="16" rx="3" fill="#ef4444"/>
          <circle cx="92" cy="44" r="5" fill="#475569"/>
          <circle cx="148" cy="44" r="5" fill="#475569"/>
          <circle cx="92" cy="126" r="5" fill="#475569"/>
          <circle cx="148" cy="126" r="5" fill="#475569"/>
          <text x="120" y="166" fill="#fbbf24" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${title}</text>
        </svg>
      `);
    case 'cables':
      return svgToDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
          <rect width="240" height="180" rx="16" fill="#0f172a"/>
          <circle cx="105" cy="84" r="46" fill="none" stroke="#dc2626" stroke-width="10"/>
          <circle cx="105" cy="84" r="32" fill="none" stroke="#ef4444" stroke-width="6" opacity="0.8"/>
          <circle cx="135" cy="84" r="46" fill="none" stroke="#1e293b" stroke-width="10"/>
          <circle cx="135" cy="84" r="32" fill="none" stroke="#475569" stroke-width="6"/>
          <rect x="150" y="118" width="44" height="12" rx="4" fill="#b45309"/>
          <text x="120" y="166" fill="#fbbf24" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${title}</text>
        </svg>
      `);
    case 'mounting':
      return svgToDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
          <rect width="240" height="180" rx="16" fill="#0f172a"/>
          <line x1="40" y1="126" x2="200" y2="126" stroke="#94a3b8" stroke-width="8" stroke-linecap="round"/>
          <line x1="56" y1="126" x2="188" y2="54" stroke="#cbd5e1" stroke-width="8" stroke-linecap="round"/>
          <line x1="78" y1="126" x2="78" y2="112" stroke="#64748b" stroke-width="6"/>
          <line x1="168" y1="126" x2="168" y2="66" stroke="#64748b" stroke-width="6"/>
          <rect x="94" y="88" width="18" height="14" rx="2" fill="#f59e0b"/>
          <rect x="148" y="58" width="18" height="14" rx="2" fill="#f59e0b"/>
          <text x="120" y="166" fill="#fbbf24" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${title}</text>
        </svg>
      `);
    default:
      return svgToDataUri(`
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180">
          <rect width="240" height="180" rx="16" fill="#0f172a"/>
          <rect x="64" y="42" width="112" height="86" rx="12" fill="#1e293b" stroke="#f59e0b" stroke-width="3"/>
          <circle cx="120" cy="85" r="22" fill="#f59e0b" opacity="0.2" stroke="#fbbf24" stroke-width="2"/>
          <path d="M114 75 L126 85 L114 95 Z" fill="#fbbf24"/>
          <text x="120" y="162" fill="#fbbf24" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">${title}</text>
        </svg>
      `);
  }
}
