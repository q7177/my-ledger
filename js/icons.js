import { MOODS } from './analytics.js';

const paths = {
  meal:'M4 3v6a3 3 0 0 0 6 0V3M7 3v18m12 0V3c-3 2-5 6-5 11h5',
  snack:'M21.5 12A9.5 9.5 0 1 1 12 2.5c-1 3 1 5 4 5 0 3 2 5 5.5 4.5ZM8 9h.2M6 14h.2m5 3h.2m4-3h.2M18 3h.2M21 7h.2',
  health:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM12 7v10m-5-5h10',
  game:'M8 6h8q4 0 5 6l1 4q0 6-6 0H8q-6 6-6 0l1-4q1-6 5-6ZM6 11h4M8 9v4m7-1h.2M18 10h.2',
  bag:'M4 7h16l1 12q0 2-2 2H5q-2 0-2-2ZM8 10V6a4 4 0 0 1 8 0v4',
  book:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
  train:'M5 15V6q0-3 3-3h8q3 0 3 3v9q0 3-3 3H8q-3 0-3-3ZM5 11h14M8 15h.1m8 0h.1M8 18l-3 3m11-3 3 3',
  home:'M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9',
  cup:'M3 8h14v6a7 7 0 0 1-14 0ZM17 9h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2',
  gift:'M3 8h18v4H3zM5 12v9h14v-9M12 21V8C2 8 6-4 12 8c6-12 10 0 0 0Z',
  shirt:'M8 3Q12 9 16 3l6 4-3 5-2-1v10H7V11l-2 1-3-5Z',
  grid:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  filter:'M3 7h4m5 0h9M3 17h9m5 0h4M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  ledger:'M6 3h12q2 0 2 2v14q0 2-2 2H6q-2 0-2-2V5q0-2 2-2ZM9 8h6m-6 4h5m-6 4h3',
  chart:'M3 19V9q0-1 1-1h2q1 0 1 1v10q0 1-1 1H4q-1 0-1-1Zm7 0V4q0-1 1-1h2q1 0 1 1v15q0 1-1 1h-2q-1 0-1-1Zm7 0v-6q0-1 1-1h2q1 0 1 1v6q0 1-1 1h-2q-1 0-1-1Z',
  settings:'m10 2-.7 2.5-2 .9-2.4-.9-2.3 4L4.5 10v4l-1.9 1.5 2.3 4 2.4-.9 2 .9L10 22h4l.7-2.5 2-.9 2.4.9 2.3-4-1.9-1.5v-4l1.9-1.5-2.3-4-2.4.9-2-.9L14 2ZM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z',
  plus:'M5 12h14M12 5v14', left:'m15 6-6 6 6 6', right:'m9 6 6 6-6 6', down:'m6 9 6 6 6-6',
  back:'M9 5h12v14H9l-7-7zM12 10l4 4m0-4-4 4', close:'M6 6l12 12M18 6 6 18',
  date:'M3 6h18v15H3ZM7 3v6M17 3v6M3 11h18M8 16h3',
  check:'m4 12 5 5L20 6', save:'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
  restore:'M12 15V3M7 8l5-5 5 5M4 15v6h16v-6', edit:'m4 16 13-13 4 4-13 13-5 1ZM14 6l4 4',
  wallet:'M4 7l12-4v4M5 7h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V9q0-2 2-2Zm16 5h-6v4h6',
  tag:'M3 3h9l10 10-9 9L3 12ZM8 8h.2', file:'M5 3h10l4 4v14H5zM9 12h6m-6 4h6'
};
export function icon(name,size=20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name] || paths.grid}"/></svg>`;
}

const faces = {
  great:'M6.5 10q1.6-3.6 3.2 0m4.6 0q1.6-3.6 3.2 0M7.5 14q4.5 6 9 0',
  ok:'M8.5 9.2v1.2m7-1.2v1.2M8.7 15h6.6',
  regret:'m6.5 9.6 3-1.8m5 0 3 1.8M8.5 11v.4m7-.4v.4M8 17q4-5 8 0'
};
export const face = (m,size=23) => m ? `<svg role="img" aria-label="${MOODS[m]}" class="${m}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="var(--tone)" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="10.5" fill="var(--pale)"/><path d="${faces[m]}"/></svg>` : '';
