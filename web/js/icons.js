// Bespoke single-stroke classical Chinese & Song-cartography vector SVG icon registry.

const FOOD_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M5 19c4.5-4.5 9.5-9.5 14-14"/><path d="M9 15c-2.5-.2-4.2-1.8-4-4.2 2.4-.2 4 1.5 4 4.2Z"/><path d="M12.5 11.5c-2.4-.2-4-1.7-3.8-4 2.3-.2 3.8 1.4 3.8 4Z"/><path d="M12.5 11.5c.2 2.4 1.8 4 4.1 3.8.2-2.3-1.4-3.8-4.1-3.8Z"/><path d="M16 8c.2 2.2 1.6 3.7 3.8 3.5.2-2.1-1.3-3.6-3.8-3.5Z"/><path d="M16 8c-2.2-.2-3.7-1.6-3.5-3.8 2.1-.2 3.6 1.3 3.5 3.8Z"/></svg>`;

const GEAR_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2.5v2.3M12 19.2v2.3M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2.5 12h2.3M19.2 12h2.3M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/><circle cx="12" cy="12" r="6.8"/></svg>`;

// Ancient Chinese square-hole bronze coin (方孔铜钱)
const COIN_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.8"/><circle cx="12" cy="12" r="6.6" stroke-opacity="0.42" stroke-width="1"/><rect x="9.3" y="9.3" width="5.4" height="5.4" rx="0.5"/></svg>`;

// Classical armillary sphere (浑天仪)
const ARMILLARY_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="10.5" r="7"/><ellipse cx="12" cy="10.5" rx="7" ry="2.7" transform="rotate(-24 12 10.5)"/><ellipse cx="12" cy="10.5" rx="2.7" ry="7" transform="rotate(20 12 10.5)"/><circle cx="12" cy="10.5" r="1.2" fill="currentColor"/><path d="M12 17.5v3.2M7.5 21h9"/></svg>`;

// Classical double-eave heritage pavilion (飞檐重阁)
const PAVILION_SVG = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 9.2C8 8.6 10.2 6.8 12 4.2c1.8 2.6 4 4.4 7.5 5"/><path d="M6.2 13.4c2.8-.4 4.3-1.4 5.8-2.9 1.5 1.5 3 2.5 5.8 2.9"/><path d="M7.8 13.4V19M12 13.4V19M16.2 13.4V19"/><path d="M4.5 19.2h15M3.5 21.2h17"/></svg>`;

export const ICONS = {
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/></svg>`,
  advisors: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M3 21h18M4 17h16M6 17V9m4 8V9m4 8V9m4 8V9M2 9l10-6 10 6z"/></svg>`,
  explorer: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="7.5" cy="15.5" r="2"/><circle cx="16.5" cy="7.5" r="2.5"/><circle cx="12" cy="11.5" r="1.5"/><path d="M3 3v18h18"/></svg>`,
  city: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M3 21h18M5 21V11l4-3 4 3v10M13 21V7l4-3 4 3v14"/></svg>`,
  book: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  camera: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
  help: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01"/></svg>`,
  layers: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 12 12 17 22 12"/><polyline points="2 17 12 22 22 17"/></svg>`,

  // 5 National & City Yields
  food: FOOD_SVG,
  production: GEAR_SVG,
  gold: COIN_SVG,
  science: ARMILLARY_SVG,
  culture: PAVILION_SVG,

  // 7 Lens Group & Panel Icons (replace cheap emojis cleanly)
  terrain: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l5.2-7.5 4.1 5.2 3.3-4.6L21 17"/><path d="M2.5 20.2c3-1.1 5.5 1 8.5 0s5-1.1 10.5.2"/></svg>`,
  demo: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="9.5" cy="8" r="3"/><path d="M3.5 19.5c.6-3.2 3.1-5 6-5s5.4 1.8 6 5"/><circle cx="16.8" cy="9.2" r="2.2"/><path d="M16.8 14.5c2.2.2 3.8 1.6 4.2 4.5"/></svg>`,
  econ: COIN_SVG,
  sci: ARMILLARY_SVG,
  land: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18l6-10 4 6.2 2.6-3.8L21 18H3Z"/><path d="M7.2 10.8L9 11.8l1.8-1"/></svg>`,
  clim: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M14 14.8V5.5a2 2 0 1 0-4 0v9.3a3.8 3.8 0 1 0 4 0Z"/><circle cx="12" cy="17.5" r="1.4" fill="currentColor"/><path d="M12 10v6"/></svg>`,
  infra: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M7 20l5-16 5 16M5.5 9.5h13M7 14h10M8.5 19l7-5M15.5 19l-7-5"/></svg>`,
  society: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5a13 13 0 0 1 0 17M12 3.5a13 13 0 0 0 0 17"/></svg>`,
  urban: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18M5 20V9h5v11M10 20V5h5v15M15 20v-8h4v8"/><path d="M7.5 12v.5M7.5 15v.5M12.5 8.5v.5M12.5 11.5v.5M12.5 14.5v.5"/></svg>`,
  compare: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M4 7l4-3 4 3M12 7l4-3 4 3M5 17h4M15 17h4"/><circle cx="7" cy="14" r="2.5"/><circle cx="17" cy="14" r="2.5"/></svg>`,
  up: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`,
  down: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>`,
};
