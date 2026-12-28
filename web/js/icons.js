// Satır içi SVG ikonlar (24×24, çizgi). currentColor ile renklenir.
const P = {
  coin: '<circle cx="12" cy="12" r="9.6"/><path d="M8 7.5h5.4a2.25 2.25 0 0 1 0 4.5H9.8h4a2.25 2.25 0 0 1 0 4.5H8m1.8-9v9m1.4-11V7m2.3-1.5V7m-2.3 10v1.5m2.3-1.5v1.5"/>',
  star: '<path d="m12 2.8 2.92 5.96 6.58.96-4.75 4.62 1.12 6.53L12 17.78l-5.87 3.09 1.12-6.53L2.5 9.72l6.58-.96Z"/>',
  receipt: '<path d="M5 21V3l3 1.7L12 3l4 1.7L19 3v18l-3-1.7L12 21l-4-1.7ZM9 9h6m-6 4h4"/>',
  slidersH:
    '<path d="M3 6h6m4 0h8M3 18h11m4 0h3"/><circle cx="11" cy="6" r="2"/><circle cx="16" cy="18" r="2"/>',
  buyAsset: '<path d="M5 3v10m-3-3 3 3 3-3M4 20l5-5 3 2 9-9m-5 0h5v5"/>',
  sellAsset: '<path d="M5 13V3L2 6m3-3 3 3M4 20l5-5 3 2 9-9m-5 0h5v5"/>',
  exchange:
    '<path d="m2 8 10-5 10 5H2ZM5 11v6m4.7-6v6m4.6-6v6m4.7-6v6M3 20h18"/><circle cx="12" cy="6" r=".5"/>',
  bullion: '<path d="M9 5h6l2 6H7l2-6ZM4 13h6l2 6H2l2-6Zm10 0h6l2 6H12l2-6Z"/>',
  currency:
    '<path d="M4 10a8.5 8.5 0 0 1 14-4l2 2m0-5v5h-5m5 6a8.5 8.5 0 0 1-14 4l-2-2m0 5v-5h5"/><path d="M14 9.5h-3a1.3 1.3 0 0 0 0 2.6h2a1.3 1.3 0 0 1 0 2.6h-3m2 0V16m0-8v1.5"/>',
  invest: '<path d="M3 4v16h18M7 14l4-5 3.5 3L21 5M15.5 5H21v5.5"/>',
  shirt: '<path d="m8.5 3-6 3.5 2 5L7 10v10.5h10V10l2.5 1.5 2-5-6-3.5a3.5 3.5 0 0 1-7 0Z"/>',
  coat: '<path d="m9.5 3-4.4 2.6L2 17.5l3.4.9L8 10l-1 11h10l-1-11 2.6 8.4 3.4-.9-3.1-11.9L14.5 3h-5ZM9.5 3 12 8l2.5-5M12 8v13M8.3 16l1.4-1.4m6 1.4-1.4-1.4"/>',
  shoe: '<path d="M3 8.5 7 7l3.4 3.2 2.4-1.6 3.4 4.1 4.3 1.5A2.3 2.3 0 0 1 22 16.4V19H2v-4.2L3 8.5Z"/><path d="M2 16h19m-7.2-5.6-1.7 1.4m3.7 1-1.6 1.3M3 11l3 1.2L8 16"/>',
  parking:
    '<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M9.5 17V7.2h3.6a3.1 3.1 0 1 1 0 6.2H9.5"/>',
  stall:
    '<path d="M3 9 5 3.5h14L21 9M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0M9 9l.8-5.5M15 9l-.8-5.5M5 12v8.5h14V12M5 16h14M8 16v-1.5m3 1.5v-1.5"/>',
  fuel: '<path d="M3 21h12M5 21V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16M5 10h9m0 3h1.5A1.5 1.5 0 0 1 17 14.5v2.8a2 2 0 0 0 4 0V9l-4-4m2 2v2a1 1 0 0 0 1 1h1"/>',
  bus: '<rect x="4" y="3" width="16" height="16" rx="4"/><path d="M4 7h16M4 13h16M8 16h.1m7.8 0h.1M7 19v2m10-2v2"/>',
  alert: '<path d="M12 5.5v8M12 18.2v.1"/>',
  info: '<circle cx="12" cy="12" r="9.25"/><path d="M11.5 11h.5v5M12 7.7v.1"/>',
  crop: '<path d="M7 3v12.5A1.5 1.5 0 0 0 8.5 17H21"/><path d="M3 7h12.5A1.5 1.5 0 0 1 17 8.5V21"/>',
  rotate: '<path d="M20 11.5A8 8 0 1 1 17.7 6L20 8.3"/><path d="M20 3.5v4.8h-4.8"/>',
  scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M8.5 9h7M8.5 12h7M8.5 15h4.5"/>',
  frame:
    '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16M4 15h16M9 4v16M15 4v16" opacity=".35"/>',

  tag: '<path d="M3 4.5A1.5 1.5 0 0 1 4.5 3H12l9 9-9 9-9-9Z"/><circle cx="8" cy="8" r="1.3"/>',
  untagged:
    '<path d="M12 3h1l8 8-9.5 10L3 12.5V4.8A1.8 1.8 0 0 1 4.8 3H7" stroke-dasharray="3 3"/><circle cx="8" cy="8" r="1"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M3 14.5h18M10 9v11"/>',
  report: '<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 16v-3m4 3v-5m4 5v-2"/>',
  calendarRange:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18M7 15h10m-10-1v2m10-2v2"/>',
  voiceWave: '<path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4"/>',
  sortAsc: '<path d="M7 20V4m-4 4 4-4 4 4m2 0h3m-3 5h5m-5 5h8"/>',
  sortDesc: '<path d="M7 4v16m-4-4 4 4 4-4m2-10h8m-8 5h5m-5 5h3"/>',
  shop: '<path d="M4 11v9h16v-9M5 4h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0Zm4 16v-5h6v5"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  wallet:
    '<path d="m17 5-.4-1.4a1 1 0 0 0-1.2-.7L5 5.7a2 2 0 0 0-1.5 2V18A2.5 2.5 0 0 0 6 20.5h12a2.5 2.5 0 0 0 2.5-2.5v-8A2.5 2.5 0 0 0 18 7.5H7M20.5 12H17a2 2 0 0 0 0 4h3.5"/>',
  sliders:
    '<path d="M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>',
  search: '<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
  plotring:
    '<circle cx="12" cy="12" r="8" stroke-width="4" stroke-dasharray="10 3 17 3 14 4" stroke-linecap="butt"/>',
  plotpie:
    '<path d="M10 3a9 9 0 1 0 11 11H10Z"/><path d="M14 2v8h8a9 9 0 0 0-8-8Z" fill="currentColor"/>',
  plotbar: '<path d="M4 5h10M4 12h16M4 19h7" stroke-width="3.4"/>',
  plotcolumn: '<path d="M5 19V9m7 10V4m7 15v-7" stroke-width="3.5"/>',
  plotline: '<path d="M2 17l7-8 5 5 7-9M15 5h6v6"/>',
  charity:
    '<path d="M3 13h3l2-2h4.6a2 2 0 0 1 0 4H10m4 0 5-2.5c2-.8 3 1.5 1.5 2.7L13 20H9l-3-2H3zm3 0v5M14 9S8.5 6 10 3.5Q11.5 1 14 3.6 16.5 1 18 3.5 19.5 6 14 9Z"/>',
  mosque:
    '<path d="M2 21h20M4 21V10m-1 0h2L4 6zm16 11V10m-1 0h2l-1-4zM7 21v-8h10v8M8 13c-2-4 2-5 4-8 2 3 6 4 4 8m-6 8v-3a2 2 0 1 1 4 0v3M12 5V3"/>',
  bag: '<path d="M5 8h14l1 12H4zM9 11V6a3 3 0 0 1 6 0v5"/>',
  coffee:
    '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zm13 1h2a2.5 2.5 0 0 1 0 5h-2M7 3v2m4-2v2m4-2v2M3 21h16"/>',
  income: '<path d="M12 3v10m-4-4 4 4 4-4M4 11v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/>',
  debt: '<path d="M3 5h12v4M3 5v14h11M3 9h18v10H3M21 12h-5a2 2 0 0 0 0 4h5M12 2l-3 3 3 3"/>',
  loan: '<path d="M3 8h17m-4-4 4 4-4 4M21 16H4m4-4-4 4 4 4"/>',
  plan: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/><circle cx="8.5" cy="14.5" r="1" fill="currentColor" stroke="none"/><circle cx="12" cy="14.5" r="1" fill="currentColor" stroke="none"/>',
  notes:
    '<path d="M6 3.5h9l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1-1.5Z"/><path d="M14.5 3.5V8H19M8.5 12.5h7M8.5 16h5"/>',
  review: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  settings:
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  phone:
    '<path d="M5.2 3.5h3.1l1.9 4.8-2.4 1.5a11.5 11.5 0 0 0 6.4 6.4l1.5-2.4 4.8 1.9v3.1a2 2 0 0 1-2.2 2A17 17 0 0 1 3.2 5.7a2 2 0 0 1 2-2.2Z"/>',
  users:
    '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18.5 14.2A6.5 6.5 0 0 1 21.5 20"/>',
  run: '<circle cx="14.5" cy="4.5" r="2"/><path d="M7 20.5l3.2-5.2 3 2.2v3.5M5.5 11.5l3.5-3.2 4.2 1.2 2 3.2 3.3.8M10.2 15.3l2.2-6"/>',
  pill: '<path d="M10.5 3.5a5 5 0 0 1 7 7l-7 7a5 5 0 0 1-7-7l7-7Z"/><path d="m7 7 7 7"/>',
  heart:
    '<path d="M12 20.5s-7.5-4.6-7.5-10.4A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.7c0 5.8-7.5 10.4-7.5 10.4Z"/><path d="M7.5 12.5h2.2l1.2-2.2 2.2 4.4 1.2-2.2h2.2"/>',
  card: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/>',
  cake: '<path d="M4 21h16M5.5 21v-6.5A2.5 2.5 0 0 1 8 12h8a2.5 2.5 0 0 1 2.5 2.5V21M5.5 16.5c1.5 1 3.2 1 4.6 0s3.2-1 4.6 0 3.2 1 4.6 0M12 12V8.5"/><path d="M12 3.5c1 1.2 1.2 2.3 0 3.2-1.2-.9-1-2 0-3.2Z"/>',
  book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5v-15Z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3M9 7.5h6"/>',
  cart: '<circle cx="9.5" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/><path d="M3 4h2.4l2.3 11.5h10.6l2.2-8.5H6.4"/>',
  food: '<path d="M6.5 3v7a2 2 0 0 0 4 0V3M8.5 10v11M16.5 21V3c-2.2 1-3.5 4-3.5 7.5h3.5"/>',
  drop: '<path d="M12 3.2s6.2 6.6 6.2 11.2a6.2 6.2 0 0 1-12.4 0C5.8 9.8 12 3.2 12 3.2Z"/>',
  moon: '<path d="M20 14.6A8.2 8.2 0 1 1 9.4 4a6.6 6.6 0 0 0 10.6 10.6Z"/>',
  plane:
    '<path d="M21 16v-1.6l-8-5V4.5a1.5 1.5 0 0 0-3 0v4.9l-8 5V16l8-2.4v4.6L8 19.8V21l3.5-1 3.5 1v-1.2l-2-1.6v-4.6l8 2.4Z"/>',
  car: '<path d="M4.5 16.5v-5l2.2-5h10.6l2.2 5v5M3.5 11.5h17M4.5 16.5h15v2.5H17v-2.5M7 19H4.5v-2.5"/><circle cx="7.8" cy="14" r=".9" fill="currentColor" stroke="none"/><circle cx="16.2" cy="14" r=".9" fill="currentColor" stroke="none"/>',
  work: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.2A2.2 2.2 0 0 1 11.2 3h1.6A2.2 2.2 0 0 1 15 5.2V7M3 12.5h18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
  film: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7.5 4v16M16.5 4v16M3 9h4.5M3 15h4.5M16.5 9H21M16.5 15H21"/>',
  paw: '<circle cx="6.8" cy="10.2" r="1.7"/><circle cx="10.6" cy="6.6" r="1.7"/><circle cx="15.2" cy="6.8" r="1.7"/><circle cx="18" cy="10.8" r="1.7"/><path d="M12.2 12.2c-3 0-5.6 4-5 6.1.5 1.8 3 1.3 5 1.3s4.6.5 5-1.3c.6-2.1-2-6.1-5-6.1Z"/>',
  leaf: '<path d="M5 20c0-9.5 6-15 15.5-15 0 9.5-5.5 15.5-15 15.5"/><path d="M5 20c3-4.5 6.5-7 10.5-8.5"/>',
  gift: '<rect x="3.5" y="9" width="17" height="11.5" rx="2"/><path d="M3 9h18M12 9v11.5M12 9C10.5 5 6.5 4.8 6.5 7.2 6.5 8.6 9 9 12 9Zm0 0c1.5-4 5.5-4.2 5.5-1.8C17.5 8.6 15 9 12 9Z"/>',
  bolt: '<path d="M13.2 2.8 4.8 13.5h6L10 21.2l9.2-11.4h-6.3l.3-7Z"/>',
  flame:
    '<path d="M12 21c-4 0-6.8-2.8-6.8-6.7 0-3 1.7-4.8 3.2-6.8.5 1.6 1.2 2.6 2.3 3.2C10.3 7.6 11 4.8 13.5 3c.2 4.3 5.3 5.7 5.3 11.3 0 3.9-2.8 6.7-6.8 6.7Z"/>',
  wifi: '<path d="M3 9.5a13 13 0 0 1 18 0M6.3 13a8.2 8.2 0 0 1 11.4 0M9.6 16.4a3.5 3.5 0 0 1 4.8 0"/><circle cx="12" cy="19.4" r="1" fill="currentColor" stroke="none"/>',
  mobile: '<rect x="6.5" y="2.8" width="11" height="18.4" rx="2.8"/><path d="M10.5 18h3"/>',
  home: '<path d="M3.5 11 12 3.8l8.5 7.2M5.8 9.3v11h12.4v-11M10 20.3v-5.5h4v5.5"/>',
  tv: '<rect x="3" y="5" width="18" height="13" rx="3"/><path d="M8.5 21h7M10.2 9v5.4l4.6-2.7-4.6-2.7Z"/>',
  music:
    '<path d="M9 17.5V6l11-2.5V15"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="15" r="2.5"/>',
  cloud: '<path d="M7.2 18.5h10.3a4 4 0 0 0 .7-7.94 6 6 0 0 0-11.5-1.1A4.6 4.6 0 0 0 7.2 18.5Z"/>',
  game: '<rect x="2.5" y="7" width="19" height="11" rx="5.5"/><path d="M7.5 10.5v4M5.5 12.5h4"/><circle cx="15.5" cy="11.3" r="1" fill="currentColor" stroke="none"/><circle cx="17.7" cy="13.7" r="1" fill="currentColor" stroke="none"/>',
  shield:
    '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6L12 3Z"/><path d="m8.8 12.2 2.2 2.2 4.2-4.4"/>',
  sub: '<rect x="3.5" y="4.5" width="17" height="15" rx="3.5"/><path d="M15.6 10A4 4 0 0 0 8.2 11M8.4 14a4 4 0 0 0 7.4-1M15.8 7.8V10h-2.2M8.2 16.2V14h2.2"/>',
  bill: '<path d="M5.5 3.5h13v17.3l-2.2-1.6-2.1 1.6-2.2-1.6-2.2 1.6-2.1-1.6-2.2 1.6V3.5ZM9 8h6M9 12h6M9 15.5h3"/>',
  dot: '<circle cx="12" cy="12" r="3.2"/>',
  palette:
    '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.3 0 1.8-.9 1.5-1.9-.4-1.2.5-2.3 1.7-2.3h2.1A3.2 3.2 0 0 0 20.5 13 8.5 8.5 0 0 0 12 3.5Z"/><circle cx="7.8" cy="11.5" r="1" fill="currentColor" stroke="none"/><circle cx="10.5" cy="7.6" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="8" r="1" fill="currentColor" stroke="none"/>',
  minus: '<path d="M5 12h14"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:
    '<path d="M3 3l18 18M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.7M6.4 6.5C3.9 8.2 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.4-1.1M9.9 10a3 3 0 0 0 4.1 4.1"/>',
  camera:
    '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.8l1.5-2h4.4l1.5 2h1.8A2.5 2.5 0 0 1 20 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-9Z"/><circle cx="12" cy="12.5" r="3.5"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16ZM10 20.5a2 2 0 0 0 4 0"/>',
  again:
    '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 3.5v4h-4"/><path d="M12 8.5V12l2.5 1.5"/>',
  repeat:
    '<path d="M17 2.5 20.5 6 17 9.5"/><path d="M3.5 11.5V10a4 4 0 0 1 4-4h13M7 21.5 3.5 18 7 14.5"/><path d="M20.5 12.5V14a4 4 0 0 1-4 4h-13"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  chevL: '<path d="m14.5 5-7 7 7 7"/>',
  chevR: '<path d="m9.5 5 7 7-7 7"/>',
  chevD: '<path d="m6 9.5 6 6 6-6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  trash:
    '<path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 12a2 2 0 0 0 2 1.9h7a2 2 0 0 0 2-1.9l1-12M9 7V4.5h6V7"/>',
  send: '<path d="M21 3 10.5 13.5M21 3l-6.5 18-4-7.5L3 9.5 21 3Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  inbox:
    '<path d="M3.5 13.5 6 5h12l2.5 8.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19v-5.5Z"/><path d="M3.5 13.5H8l1.5 2.5h5l1.5-2.5h4.5"/>',
  sparkle:
    '<path d="M12 3.5 13.8 9l5.7 1.5-5.7 1.6L12 17.5l-1.8-5.4-5.7-1.6L10.2 9 12 3.5ZM19 16l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2Z"/>',
  widget:
    '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><path d="M17 14v6M14 17h6"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  share:
    '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 5 21h14a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 19 11h-1"/>',
  move: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  skip: '<path d="M5 5l9 7-9 7V5ZM18 5v14"/>',
  tg: '<path d="M21.5 4.2 2.9 11.3c-1 .4-1 1 0 1.3l4.7 1.5 1.8 5.6c.2.6.4.8.9.8.4 0 .6-.2.9-.5l2.3-2.2 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.5c.3-1.3-.5-1.8-1.5-1.3Z" fill="currentColor" stroke="none"/>',
};
export const icon = (name, cls = '') =>
  `<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ''}</svg>`;

export const sinpasLogo = (size = '') =>
  `<span class="yts-logo ${size}"><img src="./icons/sinpas-yts.png" alt="Sinpaş Yapı Tasarruf Sandığı" width="222" height="71"></span>`;
