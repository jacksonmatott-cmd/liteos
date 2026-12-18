const paths={cut:'<path d="m8 8 12 12M8 16 20 4M13 11l7-7"/><circle cx="5" cy="6" r="3"/><circle cx="5" cy="18" r="3"/>',copy:'<rect x="7" y="7" width="14" height="14" rx="2"/><path d="M16 3H3v13"/>',paste:'<path d="M8 5H4v16h16V5h-4"/><rect x="8" y="2" width="8" height="5" rx="1"/>',edit:'<path d="m3 17 13-13 4 4L7 21H3zM13 7l4 4"/>',list:'<path d="M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1"/>',sort:'<path d="M4 5h16M4 12h11M4 19h6"/>',video:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m10 8 6 4-6 4z"/>',litecraft:'<path d="m12 2 10 5v10l-10 5-10-5V7zM2 7l10 5 10-5M12 12v10"/>',tasks:'<path d="M4 20V10h4v10M10 20V4h4v16M16 20v-7h4v7"/>',taskview:'<rect x="2" y="4" width="14" height="13" rx="2"/><path d="M19 8h3v12H8v-1"/>',snap:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M12 3v18M12 12h9"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M7 14h2M13 14h2"/>',pin:'<path d="m14 3 7 7-4 1-4 4-1 4-7-7 4-1 4-4zM4 20l5-5"/>',heroes3:'<path d="M4 3h3v4h3V3h4v4h3V3h3v7l-3 3v6H7v-6l-3-3zM5 21h14M10 19v-4h4v4"/>',
google:'<path d="M20 7a9 9 0 1 0 1 7h-9v-4h10"/>',

apps:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
write:'<path d="M5 3h14v18H5zM8 7h8M8 11h8M8 15h4"/><path d="m14 16 5-5 2 2-5 5-3 1z"/>',
sheets:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
apphost:'<rect x="2" y="3" width="20" height="18" rx="2"/><path d="M2 8h20M6 5.5h.01M9 5.5h.01m-1 7-2 2 2 2m8-4 2 2-2 2"/>',

home:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',
files:'<path d="M3 6h7l2 3h9v11H3z"/><path d="M3 10V5h7l2 3h8"/>',
folder:'<path d="M2 6h8l2 3h10l-2 11H2z"/><path d="M2 9h20"/>',
notes:'<path d="M5 3h14v18H5z"/><path d="M9 8h6M9 12h6M9 16h4"/>',
document:'<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v6h5M9 13h7M9 17h5"/>',
assistant:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z"/><path d="m20 2 .7 2.3L23 5l-2.3.7L20 8l-.7-2.3L17 5l2.3-.7z"/>',
settings:'<path d="m10 3-1 3-3 1-2-1-2 4 2 2v3l-2 2 2 4 3-1 2 1 1 3h5l1-3 3-1 2 1 2-4-2-2v-3l2-2-2-4-3 1-2-1-1-3z" transform="translate(1 -1) scale(.88)"/><circle cx="12" cy="12" r="3.2"/>',
terminal:'<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m6 9 4 3-4 3M13 15h5"/>',
browser:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18"/>',
store:'<path d="M4 8h16l1 13H3z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/><path d="M9 13h6M12 10v6"/>',
security:'<path d="m12 2 9 4v6c0 5-5 9-9 11-4-2-9-6-9-11V6z"/><path d="m8 12 3 3 5-6"/>',
games:'<path d="M7 7h10c3 0 5 6 5 10s-4 3-6-1H8c-2 4-6 5-6 1S4 7 7 7z"/><path d="M7 10v6M4 13h6M16 11h.1M19 14h.1"/>',
paint:'<path d="M12 3C6 3 2 7 2 12s4 9 9 9c3 0 3-2 2-4s1-3 4-2c4 1 5-3 5-5S18 3 12 3z"/><circle cx="7" cy="11" r="1"/><circle cx="11" cy="7" r="1"/><circle cx="16" cy="8" r="1"/>',
photos:'<rect x="2" y="3" width="20" height="18" rx="2"/><circle cx="8" cy="9" r="2"/><path d="m3 19 6-6 4 4 4-7 5 8"/>',
calc:'<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 6h8M8 11h2M14 11h2M8 15h2M14 15h2M8 19h2M14 19h2"/>',
remote:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 22h8M12 17v5M7 8h10M14 5l3 3-3 3"/>',
linux:'<path d="M3 19 12 4l9 15H3m5 0 4-7 4 7"/>',
litevm:'<rect x="3" y="5" width="18" height="13" rx="2"/><path d="M8 21h8M12 18v3M8 9l3 3-3 3m5 0h3"/>',
bin:'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>',
search:'<circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5"/>',
close:'<path d="m6 6 12 12M6 18 18 6"/>',minus:'<path d="M5 12h14"/>',maximize:'<rect x="5" y="5" width="14" height="14"/>',
chevron:'<path d="m9 5 7 7-7 7"/>',back:'<path d="m14 5-7 7 7 7"/>',up:'<path d="m5 14 7-7 7 7"/>',
plus:'<path d="M12 4v16M4 12h16"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
share:'<circle cx="18" cy="4" r="3"/><circle cx="5" cy="12" r="3"/><circle cx="18" cy="20" r="3"/><path d="m8 10 7-4M8 14l7 4"/>',
refresh:'<path d="M20 7a9 9 0 1 0 1 8M20 2v6h-6"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/>',
user:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',users:'<circle cx="9" cy="7" r="3.5"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M17 4a3.5 3.5 0 0 1 0 7M18 14c4 1 4 4 4 7"/>',
check:'<path d="m5 12 4 4L20 5"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/>',alert:'<path d="m12 3 10 18H2z"/><path d="M12 9v5M12 17h.01"/>',
wifi:'<path d="M2 8c6-5 14-5 20 0M5 12c4-4 10-4 14 0M8 16c2-2 6-2 8 0M12 20h.01"/>',volume:'<path d="m3 9 5 0 5-5v16l-5-5H3zM17 8c3 2 3 6 0 8M20 5c5 4 5 10 0 14"/>',bell:'<path d="M5 16V9a7 7 0 0 1 14 0v7l2 3H3zM9 22h6"/>',
moon:'<path d="M20 16A9 9 0 0 1 8 4a9 9 0 1 0 12 12z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
power:'<path d="M12 2v10M6 5a9 9 0 1 0 12 0"/>',send:'<path d="m3 3 19 9-19 9 4-9zM7 12h15"/>',eye:'<path d="M2 12c5-9 15-9 20 0-5 9-15 9-20 0z"/><circle cx="12" cy="12" r="3"/>',save:'<path d="M3 3h15l3 3v15H3zM7 3v6h10V3M7 21v-8h10v8"/>',
code:'<path d="m8 6-6 6 6 6M16 6l6 6-6 6M14 3l-4 18"/>',edit:'<path d="m4 16 13-13 4 4L8 20l-5 1zM14 6l4 4"/>',external:'<path d="M14 3h7v7M21 3l-11 11M11 3H3v18h18v-8"/>',
disk:'<path d="M4 3h16l2 12v6H2v-6zM2 15h20M17 18h1M13 18h1"/>',display:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 22h8M12 17v5"/>',network:'<rect x="8" y="2" width="8" height="6"/><path d="M12 8v7M4 15h16"/><rect x="1" y="15" width="6" height="6"/><rect x="9" y="15" width="6" height="6"/><rect x="17" y="15" width="6" height="6"/>',
accessibility:'<circle cx="12" cy="3" r="2"/><path d="M3 7h18M12 7v8M8 22l4-7 4 7"/>',privacy:'<path d="m12 3 8 3v7c0 4-4 7-8 9-4-2-8-5-8-9V6z"/><rect x="9" y="10" width="6" height="6" rx="1"/>',
copy:'<rect x="7" y="7" width="14" height="14" rx="1"/><path d="M17 7V3H3v14h4"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/>',more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',battery:'<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 10v4M5 10h10v4H5z"/>',logout:'<path d="M9 3H3v18h6M10 12h12m-5-5 5 5-5 5"/>'
};
export function icon(name,cls=''){return `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${paths[name]||paths.document}</svg>`;}
export function tile(name){return `<span class="app-tile ${name}">${icon(name)}</span>`;}
export function mark(){return '<span class="lite-mark" aria-hidden="true"><i></i><i></i><i></i></span>';}

