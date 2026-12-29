import { cents } from './calc.js';

export const MOODS = { great:'超值', ok:'一般', regret:'后悔' };
export const otherDimension = dim => dim === 'tag' ? 'category' : 'tag';
export const sum = rows => rows.reduce((total, row) => total + cents(row.amount), 0);

export function localDate(date = new Date()) {
  return [date.getFullYear().toString().padStart(4,'0'), ...[date.getMonth()+1, date.getDate()].map(n => String(n).padStart(2,'0'))].join('-');
}

export function shiftPeriod(period, delta) {
  const [year, month] = period.split('-').map(Number);
  const index = year * 12 + (month || 1) - 1 + (month ? delta : delta * 12);
  if (index < 12 || index >= 120000) return period;
  return String(Math.floor(index/12)).padStart(4,'0') + (month ? '-' + String(index%12+1).padStart(2,'0') : '');
}

export function select(records, period, {tag, category, mood, query} = {}) {
  const search = query?.trim().toLowerCase();
  return records.filter(r => r.date.startsWith(period + '-') && (!tag || r.tag === tag)
    && (!category || r.category === category) && (!mood || (mood === 'none' ? !r.mood : r.mood === mood))
    && (!search || [r.note,r.category,r.tag,r.amount,r.date,MOODS[r.mood]].join(' ').toLowerCase().includes(search)))
    .sort((a,b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

export function groups(rows, dim) {
  const buckets = new Map();
  for (const row of rows) {
    const name = row[dim];
    if (!buckets.has(name)) buckets.set(name, []);
    buckets.get(name).push(row);
  }
  const total = sum(rows);
  return Array.from(buckets, ([name, items]) => {
    const amount = sum(items);
    return { name, rows:items, count:items.length, amount, percent:100 * amount / total };
  }).sort((a,b) => b.amount - a.amount);
}

export const breakdown = (group, dim) => groups(group.rows, otherDimension(dim));
export function review(rows, dim) {
  return Object.keys(MOODS).map(mood => {
    const items = rows.filter(r => r.mood === mood);
    return { mood, rows:items, count:items.length, amount:sum(items), groups:groups(items, dim) };
  });
}
