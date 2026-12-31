<script lang="ts" module>
  // 24x24 stroke icons (lucide-style paths), drawn with currentColor.
  const PATHS = {
    plus: 'M12 5v14M5 12h14',
    image: 'M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 5M16 9h.01',
    table: 'M3 4h18v16H3zM3 10h18M3 15h18M10 4v16',
    child: 'M5 4v7a4 4 0 0 0 4 4h11M15 10l5 5-5 5',
    up: 'M12 19V5M5 12l7-7 7 7',
    down: 'M12 5v14M19 12l-7 7-7-7',
    indent: 'M3 6h18M11 12h10M11 18h10M3 9l4 3-4 3',
    outdent: 'M3 6h18M11 12h10M11 18h10M7 9l-4 3 4 3',
    trash: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6',
    scissors:
      'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12',
    note: 'M4 6h16M4 12h16M4 18h10',
    heading: 'M6 4v16M18 4v16M6 12h12',
    check: 'M20 6 9 17l-5-5',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
    download: 'M12 3v12M7 10l5 5 5-5M5 21h14',
    link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
    printer: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
    sparkles:
      'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9zM5 2l.6 1.4L7 4l-1.4.6L5 6l-.6-1.4L3 4l1.4-.6z',
    upload: 'M12 21V9M7 14l5-5 5 5M5 3h14',
    undo: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
    redo: 'M15 14l5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13',
    menu: 'M4 6h16M4 12h16M4 18h16',
    code: 'M16 18l6-6-6-6M8 6l-6 6 6 6',
    x: 'M18 6 6 18M6 6l12 12',
    file: 'M14 3H6v18h12V7zM14 3v4h4',
    duplicate: 'M8 8h12v12H8zM4 16V4h12',
    external: 'M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6',
    merge: 'M8 6l4-4 4 4M12 2v10l-5 5M12 12l5 5M4 22h16',
    page: 'M6 2h9l5 5v15H6zM15 2v5h5',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    pencil: 'M17 3l4 4L8 20H4v-4zM14 6l4 4',
    rows: 'M4 4h16v6H4zM4 14h16v6H4z',
    book: 'M2 5c3-1.5 7-1.5 10 1 3-2.5 7-2.5 10-1v14c-3-1.5-7-1.5-10 1-3-2.5-7-2.5-10-1zM12 6v14',
    chevronDown: 'M6 9l6 6 6-6',
    chevronLeft: 'M15 18l-6-6 6-6',
    chevronRight: 'M9 18l6-6-6-6',
    search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.3-4.3',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12zM8.5 12h.01M12 12h.01M15.5 12h.01',
    send: 'M4 12 20 4l-4 16-4-7-8-1zM12 13l8-9',
    stop: 'M7 7h10v10H7z',
    key: 'M15 7a4 4 0 1 1-3.9 4.9L4 19v-3h2v-2h2l1.1-1.1A4 4 0 0 1 15 7zM16 10h.01',
    dots: 'M5 12h.01M12 12h.01M19 12h.01',
    sheetsV: 'M7 2h10v9H7zM7 14h10v8H7z',
    sheetsH: 'M2 6h9v12H2zM13 6h9v12h-9z',
    panelClose: 'M3 4h18v16H3zM15 4v16M8 10l2 2-2 2',
    panelOpen: 'M3 4h18v16H3zM15 4v16M10 10l-2 2 2 2',
  } as const;

  export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
  let { name, size = 18, stroke = 2.2 }: { name: IconName; size?: number; stroke?: number } = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={stroke}
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
  focusable="false"
>
  <path d={PATHS[name]} />
</svg>
