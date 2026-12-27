import { registerIcons, STATIC_ICONS, type SvgNode } from 'vork-ui';

const SPACE_EDITOR_ICONS: Record<string, readonly SvgNode[]> = {
  // 直接复用 vork-ui 内置图标的常用别名
  code: STATIC_ICONS['code-xml'],
  edit: STATIC_ICONS.pencil,
  'file-plus': STATIC_ICONS['file-plus-2'],
  filter: STATIC_ICONS['list-filter'],
  grid: STATIC_ICONS['layout-grid'],
  loader: STATIC_ICONS['loader-circle'],
  'more-horizontal': STATIC_ICONS.ellipsis,
  table: STATIC_ICONS['table-2'],
  trash: STATIC_ICONS['trash-2'],
  user: STATIC_ICONS['circle-user'],

  // 富文本与组件块专属图标（24x24 stroke="currentColor"）
  bold: [['path', { d: 'M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8' }]],
  italic: [
    ['line', { x1: '19', x2: '10', y1: '4', y2: '4' }],
    ['line', { x1: '14', x2: '5', y1: '20', y2: '20' }],
    ['line', { x1: '15', x2: '9', y1: '4', y2: '20' }],
  ],
  strikethrough: [
    ['path', { d: 'M16 4H9a3 3 0 0 0-2.83 4' }],
    ['path', { d: 'M14 12a4 4 0 0 1 0 8H6' }],
    ['line', { x1: '4', x2: '20', y1: '12', y2: '12' }],
  ],
  heading: [
    ['path', { d: 'M6 12h12' }],
    ['path', { d: 'M6 20V4' }],
    ['path', { d: 'M18 20V4' }],
  ],
  list: [
    ['path', { d: 'M3 12h.01' }],
    ['path', { d: 'M3 18h.01' }],
    ['path', { d: 'M3 6h.01' }],
    ['path', { d: 'M8 12h13' }],
    ['path', { d: 'M8 18h13' }],
    ['path', { d: 'M8 6h13' }],
  ],
  'list-ordered': [
    ['path', { d: 'M10 12h11' }],
    ['path', { d: 'M10 18h11' }],
    ['path', { d: 'M10 6h11' }],
    ['path', { d: 'M4 10h2' }],
    ['path', { d: 'M4 6h1v4' }],
    ['path', { d: 'M6 18H4c0-1 2-2 2-3s-1-1.5-2-1' }],
  ],
  'check-square': [
    ['path', { d: 'M21 10.656V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12.344' }],
    ['path', { d: 'm9 11 3 3L22 4' }],
  ],
  'align-left': [
    ['path', { d: 'M15 12H3' }],
    ['path', { d: 'M17 18H3' }],
    ['path', { d: 'M21 6H3' }],
  ],
  columns: [
    ['rect', { width: '18', height: '18', x: '3', y: '3', rx: '2' }],
    ['path', { d: 'M12 3v18' }],
  ],
  inbox: [
    ['polyline', { points: '22 12 16 12 14 15 10 15 8 12 2 12' }],
    [
      'path',
      {
        d: 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
      },
    ],
  ],
  'mouse-pointer-click': [
    ['path', { d: 'M14 4.1 12 6' }],
    ['path', { d: 'm5.1 8-2.9-.8' }],
    ['path', { d: 'm6 12-1.9 2' }],
    ['path', { d: 'M7.2 2.2 8 5.1' }],
    [
      'path',
      {
        d: 'M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z',
      },
    ],
  ],
  'toggle-left': [
    ['circle', { cx: '9', cy: '12', r: '3' }],
    ['rect', { width: '20', height: '14', x: '2', y: '5', rx: '7' }],
  ],
  type: [
    ['polyline', { points: '4 7 4 4 20 4 20 7' }],
    ['line', { x1: '9', x2: '15', y1: '20', y2: '20' }],
    ['line', { x1: '12', x2: '12', y1: '4', y2: '20' }],
  ],
  bot: [
    ['path', { d: 'M12 8V4H8' }],
    ['rect', { width: '16', height: '12', x: '4', y: '8', rx: '2' }],
    ['path', { d: 'M2 14h2' }],
    ['path', { d: 'M20 14h2' }],
    ['path', { d: 'M15 13v2' }],
    ['path', { d: 'M9 13v2' }],
  ],
  printer: [
    ['path', { d: 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2' }],
    ['path', { d: 'M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6' }],
    ['rect', { x: '6', y: '14', width: '12', height: '8', rx: '1' }],
  ],
};

let registered = false;

export function registerSpaceEditorIcons(): void {
  if (registered) return;
  registerIcons(SPACE_EDITOR_ICONS);
  registered = true;
}
