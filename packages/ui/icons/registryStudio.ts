import type { IconDef } from './registryTypes';

export const STUDIO_ICONS = {
  /* ===== v5: Studio editing actions ===== */
  /* Lucide `scissors` — cut clip (KHÁC Edit, KHÁC Split) */
  Scissors: {
    type: 'stroke',
    fg: [
      '<circle cx="6" cy="6" r="3"/>',
      '<circle cx="6" cy="18" r="3"/>',
      '<path d="M8.12 8.12 12 12"/>',
      '<path d="M20 4 8.12 15.88"/>',
      '<path d="M14.8 14.8 20 20"/>',
    ],
  },
  /* Custom: split clip tại playhead — đường dọc + 2 arrow ngang */
  Split: {
    type: 'stroke',
    fg: [
      '<path d="M12 3v18"/>',
      '<path d="M7 8l-3 4 3 4"/>',
      '<path d="M17 8l3 4-3 4"/>',
    ],
  },
  /* Lucide `sliders-horizontal` — audio mixer / color grade */
  Sliders: {
    type: 'stroke',
    fg: [
      '<path d="M21 4H14"/>',
      '<path d="M10 4H3"/>',
      '<path d="M21 12H12"/>',
      '<path d="M8 12H3"/>',
      '<path d="M21 20H16"/>',
      '<path d="M12 20H3"/>',
      '<path d="M14 2v4"/>',
      '<path d="M8 10v4"/>',
      '<path d="M16 18v4"/>',
    ],
  },
  /* Lucide `video` — clip kind video (KHÁC Youtube, KHÁC Camera) */
  Video: {
    type: 'duo',
    bg: ['<rect x="2" y="6" width="14" height="12" rx="2"/>'],
    fg: ['<path d="M22 8l-6 4 6 4z"/>'],
  },
  /* Lucide `audio-waveform` — clip kind audio (KHÁC Music) */
  AudioWaveform: {
    type: 'stroke',
    fg: [
      '<path d="M2 13a2 2 0 0 0 2-2V7a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0V4a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0v-4a2 2 0 0 1 2-2"/>',
    ],
  },
  /* Lucide `sticker` — sticker overlay (KHÁC Smile) */
  Sticker: {
    type: 'duo',
    bg: ['<path d="M15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11l5-5V5a2 2 0 0 0-2-2z"/>'],
    fg: [
      '<path d="M15 3v6h6"/>',
      '<path d="M8 14s1.5 2 4 2 4-2 4-2"/>',
      '<path d="M9 9h.01"/>',
      '<path d="M15 9h.01"/>',
    ],
  },
  /* Custom: metronome — beat sync (KHÁC Music, KHÁC Activity) */
  Metronome: {
    type: 'stroke',
    fg: [
      '<path d="M8 4h8l2 16H6z"/>',
      '<path d="M8 14h10"/>',
      '<path d="M14 4l-3 14"/>',
    ],
  },
  /* Lucide `crop` — reframe / aspect ratio */
  Crop: {
    type: 'stroke',
    fg: [
      '<path d="M6 2v14a2 2 0 0 0 2 2h14"/>',
      '<path d="M18 22V8a2 2 0 0 0-2-2H2"/>',
    ],
  },
  /* Lucide `magnet` — snap toggle */
  Magnet: {
    type: 'stroke',
    fg: [
      '<path d="m6 15-4-4 6.75-6.77a7.79 7.79 0 0 1 11 11L13 22l-4-4 6.39-6.36a2.14 2.14 0 0 0-3-3L6 15"/>',
      '<path d="m5 8 4 4"/>',
      '<path d="m12 15 4 4"/>',
    ],
  },
  /* Lucide `film` — multi-scene / version history (KHÁC Video) */
  Film: {
    type: 'duo',
    bg: ['<rect x="3" y="3" width="18" height="18" rx="2"/>'],
    fg: [
      '<path d="M7 3v18"/>',
      '<path d="M17 3v18"/>',
      '<path d="M3 12h18"/>',
      '<path d="M3 7h4"/>',
      '<path d="M3 17h4"/>',
      '<path d="M17 17h4"/>',
      '<path d="M17 7h4"/>',
    ],
  },
  /* Lucide `type` — text overlay (KHÁC Bold/Italic) */
  Type: {
    type: 'stroke',
    fg: [
      '<path d="M4 7V5h16v2"/>',
      '<path d="M9 20h6"/>',
      '<path d="M12 5v15"/>',
    ],
  },
  /* Custom: group clips — 2 lapping rectangles */
  Group: {
    type: 'stroke',
    fg: [
      '<rect x="3" y="3" width="14" height="14" rx="2"/>',
      '<path d="M7 21h12a2 2 0 0 0 2-2V7"/>',
    ],
  },

  /* ===== v5: Permission / system ===== */
  /* Lucide `map-pin` — location permission */
  MapPin: {
    type: 'duo',
    bg: ['<path d="M20 10c0 7-8 12-8 12s-8-5-8-12a8 8 0 0 1 16 0z"/>'],
    fg: ['<circle cx="12" cy="10" r="3"/>'],
  },
  /* Lucide `mouse-pointer` — pointer lock permission */
  MousePointer: {
    type: 'stroke',
    fg: [
      '<path d="M3 3l7 17 2.5-7.4 7.4-2.5z"/>',
      '<path d="m13 13 6 6"/>',
    ],
  },
  /* Lucide `clipboard` — clipboard read permission (KHÁC ClipboardList) */
  Clipboard: {
    type: 'duo',
    bg: ['<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>'],
    fg: ['<rect x="8" y="2" width="8" height="4" rx="1"/>'],
  },

  /* ===== Ghi chú và package ===== */
  /* Lucide `sticky-note` — ghi chú nhanh */
  StickyNote: {
    type: 'duo',
    bg: ['<path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11l5-5V5a2 2 0 0 0-2-2z"/>'],
    fg: ['<path d="M16 3v6h6"/>'],
  },

  /* ===== v5: General feature icons (migrate support) ===== */
  /* Lucide `lightbulb` — tip / suggestion (KHÁC Sparkles AI) */
  Lightbulb: {
    type: 'stroke',
    fg: [
      '<path d="M12 2a7 7 0 0 0-4 12.5c1 1 1.5 2 1.5 3.5h5c0-1.5.5-2.5 1.5-3.5A7 7 0 0 0 12 2z"/>',
      '<path d="M9 18h6"/>',
      '<path d="M10 22h4"/>',
    ],
  },
  /* Lucide `plug` — integration / connect */
  Plug: {
    type: 'stroke',
    fg: [
      '<path d="M12 22v-5"/>',
      '<path d="M9 8V2"/>',
      '<path d="M15 8V2"/>',
      '<path d="M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z"/>',
    ],
  },
  /* Lucide `bug` — debug */
  Bug: {
    type: 'duo',
    bg: ['<rect x="7" y="6" width="10" height="13" rx="5"/>'],
    fg: [
      '<path d="M9 7a3 3 0 0 1 6 0"/>',
      '<path d="M3 11h4"/>',
      '<path d="M17 11h4"/>',
      '<path d="M3 17h4"/>',
      '<path d="M17 17h4"/>',
    ],
  },
  /* Lucide `brain-circuit` simplified — brain monitor */
  BrainCircuit: {
    type: 'stroke',
    fg: [
      '<path d="M11 5a3 3 0 1 0-5 .15 4 4 0 0 0-2 5.7 4 4 0 0 0 .5 6.6A4 4 0 0 0 11 19z"/>',
      '<path d="M14 5v14"/>',
      '<path d="M14 9h5"/>',
      '<path d="M14 13h5"/>',
      '<path d="M14 17h7"/>',
      '<circle cx="19" cy="9" r="1" fill="currentColor" stroke="none"/>',
      '<circle cx="19" cy="13" r="1" fill="currentColor" stroke="none"/>',
      '<circle cx="21" cy="17" r="1" fill="currentColor" stroke="none"/>',
    ],
  },
  /* Lucide `coins` — payment / cost */
  Coins: {
    type: 'duo',
    bg: ['<circle cx="8" cy="8" r="6"/>'],
    fg: [
      '<path d="M18.09 10.37A6 6 0 1 1 10.34 18"/>',
      '<path d="M7 6h1v4"/>',
      '<path d="m16.71 13.88.7.71-2.82 2.82"/>',
    ],
  },
  /* Lucide `package` — package / library */
  Package: {
    type: 'duo',
    bg: [
      '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>',
    ],
    fg: [
      '<path d="M16.5 9.4 7.55 4.24"/>',
      '<path d="m3.3 7 8.7 5 8.7-5"/>',
      '<path d="M12 22V12"/>',
    ],
  },
  /* Lucide `shield-check` — verified (KHÁC Shield/ShieldAlert) */
  ShieldCheck: {
    type: 'duo',
    bg: ['<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>'],
    fg: ['<path d="M9 12l2 2 4-4"/>'],
  },
  /* Lucide `key` — login key */
  Key: {
    type: 'stroke',
    fg: [
      '<circle cx="7.5" cy="15.5" r="5.5"/>',
      '<path d="M21 2l-9.6 9.6"/>',
      '<path d="m15.5 7.5 3 3L22 7l-3-3"/>',
    ],
  },
  /* Lucide `power-off` — turn off */
  PowerOff: {
    type: 'stroke',
    fg: [
      '<path d="M18.36 6.64a9 9 0 0 1 1.96 9.79"/>',
      '<path d="M3 5l4 4"/>',
      '<path d="M12 2v8"/>',
      '<path d="M9 22h6"/>',
      '<path d="M3 3l18 18"/>',
    ],
  },
  /* Lucide `log-in` — sign in (KHÁC LogOut) */
  LogIn: {
    type: 'stroke',
    fg: [
      '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/>',
      '<path d="M10 17l5-5-5-5"/>',
      '<path d="M15 12H3"/>',
    ],
  },
  /* Lucide `history` — audit log / activity history */
  History: {
    type: 'stroke',
    fg: [
      '<path d="M3 12a9 9 0 1 0 9-9 9.74 9.74 0 0 0-6.74 2.74L3 8"/>',
      '<path d="M3 3v5h5"/>',
      '<path d="M12 7v5l4 2"/>',
    ],
  },
  /* Lucide `picture-in-picture-2` — PIP view */
  PictureInPicture2: {
    type: 'duo',
    bg: ['<rect x="3" y="5" width="18" height="14" rx="2"/>'],
    fg: ['<rect x="13" y="11" width="6" height="6" rx="1"/>'],
  },
  /* Lucide `panel-right-open` — open right panel */
  PanelRightOpen: {
    type: 'duo',
    bg: ['<rect x="3" y="3" width="18" height="18" rx="2"/>'],
    fg: ['<path d="M15 3v18"/>', '<path d="M10 9l-2 3 2 3"/>'],
  },
  /* Lucide `folder-plus` — create folder */
  FolderPlus: {
    type: 'duo',
    bg: ['<path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>'],
    fg: ['<path d="M12 11v6"/>', '<path d="M9 14h6"/>'],
  },
  /* Lucide `folder-search-2` — search in folder (KHÁC Search) */
  FolderSearch: {
    type: 'duo',
    bg: ['<path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>'],
    fg: ['<circle cx="13" cy="14" r="2.5"/>', '<path d="M15 16l2 2"/>'],
  },
  /* Lucide `bot` — robot face avatar (KHÁC BotMessageSquare "chat-with-bot") */
  Bot: {
    type: 'duo',
    bg: ['<rect x="3" y="9" width="18" height="10" rx="2"/>'],
    fg: [
      '<path d="M12 5v4"/>',
      '<circle cx="12" cy="4" r="1" fill="currentColor" stroke="none"/>',
      '<circle cx="9" cy="14" r="0.9" fill="currentColor" stroke="none"/>',
      '<circle cx="15" cy="14" r="0.9" fill="currentColor" stroke="none"/>',
      '<path d="M3 14H2"/>',
      '<path d="M22 14h-1"/>',
    ],
  },
  /* Lucide `bot-off` — robot face off (pair với Bot) */
  BotOff: {
    type: 'duo',
    bg: ['<rect x="3" y="9" width="18" height="10" rx="2"/>'],
    fg: [
      '<path d="M12 5v4"/>',
      '<circle cx="12" cy="4" r="1" fill="currentColor" stroke="none"/>',
      '<path d="M4 4l16 16"/>',
    ],
  },

  /* ===== v5 patch: icons phủ sóng 100% (lucide compat) ===== */
  /* Lucide `camera` — chụp ảnh / capture frame */
  Camera: {
    type: 'duo',
    bg: ['<path d="M9 4l2-2h2l2 2h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/>'],
    fg: ['<circle cx="12" cy="13" r="3.5"/>'],
  },
  /* Lucide `upload` — upload file (cặp với Download) */
  Upload: {
    type: 'stroke',
    fg: [
      '<path d="M12 3v12"/>',
      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>',
      '<path d="m7 8 5-5 5 5"/>',
    ],
  },
  /* Lucide `sunrise` — buổi sáng */
  Sunrise: {
    type: 'stroke',
    fg: [
      '<path d="M12 2v6"/>',
      '<path d="m4.93 9.93 1.41 1.41"/>',
      '<path d="M2 16h2"/>',
      '<path d="M20 16h2"/>',
      '<path d="m17.66 11.34 1.41-1.41"/>',
      '<path d="M22 20H2"/>',
      '<path d="m8 6 4-4 4 4"/>',
      '<path d="M16 18a4 4 0 0 0-8 0"/>',
    ],
  },
  /* Lucide `sunset` — buổi tối */
  Sunset: {
    type: 'stroke',
    fg: [
      '<path d="M12 10v-7"/>',
      '<path d="m4.93 9.93 1.41 1.41"/>',
      '<path d="M2 16h2"/>',
      '<path d="M20 16h2"/>',
      '<path d="m17.66 11.34 1.41-1.41"/>',
      '<path d="M22 20H2"/>',
      '<path d="m16 6-4 4-4-4"/>',
      '<path d="M16 18a4 4 0 0 0-8 0"/>',
    ],
  },
  /* Lucide `tag` — nhãn / category (KHÁC Bookmark) */
  Tag: {
    type: 'stroke',
    fg: [
      '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/>',
      '<circle cx="7.5" cy="7.5" r="1.5" fill="currentColor" stroke="none"/>',
    ],
  },
  /* Lucide `terminal` — command line (KHÁC Code) */
  Terminal: {
    type: 'stroke',
    fg: [
      '<path d="M4 17l6-6-6-6"/>',
      '<path d="M12 19h8"/>',
    ],
  },
  /* Lucide `arrow-left-right` — sort / swap ngang (KHÁC ArrowUpDown) */
  ArrowLeftRight: {
    type: 'stroke',
    fg: [
      '<path d="M8 3 4 7l4 4"/>',
      '<path d="M4 7h16"/>',
      '<path d="m16 21 4-4-4-4"/>',
      '<path d="M20 17H4"/>',
    ],
  },
  /* Lucide `book-a` — language learning (KHÁC BookOpen) */
  BookA: {
    type: 'stroke',
    fg: [
      '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
      '<path d="m8 13 4-7 4 7"/>',
      '<path d="M9 11h6"/>',
    ],
  },
  /* Lucide `clapperboard` — alias semantic → Film (cùng meaning multi-scene). Keep separate đỡ break code. */
  Clapperboard: {
    type: 'duo',
    bg: ['<path d="M4 11l1.2-4.4A2 2 0 0 1 7.16 5H19a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-8z"/>'],
    fg: [
      '<path d="m4 11 16-3"/>',
      '<path d="m9 7 1 4"/>',
      '<path d="m14 6 1 4"/>',
    ],
  },
  /* Lucide `file-video` — alias semantic → Video. Keep cho lucide compat */
  FileVideo: {
    type: 'duo',
    bg: ['<path d="M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/>'],
    fg: [
      '<path d="M14 3v4h4"/>',
      '<path d="m10 12 4 2-4 2z"/>',
    ],
  },
  /* Lucide `repeat` — loop / cycle */
  Repeat: {
    type: 'stroke',
    fg: [
      '<path d="m17 2 4 4-4 4"/>',
      '<path d="M3 11v-1a4 4 0 0 1 4-4h14"/>',
      '<path d="m7 22-4-4 4-4"/>',
      '<path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    ],
  },
  /* Lucide `test-tube` — testing / experiment */
  TestTube: {
    type: 'stroke',
    fg: [
      '<path d="M14.5 2v17.5a3 3 0 1 1-6 0V2"/>',
      '<path d="M6 2h12"/>',
      '<path d="M9 16h6"/>',
    ],
  },
  /* Lucide `workflow` — chuỗi node nối nhau (workflow icon) */
  Workflow: {
    type: 'stroke',
    fg: [
      '<rect width="8" height="8" x="3" y="3" rx="2"/>',
      '<path d="M7 11v4a2 2 0 0 0 2 2h4"/>',
      '<rect width="8" height="8" x="13" y="13" rx="2"/>',
    ],
  },

  /* ===== v6 Library editor (image-edit) — path lucide gốc, stroke 1.5 ===== */
  ArrowUpRight: { type: 'stroke', fg: ['<path d="M7 7h10v10"/>', '<path d="M7 17 17 7"/>'] },
  AudioLines: { type: 'stroke', fg: ['<path d="M2 10v3"/>', '<path d="M6 6v11"/>', '<path d="M10 3v18"/>', '<path d="M14 8v7"/>', '<path d="M18 5v13"/>', '<path d="M22 10v3"/>'] },
  ChevronsLeft: { type: 'stroke', fg: ['<path d="m11 17-5-5 5-5"/>', '<path d="m18 17-5-5 5-5"/>'] },
  ChevronsRight: { type: 'stroke', fg: ['<path d="m6 17 5-5-5-5"/>', '<path d="m13 17 5-5-5-5"/>'] },
  Contrast: { type: 'stroke', fg: ['<circle cx="12" cy="12" r="10"/>', '<path d="M12 18a6 6 0 0 0 0-12v12z"/>'] },
  Eraser: { type: 'stroke', fg: ['<path d="M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21"/>', '<path d="m5.082 11.09 8.828 8.828"/>'] },
  FlipHorizontal2: { type: 'stroke', fg: ['<path d="m3 7 5 5-5 5V7"/>', '<path d="m21 7-5 5 5 5V7"/>', '<path d="M12 20v2"/>', '<path d="M12 14v2"/>', '<path d="M12 8v2"/>', '<path d="M12 2v2"/>'] },
  FlipVertical2: { type: 'stroke', fg: ['<path d="m17 3-5 5-5-5h10"/>', '<path d="m17 21-5-5-5 5h10"/>', '<path d="M4 12H2"/>', '<path d="M10 12H8"/>', '<path d="M16 12h-2"/>', '<path d="M22 12h-2"/>'] },
  FolderSymlink: { type: 'stroke', fg: ['<path d="M2 9.35V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h7"/>', '<path d="m8 16 3-3-3-3"/>'] },
  GalleryHorizontalEnd: { type: 'stroke', fg: ['<path d="M2 7v10"/>', '<path d="M6 5v14"/>', '<rect width="12" height="18" x="10" y="3" rx="2"/>'] },
  Highlighter: { type: 'stroke', fg: ['<path d="m9 11-6 6v3h9l3-3"/>', '<path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>'] },
  ImagePlus: { type: 'stroke', fg: ['<path d="M16 5h6"/>', '<path d="M19 2v6"/>', '<path d="M21 11.5V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7.5"/>', '<path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>', '<circle cx="9" cy="9" r="2"/>'] },
  Maximize: { type: 'stroke', fg: ['<path d="M8 3H5a2 2 0 0 0-2 2v3"/>', '<path d="M21 8V5a2 2 0 0 0-2-2h-3"/>', '<path d="M3 16v3a2 2 0 0 0 2 2h3"/>', '<path d="M16 21h3a2 2 0 0 0 2-2v-3"/>'] },
  MousePointerClick: { type: 'stroke', fg: ['<path d="M14 4.1 12 6"/>', '<path d="m5.1 8-2.9-.8"/>', '<path d="m6 12-1.9 2"/>', '<path d="M7.2 2.2 8 5.1"/>', '<path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z"/>'] },
  PenLine: { type: 'stroke', fg: ['<path d="M13 21h8"/>', '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>'] },
  Redo2: { type: 'stroke', fg: ['<path d="m15 14 5-5-5-5"/>', '<path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/>'] },
  Rows3: { type: 'stroke', fg: ['<rect width="18" height="18" x="3" y="3" rx="2"/>', '<path d="M21 9H3"/>', '<path d="M21 15H3"/>'] },
  SearchX: { type: 'stroke', fg: ['<path d="m13.5 8.5-5 5"/>', '<path d="m8.5 8.5 5 5"/>', '<circle cx="11" cy="11" r="8"/>', '<path d="m21 21-4.3-4.3"/>'] },
  SlidersHorizontal: { type: 'stroke', fg: ['<path d="M10 5H3"/>', '<path d="M12 19H3"/>', '<path d="M14 3v4"/>', '<path d="M16 17v4"/>', '<path d="M21 12h-9"/>', '<path d="M21 19h-5"/>', '<path d="M21 5h-7"/>', '<path d="M8 10v4"/>', '<path d="M8 12H3"/>'] },
  Stamp: { type: 'stroke', fg: ['<path d="M14 13V8.5C14 7 15 7 15 5a3 3 0 0 0-6 0c0 2 1 2 1 3.5V13"/>', '<path d="M20 15.5a2.5 2.5 0 0 0-2.5-2.5h-11A2.5 2.5 0 0 0 4 15.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1z"/>', '<path d="M5 22h14"/>'] },
} satisfies Record<string, IconDef>;
