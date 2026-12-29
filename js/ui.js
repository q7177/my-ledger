import { number, money, budget, cents, evaluate } from './calc.js';
import { sum, groups, select, review, breakdown, MOODS, otherDimension, localDate } from './analytics.js';
import { colors, icons, listKey } from './model.js';
import { icon, face } from './icons.js';

export const esc = v => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const dot = color => `<i class="dot" style="background:${color}"></i>`;
const names = {category:'分类',tag:'意义标签'};
const heading = (dim) => dim === 'category' ? '按分类' : '按标签';
const active = truth => truth ? ' active' : '';
const selected = truth => `aria-pressed="${!!truth}"`;
const empty = text => `<p class="muted center space">${text}</p>`;
const available = (items, current) => items.filter(i => !i.archived || i.name === current);
const periodLabel = p => p.slice(0,4)+'年'+(p.length > 4 ? Number(p.slice(5))+'月' : '');
const arrow = (direction, title) => `<button class="plain" data-do="${direction}" aria-label="${title}">${icon(direction,18)}</button>`;
const periodPicker = p => `<div class="period">${arrow('left','上一期')}<button data-do="period">${periodLabel(p)}</button>${arrow('right','下一期')}</div>`;
export function periodDialog(p,year) {
  const month = p.length > 4;
  const start = Math.floor(year/12)*12;
  const choices = Array.from({length:12},(_,i) => month ? String(year).padStart(4,'0')+'-'+String(i+1).padStart(2,'0') : String(start+i).padStart(4,'0'));
  return `<div class="row"><button data-do="cancel">取消</button><div class="period">${arrow('left','上一组')}<b>${month ? year+'年' : start+' – '+(start+11)}</b>${arrow('right','下一组')}</div><button data-do="goto" data-v="${localDate().slice(0,p.length)}">本${month?'月':'年'}</button></div>
  <div class="choices months">${choices.map((v,i) => `<button data-do="goto" data-v="${v}" ${selected(p===v)} ${v === '0000' || v.length>p.length ? 'disabled':''}>${month ? (i+1)+'月':v}</button>`).join('')}</div>`;
}

function bar(percent, color) {
  return `<div class="track"><i style="width:${percent}%;background:${color}"></i></div>`;
}

export function budgetView(value,spent) {
  const b = budget(value,spent);
  if (!b) return '';
  return `<div class="budget"><div class="row"><span>月预算 ${money(b.limit)}</span><strong style="color:${b.color}">${b.over?'超预算':'剩余'} ${money(b.remaining)}</strong></div>${bar(b.percent,b.color)}</div>`;
}

const waves = `<svg class="waves" viewBox="0 0 260 110" preserveAspectRatio="none" aria-hidden="true">
<defs><linearGradient id="ink"><stop stop-color="#CBD5E1" stop-opacity="0"/><stop offset=".52" stop-color="#94A3B8" stop-opacity=".36"/><stop offset="1" stop-color="#10B981" stop-opacity=".52"/></linearGradient></defs>
${Array.from({length:25},(_,i)=>`<path d="M0 ${85+i*2} C65 ${134-i*3} 92 ${22+i*1.1} 156 ${61+i*1.8} S234 ${4+i*2} 276 ${6+i*3}" fill="none" stroke="url(#ink)" stroke-width=".8"/>`).join('')}</svg>`;

function bill(row,meta,showDate) {
  const detail = [showDate && row.date.slice(5).replace('-','/'),row.note].filter(Boolean).join(' · ');
  return `<button class="bill" data-do="edit" data-v="${esc(row.id)}">
    <span class="avatar">${icon(meta.category.get(row.category).icon,21)}</span>
    <span class="bill-body"><b class="cut">${esc(row.category)}</b><span class="sub cut">${dot(meta.tag.get(row.tag).color)}${esc(row.tag)}${detail?' · '+esc(detail):''}</span></span>
    ${face(row.mood,21)}<strong>${money(-cents(row.amount))}</strong></button>`;
}
const bills = (rows,meta,showDate=true) => rows.map(r=>bill(r,meta,showDate)).join('');

