import { localDate } from './analytics.js';

export const colors = ['#64748B','#10B981','#3B82F6','#F59E0B','#8B5CF6','#EC4899','#EF4444','#06B6D4','#84CC16','#F97316','#6366F1','#14B8A6'];
export const icons = ['meal','snack','health','game','bag','book','train','home','cup','gift','shirt','grid'];
export const uid = () => crypto.randomUUID();
export const listKey = dim => dim === 'category' ? 'categories' : 'tags';
export function initial() {
  return {
    version:1, records:[], lastBackupAt:0,
    categories:['吃饭','零食','医疗','娱乐','日常生活','学习'].map((name,i) => ({name, icon:icons[i]})),
    tags:['基础生存','健康','提升自己','情绪价值','工作','人情交往'].map((name,i) => ({name, color:colors[i]})),
    defaultTag:'基础生存', budgets:{total:0, tags:{}}
  };
}

export function draft(state) {
  return {date:localDate(),category:'',tag:state.defaultTag,note:'',mood:'',expression:''};
}

// 分类和标签独立选择，仅满意度允许再次点击取消。
export function pickOption(current, field, value) {
  return {...current, [field]:field === 'mood' && current.mood === value ? '' : value};
}

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
  const d = new Date(value+'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === value;
}

export function validName(name) {
  return typeof name === 'string' && name.length > 0 && name.length <= 24 && name === name.trim()
    && !/[\u0000-\u001f]/.test(name) && !Object.hasOwn(Object.prototype,name) && name !== 'prototype';
}

export function changeItem(state, dim, previous, item, makeDefault = false) {
  const key = listKey(dim);
  const items = state[key];
  const name = item.name.trim();
  if (!validName(name)) throw Error('请输入有效名称，最多 24 个字符');
  if (previous !== name && items.some(i => i.name === name)) throw Error('名称已存在，请检查已停用的项目');
  const updated = {...item, name};
  const next = {...state, [key]:previous ? items.map(i => i.name === previous ? updated : i) : [...items,updated]};
  if (previous && previous !== name) {
    const now = Date.now();
    next.records = state.records.map(r => r[dim] === previous ? {...r, [dim]:name, updatedAt:now} : r);
    if (dim === 'tag') {
      next.budgets = {...state.budgets, tags:Object.fromEntries(Object.entries(state.budgets.tags)
        .map(([k,v]) => [k === previous ? name : k, v]))};
    }
  }
  if (dim === 'tag' && (makeDefault || previous === state.defaultTag)) next.defaultTag = name;
  return next;
}

export function removeItem(state,dim,name) {
  const key = listKey(dim);
  if (dim === 'tag' && name === state.defaultTag) throw Error('请先指定其他默认标签');
  if (state[key].filter(i => !i.archived).length <= 1) throw Error('请至少保留一项');
  const used = state.records.some(r => r[dim] === name);
  const items = used ? state[key].map(i => i.name === name ? {...i,archived:true} : i)
    : state[key].filter(i => i.name !== name);
  const next = {...state,[key]:items};
  if (dim === 'tag' && !used) {
    next.budgets = {...state.budgets,tags:Object.fromEntries(Object.entries(state.budgets.tags).filter(([k]) => k !== name))};
  }
  return next;
}