const colorGlyphs={
linux:'<rect x="4" y="4" width="40" height="40" rx="10" fill="#254775"/><path d="M10 34 24 10l14 24H10Z" fill="#b9e8fc"/><path d="m18 34 6-11 7 11" fill="#5489b4"/>',
litevm:'<rect x="4" y="7" width="40" height="29" rx="5" fill="#25416b"/><rect x="7" y="10" width="34" height="22" rx="3" fill="#a6d8fb"/><path d="m13 15 6 6-6 6m10 0h9" fill="none" stroke="#245db0" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M21 36h6v5h8v3H13v-3h8z" fill="#516a90"/>',
folder:'<path fill="#d98900" d="M3 11a4 4 0 0 1 4-4h12l5 5h17a4 4 0 0 1 4 4v22H3z"/><path fill="#ffe199" d="M6 15h36v22H6z"/><path fill="#f7be35" d="M3 20a3 3 0 0 1 3-3h14l4-3h18a3 3 0 0 1 3 3v22a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z"/><path fill="#ffda67" d="M3 21h42v5H3z"/>',
files:'<path fill="#e0a000" d="M4 12h15l5 5h20v23H4z"/><path fill="#75b7e9" d="M7 15h32v22H7z"/><path fill="#fff2c8" d="M7 19h30v18H7z"/><path fill="#ffce51" d="M3 23h17l4-4h21l-3 23H5z"/><path fill="#f4ab23" d="M5 36h37l-1 6H5z"/>',
browser:'<path fill="#0a89df" d="M44 27c0 12-12 20-24 17C7 41 1 30 5 19 10 3 35-1 43 14c-7-5-16-1-17 6 11-1 18 1 18 7z"/><path fill="#28b7bb" d="M5 18C11 0 33 2 42 13c-12-4-26 4-26 14 0 9 15 13 26 6-7 16-33 14-38-2-2-4-1-9 1-13z"/><path fill="#39cc9d" d="M5 19C11 0 34 1 42 13c-10-7-28-1-28 10 0 5 4 8 9 9-11 3-21-1-18-13z"/>',
document:'<path fill="#b7d0e3" d="M11 3h19l9 9v33H11z"/><path fill="#fff" d="M9 2h19l9 9v32H9z"/><path fill="#cedbe4" d="M28 2v10h9z"/><path stroke="#68a2c6" stroke-width="2" d="M15 19h16M15 25h16M15 31h13"/>',
notes:'<path fill="#8ebad5" d="M10 4h26v41H10z"/><path fill="#effaff" d="M7 4h26v38H7z"/><path fill="#38a7d1" d="M6 3h28v7H6z"/><path stroke="#67b3d1" stroke-width="1.5" d="M11 16h18M11 22h18M11 28h15"/>',
settings:'<path fill="#6e798a" d="m19 3 10 0 2 6 5 3 6-1 5 9-5 5v5l4 5-5 9-7-2-5 3-3 5h-9l-2-6-5-3-6 1-4-8 4-5v-6l-4-5 5-8 6 1 5-3z" transform="translate(2 0) scale(.9)"/><circle fill="#e3e8ed" cx="24" cy="24" r="11"/><circle fill="#0879d5" cx="24" cy="24" r="7"/>',
photos:'<rect x="4" y="7" width="40" height="34" rx="4" fill="#1679d8"/><path fill="#61b4f8" d="M4 26 18 14l10 13 7-7 9 12v9H4z"/><path fill="#a8e0ff" d="m4 37 13-12 14 16H4z"/><circle fill="#fff7ba" cx="34" cy="16" r="4"/>',
bin:'<path fill="#e8f7ff" stroke="#9fbacc" d="M10 9h28l-3 35H13z"/><path fill="#c1d9e6" d="M7 7h34v6H7z"/><path fill="#fff" d="M16 3h16v4H16z"/><path stroke="#4ca7db" stroke-width="2.5" fill="none" d="m21 21 4-5 5 7m0-4 4 5-4 6m1-1h-9l-2-7m-2 4-4-1 3-5"/>',
};
const oldTile=tile;
export function fluentTile(name){const glyph=colorGlyphs[name];return glyph?`<span class="app-tile fluent-icon ${name}"><svg viewBox="0 0 48 48" aria-hidden="true">${glyph}</svg></span>`:oldTile(name);}
