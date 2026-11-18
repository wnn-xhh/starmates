const shapes = {
  dashboard:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  layers:'<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  database:'<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v12c0 4 16 4 16 0v-12M4 11.4c0 4 16 4 16 0"/>',
  monitor:'<rect x="2.5" y="3.5" width="19" height="13.5" rx="2"/><path d="M12 17v3m-4 1h8"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  refresh:'<path d="M20.5 10a8.5 8.5 0 0 0-14.6-4L3.5 8.5M3.5 4v4.5H8m-4.5 5.5A8.5 8.5 0 0 0 18 18l2.5-2.5m0 4.5v-4.5H16"/>',
  chevron:'<path d="m7 10 5 5 5-5"/>',arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',
  cost:'<path d="M20 8H5a2 2 0 0 1 0-4h12v4M3 6v12a2 2 0 0 0 2 2h15V8"/><path d="M20 12h-5v4h5"/>',
  speed:'<path d="M3 17a9 9 0 1 1 18 0M12 14l5-5M5 12h1m12 0h1M12 5v1"/><circle cx="12" cy="15" r="1.4"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  chip:'<rect x="5" y="5" width="14" height="14" rx="3"/><path d="M9 2v3m6-3v3m-6 14v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3"/><rect x="9" y="9" width="6" height="6" rx="1"/>',
  terminal:'<rect x="2.5" y="4" width="19" height="16" rx="2.5"/><path d="m6.5 8 4 4-4 4m6.5 0h4"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/>',
  pulse:'<path d="M2 12h5l3-7 4 14 3-7h5"/>',list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1"/>',
  sliders:'<path d="M3 7h5m4 0h9M3 17h9m4 0h5"/><circle cx="10" cy="7" r="2"/><circle cx="14" cy="17" r="2"/>'
};
export function icon(name){return '<svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(shapes[name]||'')+'</svg>';}