export function home(data,v,meta) {
  const rows = select(data.records,v.month);
  const {tag,query,category,mood} = v.filters;
  const filtered = tag || query || category || mood;
  const tags = data.tags.filter(t => !t.archived || rows.some(r => r.tag === t.name) || t.name === tag);
  return `<header class="row"><h1><img src="icons/ledger.svg" width="31" height="31" alt="">简记</h1><div class="inline">
    <button class="circle${active(v.search || query)}" data-do="search" aria-label="搜索">${icon('search',21)}</button>
    <button class="circle${active(category || mood)}" data-do="filter" aria-label="筛选">${icon('filter',21)}</button></div></header>
  ${v.search?`<label class="search">${icon('search',18)}<input id="query" type="search" placeholder="搜索备注、分类、标签或金额" value="${esc(query)}"><button data-do="search">取消</button></label>`:''}
  <section class="card hero">
    ${waves}<div class="row">${periodPicker(v.month)}<span class="muted">共 ${rows.length} 笔</span></div>
    <div class="total-label">本月总支出</div>
    <div class="amount" style="--digits:${number(sum(rows)).length}"><span>¥</span>${number(sum(rows))}</div>
    ${budgetView(data.budgets.total,sum(rows))}
  </section>
  <div class="strip" id="tags">${[{name:''},...tags].map(t=>`<button class="pill" data-do="tag" data-v="${esc(t.name)}" ${selected(t.name===tag)}>${t.name ? dot(t.color)+esc(t.name) : '全部'}</button>`).join('')}</div>
  <div id="results">${results(data,v,meta,filtered)}</div>`;
}

export function results(data,v,meta) {
  const rows = select(data.records,v.month,v.filters);
  const {tag,query,category,mood} = v.filters;
  const filtered = tag || query || category || mood;
  const days = new Map();
  for (const row of rows) {
    if (!days.has(row.date)) days.set(row.date,[]);
    days.get(row.date).push(row);
  }
  let html = filtered ? `<div class="row filtered"><span>${esc([category,MOODS[mood] || (mood?'未评价':''),'共 '+rows.length+' 笔',money(sum(rows))].filter(Boolean).join(' · '))}</span><button data-do="clear">清除筛选</button></div>` : '';
  const today = localDate();
  for (const [date,items] of days) {
    const weekday = '周'+'日一二三四五六'[new Date(date).getUTCDay()];
    html += `<section class="card day"><div class="row day-title"><b>${Number(date.slice(5,7))}月${Number(date.slice(8))}日 <span>${today===date?'今天':weekday}</span></b><span>小计 ${money(sum(items))}</span></div>${bills(items,meta,false)}</section>`;
  }
  if (rows.length) return html;
  return html + `<section class="empty"><img src="icons/empty.svg" alt="" width="174" height="127">
    <h2>${filtered?'没有符合条件的账单':'这个月还没有支出'}</h2>
    <p>${filtered?'试试更换关键词或筛选条件':'从一笔支出开始，记录钱花在了哪里'}</p>
    <button class="primary" data-do="${filtered?'clear':'new'}">${filtered?'清除筛选':icon('plus',19)+(data.records.length?'记一笔':'记下第一笔')}</button></section>`;
}

function categoryGrid(items, current, all=false) {
  const list = all ? [{name:'',icon:'grid'},...items] : available(items,current);
  return `<div class="choices categories">${list.map(c=>`<button data-do="category" data-v="${esc(c.name)}" ${selected(current === c.name)}>${icon(c.icon,22)}<span class="cut">${esc(c.name||'全部')}</span></button>`).join('')}</div>`;
}
const moodButton = (key,current) => `<button class="mood ${key}" data-do="mood" data-v="${key}" ${selected(current===key)} aria-label="${MOODS[key]}">${face(key,24)}</button>`;

export function filters(data,d) {
  return `<div class="row top"><button data-do="reset">重置</button><h2>筛选账单</h2><button data-do="cancel">取消</button></div>
    <h3>分类</h3>${categoryGrid(data.categories,d.category,true)}
    <h3>满意度</h3><div class="choices moods">
    ${Object.entries({...MOODS,none:'未评价'}).map(([key,name])=>`<button class="mood ${key}" data-do="mood" data-v="${key}" ${selected(key===d.mood)}>${key==='none'?'':face(key,22)}${name}</button>`).join('')}</div>
    <button class="primary wide" data-do="apply">查看结果</button>`;
}

export function displayAmount(expression) {
  const calc = /[+-]/.test(expression);
  const preview = evaluate(expression.replace(/[+-]$/,'') || '0');
  return `<div class="readout"><span>¥</span><output class="${expression.length>13?'small':''}">${expression||'0.00'}</output></div>
    <small>${calc?'= '+money(preview):'支出金额'}</small>`;
}

