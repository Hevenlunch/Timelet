const paths = {
  moon: '<path d="M20.7 15.1A9.1 9.1 0 0 1 8.9 3.3 9 9 0 1 0 20.7 15.1Z"/>',
  leaf: '<path d="M20 4c-6.5 0-13 1.1-15 6.5-1.4 3.6.3 6.6 3 7.2C14 19 19.5 13.5 20 4Z"/><path d="M4 21c2-6 7.5-9 11.5-12"/>',
  book: '<path d="M12 6.5C9.5 4 6.5 4 3 4.8v14c3.4-.8 6.4-.6 9 1.7 2.6-2.3 5.6-2.5 9-1.7v-14c-3.5-.8-6.5-.8-9 1.7Z"/><path d="M12 6.5v14"/>',
  camera: '<path d="M4 6.5h3.4l1.5-2h6.2l1.5 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13.5" r="4"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9" r="1.4"/><path d="m3 16 4-3.3 3.2 2.8 4.5-5 6.3 6"/>',
  user: '<circle cx="12" cy="7.2" r="3.5"/><path d="M4.5 21v-1.5c0-3.8 3.4-6 7.5-6s7.5 2.2 7.5 6V21Z"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.4"/><path d="m16 16 4 4"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  flower: '<path d="M12 7c-2-8-10-3-6 2-7-1-7 8 0 7-3 6 5 9 6 2 1 7 9 4 6-2 7 1 7-8 0-7 4-5-4-10-6-2Z"/><circle cx="12" cy="12" r="2.5"/>',
  tree: '<path d="M12 2 6 9h3l-5 6h4l-4 4h16l-4-4h4l-5-6h3l-6-7ZM12 19v3"/>',
  paw: '<path d="M5.5 17.5c0-2.4 2.9-5.4 6.5-5.4s6.5 3 6.5 5.4c0 2.1-1.9 2.8-3.6 2.3-2.4-.7-3.4-.7-5.8 0-1.7.5-3.6-.2-3.6-2.3Z"/><ellipse cx="4.9" cy="9.4" rx="1.7" ry="2.2" transform="rotate(-25 5 9)"/><ellipse cx="9.1" cy="5.9" rx="1.6" ry="2.4"/><ellipse cx="14.9" cy="5.9" rx="1.6" ry="2.4"/><ellipse cx="19.1" cy="9.4" rx="1.7" ry="2.2" transform="rotate(25 19 9)"/>',
  bird: '<path d="M3 16.5 6 13l2-4c1.3-2.7 4-3 6-2.1 1.3-4.8 6.3-4.3 6.3-.1l2 1.2-2.7 1C18 15 13 18 8 17.5l-5 2 2-3-2 .1Z"/><path d="M10 17.5 8 21m6-4 1 3m3.2-14v.1"/>',
  mountain: '<path d="m2 19 6.5-11 4 6L16 5l6 14ZM6.2 12l2.2 1.5 2-1.2M14.3 9l2 2 2-1.8"/>',
  tiles: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  pin: '<path d="M19 10c0 5.2-7 10.5-7 10.5S5 15.2 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5l3.5 2"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M7 3v4m10-4v4M3.5 10h17"/>',
  filter: '<path d="M3 4h18l-7 8v6.5l-4 2V12L3 4Z"/>',
  more: '<circle cx="5" cy="12" r=".9"/><circle cx="12" cy="12" r=".9"/><circle cx="19" cy="12" r=".9"/>',
  edit: '<path d="m15 4 5 5M4 20l5.3-1.4L21 7a1.4 1.4 0 0 0 0-2l-2-2a1.4 1.4 0 0 0-2 0L5.4 14.7 4 20Z"/>',
  stack: '<path d="m12 3 9 5-9 5-9-5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  note: '<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h4"/>',
  share: '<path d="M12 15V3m-4 4 4-4 4 4M7 10H4v11h16V10h-3"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M3 15v6h18v-6"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M3 15v6h18v-6"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  plus: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8m-4-4v8"/>',
  rotate: '<path d="M4 8a8.5 8.5 0 0 1 14.2-2L21 9m0-5v5h-5M20 16a8.5 8.5 0 0 1-14.2 2L3 15m0 5v-5h5"/>',
  flash: '<path d="m13 2-9 12h7l-1 8 9-12h-7l1-8Z"/>',
  scan: '<path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3m0 8v3a2 2 0 0 1-2 2h-3m-8 0H5a2 2 0 0 1-2-2v-3M7 12h10"/>',
  cloud: '<path d="M6 19a4 4 0 1 1 .8-7.9 5.5 5.5 0 0 1 10.8-1.4A4.7 4.7 0 0 1 18 19Z"/>',
  shield: '<path d="m12 2 8 3v6c0 5-3.7 8-8 11-4.3-3-8-6-8-11V5l8-3Z"/><path d="m8 12 3 3 5-6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  bell: '<path d="M5 10a7 7 0 0 1 14 0v4l2 3H3l2-3Zm4 10a3 3 0 0 0 6 0"/>',
  sparkle: '<path d="M12 2c0 5.5 4.5 10 10 10-5.5 0-10 4.5-10 10 0-5.5-4.5-10-10-10 5.5 0 10-4.5 10-10ZM20 2v4m-2-2h4"/>',
  bulb: '<path d="M8 18c0-3-3-4-3-8a7 7 0 1 1 14 0c0 4-3 5-3 8Zm1 4h6"/>',
  trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7"/>',
  heart: '<path d="M12 20S2.5 14.1 2.5 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9.5 1.5C21.5 14.1 12 20 12 20Z"/>',
  list: '<path d="M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5"/>',
  expand: '<path d="M8 3H3v5m13-5h5v5m0 8v5h-5m-8 0H3v-5"/>',
  sliders: '<path d="M3 6h18M3 12h18M3 18h18"/><circle cx="8" cy="6" r="2" fill="var(--paper,white)"/><circle cx="16" cy="12" r="2" fill="var(--paper,white)"/><circle cx="9" cy="18" r="2" fill="var(--paper,white)"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>',
};
export function icon(name, size = 22) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.72" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.leaf}</svg>`;
}
const illustrations = {
  flower: '<path d="M29 46c-1-14 0-21 6-31" fill="none" stroke="#668340" stroke-width="3"/><path d="M29 42C14 43 9 37 7 30c10-1 18 2 22 12" fill="#779d55"/><path d="M29 36c5-9 10-12 17-11-1 7-7 12-17 11" fill="#a6bc70"/><path d="M24 25C11 23 10 13 17 11c0-9 11-11 15-4 7-7 17-1 15 7 9 2 6 15-4 17-8 4-15 1-19-6" fill="#ee9c9e"/><path d="M22 21c-5-7 2-14 8-8 4-5 11-3 12 3 1 8-11 15-20 5" fill="#fac0ba"/><circle cx="32" cy="20" r="4" fill="#f7d592"/>',
  tree: '<path d="M26 42h15l-4-4V26h-7v12Z" fill="#9e7854"/><path d="M33 5c7 0 11 5 10 10 7-1 14 6 10 13-2 6-10 8-17 4-6 4-16 4-19-3-10-2-10-15 0-17 2-8 10-10 16-7Z" fill="#85a85c"/><path d="M25 7c-6 3-7 8-5 13-6 0-8 5-6 9-8-3-8-13 3-17 1-4 4-6 8-5Z" fill="#b4c77c"/><path d="m33 35 0-10m0 5 8-6m-8 9-8-5" stroke="#6c8a44" stroke-width="2" fill="none"/>',
  cat: '<path d="M14 21 13 6c3-4 12 3 16 7 4-1 7-1 11 0 6-6 12-9 14-7l-1 15c2 4 3 8 3 11 0 11-10 16-23 16S9 42 9 32c0-4 2-8 5-11Z" fill="#e8ac72"/><path d="m17 19-1-9 9 7m20 0 7-7-2 9" fill="#e48c81"/><path d="M16 34c4-8 16-8 18 1 3-8 13-7 17 0 0 8-8 12-18 12s-17-5-17-13Z" fill="#f7dfb7"/><path d="M23 28h1m19 0h1m-11 7h2m-1 0-2 3-3 1m5-4 2 3 3 1" stroke="#644330" stroke-width="2" stroke-linecap="round" fill="none"/><path d="m29 16 2 7m6-8-2 8" stroke="#bf8152" stroke-width="2"/>',
  bird: '<path d="m20 37-13 6 7-12 9-8" fill="#9e895e"/><path d="M17 32c2-13 12-14 19-17 3-12 18-11 20-1 6 2 7 4 1 5l-3 1c-1 17-15 23-28 20Z" fill="#d4b87e"/><path d="M36 15c3-12 16-11 19-4-5 0-7 5-11 7Z" fill="#7c7763"/><path d="M17 34c3-11 11-17 25-15-4 10-11 14-25 15" fill="#969679"/><circle cx="50" cy="14" r="1.9" fill="#302d22"/><path d="m30 39-3 8m11-8 3 8" stroke="#a68443" stroke-width="1.7"/>',
  mountain: '<path d="M5 42 21 13c2-4 5-4 7 0l8 14 8-17c2-3 5-3 7 1l12 31Z" fill="#9dbcca"/><path d="m16 22 5-9c2-4 5-4 7 0l6 11-8-4-5 5Zm23-1 5-11c2-3 5-3 7 1l4 10-7-5-5 6Z" fill="#e7eeea"/><path d="M5 42c10-8 20-12 29-10 17-2 22 5 29 10-8 5-48 7-58 0" fill="#98b477"/><path d="M15 43c11-4 21-5 35-5l7 6c-14 3-31 2-42-1" fill="#bacc8c"/>',
  tiles: '<path d="M32 27C9 28 9 10 20 7c9-3 15 5 12 20Zm4 0c-4-15 2-23 12-19 13 4 8 20-12 19Zm-4 4c1 19-13 21-20 13-7-10 3-17 20-13Zm4 0c15-4 24 4 18 14-7 11-22 5-18-14Z" fill="#a5bd6a"/><path d="M34 32c-1 9-5 14-10 17" stroke="#79974d" stroke-width="2" fill="none"/>'
};
export function illustration(name) {
  return `<svg class="category-art" viewBox="4 0 60 52" aria-hidden="true">${illustrations[name] || illustrations.tiles}</svg>`;
}

