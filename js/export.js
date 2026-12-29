import { cents, expense } from './calc.js';
import { MOODS } from './analytics.js';
import { validDate, validName, icons, colors, initial, uid } from './model.js';

const fields = ['日期','金额','分类','意义标签','满意度','备注'];
const check = (condition, message) => { if (!condition) throw Error(message); };
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const timestamp = n => Number.isSafeInteger(n) && n >= 0 && n <= 8640000000000000;
const amount = n => typeof n === 'number' && n >= 0 && cents(n) / 100 === n;

export function validate(data) {
  check(object(data) && data.version === 1, '不支持的备份版本');
  const sets = {};
  const config = {};
  for (const key of ['categories','tags']) {
    check(Array.isArray(data[key]) && data[key].some(i => i && !i.archived), '分类或标签列表为空');
    const seen = sets[key] = new Set();
    config[key] = data[key].map(i => {
      check(object(i) && validName(i.name) && !seen.has(i.name), '分类或标签名称无效或重复');
      seen.add(i.name);
      const item = {name:i.name};
      check(i.archived === undefined || typeof i.archived === 'boolean','停用状态无效');
      if (i.archived) item.archived = true;
      if (key === 'categories') {
        check(icons.includes(i.icon),'无法识别分类图标');
        item.icon = i.icon;
      } else {
        check(typeof i.color === 'string' && /^#[a-f\d]{6}$/i.test(i.color),'标签颜色无效');
        item.color = i.color;
      }
      return item;
    });
  }
  check(config.tags.some(t => t.name === data.defaultTag && !t.archived),'默认标签无效');
  const b = data.budgets;
  check(object(b) && amount(b.total) && object(b.tags) &&
    Object.entries(b.tags).every(([k,v]) => sets.tags.has(k) && amount(v)), '预算设置无效');
  check(timestamp(data.lastBackupAt ?? 0), '备份时间无效');
  check(Array.isArray(data.records), '缺少账单数组');
  const ids = new Set();
  const records = data.records.map((r,i) => {
    const error = '第 ' + (i+1) + ' 笔账单格式错误';
    check(object(r) && typeof r.id === 'string' && r.id.trim() && !/[\u0000-\u001f]/.test(r.id)
      && !ids.has(r.id), error+'，编号无效或重复');
    ids.add(r.id);
    check(validDate(r.date) && amount(r.amount) && r.amount > 0 && timestamp(r.createdAt) && timestamp(r.updatedAt)
      && sets.categories.has(r.category) && sets.tags.has(r.tag) && typeof r.note === 'string'
      && typeof r.mood === 'string' && (!r.mood || Object.hasOwn(MOODS,r.mood)),error);
    const {id,date,amount:value,category,tag,mood,note,createdAt,updatedAt} = r;
    return {id,date,amount:value,category,tag,mood,note,createdAt,updatedAt};
  });
  return {version:1,...config,defaultTag:data.defaultTag,budgets:{total:b.total,tags:{...b.tags}},
    lastBackupAt:data.lastBackupAt ?? 0,records};
}

export const toJSON = state => JSON.stringify(validate(state), null, 2);
export function fromJSON(text) {
  let data;
  try { data = JSON.parse(text.replace(/^\uFEFF/,'')); }
  catch { throw Error('无法解析 JSON，请选择完整备份文件'); }
  return validate(data);
}

// Local preferences win. Only add missing items and newer versions of the same ID.
export function merge(local, incoming) {
  const next = {...local};
  for (const key of ['categories','tags']) {
    const seen = new Set(local[key].map(i => i.name));
    next[key] = local[key].concat(incoming[key].filter(i => !seen.has(i.name)));
  }
  const tags = {...local.budgets.tags};
  for (const item of next.tags.slice(local.tags.length)) {
    if (incoming.budgets.tags[item.name]) tags[item.name] = incoming.budgets.tags[item.name];
  }
  next.budgets = {...local.budgets,tags};
  const index = new Map(local.records.map(r => [r.id,r]));
  let added = 0, updated = 0, skipped = 0;
  for (const row of incoming.records) {
    const old = index.get(row.id);
    if (old && old.updatedAt >= row.updatedAt) { skipped++; continue; }
    if (old) updated++;
    else added++;
    index.set(row.id,row);
  }
  next.records = [...index.values()];
  return {state:next,added,updated,skipped};
}

// Escape spreadsheet formula prefixes, including literal apostrophes for lossless round trips.
function cell(value) {
  const safe = /^(?:\s*[=+@'-]|[\t\r\n])/.test(value) ? "'" + value : value;
  return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"','""') + '"' : safe;
}
export function toCSV(records) {
  return '\uFEFF' + [fields.join(','), ...records.map(r =>
    [r.date,r.amount.toFixed(2),r.category,r.tag,MOODS[r.mood] || '',r.note].map(cell).join(','))].join('\r\n');
}

function parseCSV(text) {
  const lines = [];
  let line = [], field = '', quoted = false, closed = false;
  const source = text.replace(/^\uFEFF/,'') + '\n';
  for (let i=0; i<source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (source[i+1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (c === ',' || c === '\r' || c === '\n') {
      line.push(field.replace(/^'(?=\s*[=+@'-]|[\t\r\n])/,''));
      field = '';
      closed = false;
      if (c !== ',') {
        if (line.length > 1 || line[0]) lines.push(line);
        line = [];
        if (c === '\r' && source[i+1] === '\n') i++;
      }
    } else if (c === '"' && !field && !closed) quoted = true;
    else {
      check(!closed && c !== '"','CSV 引号格式错误');
      field += c;
    }
  }
  check(!quoted,'CSV 引号未闭合');
  return lines;
}

const signature = r => JSON.stringify([r.date,r.amount,r.category,r.tag,r.mood,r.note]);
export function importCSV(local,text) {
  const [header,...lines] = parseCSV(text);
  check(JSON.stringify(header) === JSON.stringify(fields), 'CSV 表头须为日期、金额、分类、意义标签、满意度、备注');
  const next = {...local,records:local.records.slice(),categories:local.categories.slice(),tags:local.tags.slice()};
  const existing = new Map();
  for (const r of local.records) existing.set(signature(r),(existing.get(signature(r)) || 0)+1);
  const defaults = initial();
  const now = Date.now();
  let skipped = 0;
  for (const [i,values] of lines.entries()) {
    const [date,value,category,tag,label,note] = values;
    const mood = label ? Object.keys(MOODS).find(k => MOODS[k] === label || k === label) : '';
    check(values.length === 6 && validDate(date) && /^\d+(?:\.\d{1,2})?$/.test(value)
      && validName(category) && validName(tag) && mood !== undefined, 'CSV 第 '+(i+2)+' 行无效');
    const row = {date,amount:expense(value),category,tag,mood,note};
    const key = signature(row);
    if (existing.get(key)) { existing.set(key,existing.get(key)-1); skipped++; continue; }
    if (!next.categories.some(c => c.name === category))
      next.categories.push(defaults.categories.find(c => c.name === category) || {name:category,icon:'grid'});
    if (!next.tags.some(t => t.name === tag))
      next.tags.push(defaults.tags.find(t => t.name === tag) || {name:tag,color:colors[next.tags.length % colors.length]});
    next.records.push({...row,id:uid(),createdAt:now,updatedAt:now});
  }
  return {state:next,added:lines.length-skipped,skipped,updated:0};
}