export function editor(data,d) {
  return `<div class="row top"><button data-do="cancel">取消</button><h2>${d.id?'编辑支出':'记一笔'}</h2>
  ${d.id?'<button class="danger" data-do="discard">删除</button>':'<span></span>'}</div>
  <div class="entry-amount"><div id="amount">${displayAmount(d.expression)}</div>
    <label class="date">${icon('date',16)}<span id="dateLabel">${d.date===localDate()?'今天':d.date}</span><input id="date" type="date" min="0001-01-01" max="9999-12-31" value="${d.date}" aria-label="支出日期"></label>
  </div>
  <div class="options">
    <h3>分类</h3>${categoryGrid(data.categories,d.category)}
    <h3>意义标签</h3><div class="entry-tags">${available(data.tags,d.tag).map(t=>`<button class="pill" data-do="label" data-v="${esc(t.name)}" ${selected(t.name===d.tag)}>${dot(t.color)}<span class="cut">${esc(t.name)}</span></button>`).join('')}</div>
  </div>
  <div class="note"><label>${icon('edit',17)}<textarea id="note" rows="1" placeholder="备注（选填）"></textarea></label>
  ${Object.keys(MOODS).map(k=>moodButton(k,d.mood)).join('')}</div>
  <div class="keypad">${[7,8,9,'back',4,5,6,'+',1,2,3,'-','.',0,'save'].map(k=>`<button data-do="key" data-v="${k}" ${k==='back'?'aria-label="退格"':''}>${k==='back'?icon('back',23):k==='save'?(/[-+]/.test(d.expression)?'= 算出并保存':'保存'):k==='-'?'−':k}</button>`).join('')}</div>`;
}

const palette = ['#334155','#10B981','#609CF6','#F5B34A','#A78BFA','#ED83AA','#0891B2','#F97316','#A3B65F'];
export const metadata = data => ({
  category:new Map(data.categories.map((c,i) => [c.name,{...c,color:palette[i%palette.length]}])),
  tag:new Map(data.tags.map(t=>[t.name,t]))
});
const pct = n => n < 0.05 && n > 0 ? '<0.1%' : Number(n.toFixed(1))+'%';

function donut(ranking,total,dim,meta,expanded) {
  let offset = 0;
  const segments = ranking.map(g=>{
    const start = offset;
    offset += g.percent;
    const length = ranking.length === 1 ? 100 : g.percent-Math.min(.48,g.percent/8);
    return `<circle data-do="expand" data-v="${esc(g.name)}" tabindex="0" role="button" aria-label="${esc(g.name)} ${pct(g.percent)}"
      cx="100" cy="100" r="84" stroke="${meta[dim].get(g.name).color}" stroke-width="${expanded===g.name?26:20}" pathLength="100" stroke-dasharray="${length} ${100-length}" stroke-dashoffset="-${start}"/>`;
  }).join('');
  return `<div class="donut"><svg viewBox="0 0 200 200" fill="none"><circle cx="100" cy="100" r="84" stroke="#F1F3F6" stroke-width="20"/>${segments}</svg>
    <div><span>本期总支出</span><strong style="--digits:${money(total).length}">${money(total)}</strong></div></div>`;
}

function detail(groupList,dim,rows,meta) {
  if (!rows.length) return empty('本期暂无相关账单');
  return `<div class="detail"><h3>${heading(dim)}统计</h3>${groupList.map(g=>{
    const color = meta[dim].get(g.name).color;
    return `<div class="split"><div class="row">${dot(color)}<span class="cut">${esc(g.name)}</span><small>${pct(g.percent)} · ${g.count} 笔</small><b>${money(g.amount)}</b></div>${bar(g.percent,color)}</div>`;
  }).join('')}
  <h3>账单明细 · ${rows.length} 笔</h3>${bills(rows,meta)}</div>`;
}

export function stats(data,v,meta) {
  const {yearly,dim,expanded,mood} = v;
  const p = yearly ? v.month.slice(0,4) : v.month;
  const rows = select(data.records,p);
  const ranking = groups(rows,dim);
  // 已设置预算的标签即使本月没有支出也要可见，零金额不占环形图扇区。
  const ranked = new Set(ranking.map(g=>g.name));
  const unused = dim === 'tag' && !yearly ? available(data.tags)
    .filter(t=>data.budgets.tags[t.name] > 0 && !ranked.has(t.name))
    .map(t=>({name:t.name,rows:[],count:0,amount:0,percent:0})) : [];
  const entries = ranking.concat(unused);
  const moods = review(rows,dim);
  const choice = moods.find(g => g.mood === mood);
  return `<header class="row"><h1>统计</h1><div class="seg">${['按月','按年'].map((title,i)=>`<button data-do="scale" data-v="${i}" ${selected(i===Number(yearly))}>${title}</button>`).join('')}</div></header>
  <section class="card stats"><div class="center">${periodPicker(p)}</div>
    <div class="seg dims">${['category','tag'].map(key=>`<button data-do="dim" data-v="${key}" ${selected(dim===key)}>${heading(key)} <small>${key==='category'?'花在哪':'花钱意义'}</small></button>`).join('')}</div>
    ${donut(ranking,sum(rows),dim,meta,expanded)}
    ${entries.length ? entries.map(g=>{
      const color = meta[dim].get(g.name).color;
      const open = expanded === g.name;
      return `<div class="rank"><button class="rank-button" data-do="expand" data-v="${esc(g.name)}" aria-expanded="${open}">
        <span class="row">${dot(color)}<b class="cut">${esc(g.name)}</b><small>${pct(g.percent)} · ${g.count} 笔</small><strong>${money(g.amount)}</strong>${icon('down',15)}</span>
        ${bar(g.percent,color)}${dim==='tag' && !yearly ? budgetView(data.budgets.tags[g.name],g.amount):''}</button>
        ${open?detail(breakdown(g,dim),otherDimension(dim),g.rows,meta):''}</div>`;
    }).join(''):empty('本期暂无支出')}
  </section>
  <section class="card review"><div class="row"><h2>满意度复盘</h2><small>已评价 ${moods.reduce((n,g)=>n+g.count,0)} / ${rows.length} 笔</small></div>
    <div class="mood-cards">${moods.map(g=>`<button class="mood ${g.mood}" data-do="review" data-v="${g.mood}" ${selected(mood===g.mood)}>
      ${face(g.mood,27)}<b>${MOODS[g.mood]}</b><small>${g.count} 笔</small><strong>${money(g.amount)}</strong></button>`).join('')}</div>
    ${choice ? detail(choice.groups,dim,choice.rows,meta):''}
  </section>`;
}

function budgetField(name,value,color) {
  return `<label class="setting">${color ? dot(color):icon('wallet',18)}<span class="cut">${esc(name||'月度总预算')}</span><span class="num">¥<input inputmode="decimal" data-budget="${esc(name)}" aria-label="${esc(name||'月度总预算')}" placeholder="不设限" value="${value||''}"></span></label>`;
}
export function settings(data) {
  return `<header class="row"><h1>设置</h1><span class="muted">仅保存在此设备</span></header>
  <section class="card config"><div class="row"><h2>月度预算</h2><small id="saved">留空不设限 · 自动保存</small></div>
  ${budgetField('',data.budgets.total)}${available(data.tags).map(t=>budgetField(t.name,data.budgets.tags[t.name],t.color)).join('')}</section>
  ${['category','tag'].map(dim=>`<section class="card config"><div class="row"><h2>${names[dim]}管理</h2>
    <button class="text-btn" data-do="manage" data-dim="${dim}">${icon('plus',17)}新增</button></div>
    ${data[listKey(dim)].map(i=>`<button class="setting" data-do="manage" data-dim="${dim}" data-v="${esc(i.name)}">
      ${dim==='category'?icon(i.icon,19):dot(i.color)}<span class="cut">${esc(i.name)}</span>
      ${i.archived?'<small>已停用</small>':dim==='tag' && data.defaultTag===i.name?'<small>默认</small>':''}${icon('right',16)}</button>`).join('')}
  </section>`).join('')}
  <section class="card config"><h2>备份与恢复</h2>
    ${[['json','导出 JSON 完整备份','save'],['csv','导出 CSV 表格','file'],['import','导入 JSON 或 CSV','restore']].map(([key,title,symbol])=>`<button class="setting" data-do="${key}">${icon(symbol,19)}${title}${icon('right',16)}</button>`).join('')}
    <small>上次导出备份 · ${data.lastBackupAt ? new Date(data.lastBackupAt).toLocaleString('zh-CN',{hour12:false}):'尚未备份'}</small>
  </section>
  <p class="footnote">账单仅保存在当前浏览器。清除站点数据或更换设备前，请先导出 JSON 完整备份。</p>
  <p class="footnote center" id="offline"></p>`;
}

export function manager(data,d) {
  const isTag = d.dim==='tag';
  const current = data[listKey(d.dim)].find(i=>i.name===d.previous);
  const isDefault = isTag && data.defaultTag===d.previous;
  const options = isTag ? [...new Set([...colors,d.color])] : icons;
  return `<div class="row top"><button data-do="cancel">取消</button><h2>${current?'编辑':'新增'}${names[d.dim]}</h2><span></span></div>
   <input id="name" class="name" placeholder="输入${names[d.dim]}名称" maxlength="24" value="${esc(d.previous)}">
   <h3>${isTag?'标签颜色':'分类图标'}</h3><div class="choices swatches">${options.map(val=>`<button data-do="swatch" aria-label="${val}" data-v="${val}" ${selected(val===(isTag?d.color:d.icon))}>${isTag?dot(val):icon(val,22)}</button>`).join('')}</div>
   ${isTag?`<label class="setting"><input type="checkbox" id="default" ${isDefault?'checked disabled':''}>新建账单时默认选中</label>`:''}
   ${current?.archived?'<p class="muted">保存后将重新启用</p>':''}
   <div class="actions">${current && !isDefault && !current.archived?'<button class="danger" data-do="remove">删除</button>':''}<button class="primary" data-do="itemSave">保存</button></div>`;
}
