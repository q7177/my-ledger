import * as ui from './ui.js';
import { draft, pickOption, uid, colors, changeItem, removeItem, listKey, validDate } from './model.js';
import { localDate, shiftPeriod } from './analytics.js';
import { cents, press, expense } from './calc.js';
import { openLedger, write, read, channel } from './storage.js';
import { toCSV, toJSON, fromJSON, merge, importCSV } from './export.js';
import { icon } from './icons.js';

const $ = selector => document.querySelector(selector);
const main = $('main'), sheet = $('#sheet'), confirmBox = $('#confirm'), toast = $('#toast');
const blank = () => ({query:'',category:'',tag:'',mood:''});
const view = {page:'home', month:localDate().slice(0,7), filters:blank(), search:false,
  yearly:false, dim:'category', expanded:'', mood:''};
let state, meta, mode, edit, year, pendingImport, busy = false, dirty = false;
let timer, queue = Promise.resolve(), ready = false;
const period = () => view.page === 'stats' && view.yearly ? view.month.slice(0,4) : view.month;
const resetFilter = () => { view.filters = blank(); view.search = false; };

function notify(message) {
  clearTimeout(timer);
  const holder = confirmBox.open ? confirmBox : sheet.open ? sheet : document.body;
  holder.append(toast);
  toast.textContent = message;
  toast.hidden = false;
  timer = setTimeout(()=>{ toast.hidden=true; },2600);
}

function render() {
  const x = $('#tags')?.scrollLeft || 0;
  meta = ui.metadata(state);
  main.innerHTML = ui[view.page](state,view,meta);
  if ($('#tags')) $('#tags').scrollLeft = x;
  if ($('#offline')) $('#offline').textContent = ready ? '简记 · 已可离线使用':'简记 · 离线缓存尚未就绪';
  for (const button of document.querySelectorAll('nav [data-v]')) {
    button.setAttribute('aria-current',button.dataset.v === view.page ? 'page' : 'false');
  }
}

function persist(transform) {
  const job = queue.then(async()=>{
    const next = transform(state);
    await write(state,next);
    state = next;
  });
  queue = job.catch(()=>{});
  return job;
}
async function refresh() {
  if (!dirty || mode || busy || document.activeElement?.hasAttribute('data-budget')) return;
  dirty = false;
  const job = queue.then(async()=>{ state = await read(); render(); });
  queue = job.catch(()=>notify('请刷新以读取最新账本'));
}

function show(type,html) {
  mode = type;
  sheet.className = type;
  sheet.innerHTML = '<div class="sheet-inner">'+html+'</div>';
  if (!sheet.open) sheet.showModal();
  document.body.classList.add('modal');
  sheet.scrollTop = 0;
  sheet.focus({preventScroll:true});
}
function close() {
  if (sheet.open) sheet.close();
  mode = edit = pendingImport = null;
  sheet.replaceChildren();
  document.body.classList.remove('modal');
  refresh();
}

function confirmAction(title,message,action='确定',danger=true) {
  return new Promise(resolve=>{
    confirmBox.innerHTML = `<form method="dialog"><h2>${ui.esc(title)}</h2><p>${ui.esc(message)}</p>
    <div class="actions"><button value="no" autofocus>取消</button><button class="primary ${danger?'red':''}" value="yes">${action}</button></div></form>`;
    confirmBox.returnValue = '';
    confirmBox.onclose = ()=>resolve(confirmBox.returnValue==='yes');
    confirmBox.showModal();
  });
}

function openBill(id) {
  const row = id && state.records.find(r=>r.id===id);
  edit = row ? {...row,expression:String(row.amount)} : draft(state);
  show('editor',ui.editor(state,edit));
  $('#note').value = edit.note;
}

async function saveBill() {
  const amount = expense(edit.expression);
  if (!edit.category) throw Error('请先选择分类');
  const date = $('#date').value;
  if (!validDate(date)) throw Error('请选择正确的日期');
  const note = $('#note').value;
  const now = Date.now();
  const record = {id:edit.id || uid(), date, amount, category:edit.category,tag:edit.tag,mood:edit.mood,
    note:note === edit.note.replace(/\r\n?/g,'\n') ? edit.note : note,
    createdAt:edit.createdAt ?? now, updatedAt:now};
  await persist(s=>({...s,records:edit.id?s.records.map(r=>r.id===edit.id?record:r):[record,...s.records]}));
  if (!edit.id) {
    view.month = date.slice(0,7);
    view.page = 'home';
    resetFilter();
    window.scrollTo(0,0);
  }
  close();
  render();
  notify('已保存');
}

function pick(button) {
  const {do:action,v} = button.dataset;
  const field = action === 'label'?'tag':action==='swatch'?(edit.dim==='tag'?'color':'icon'):action;
  edit = pickOption(edit,field,v);
  for (const b of sheet.querySelectorAll('[data-do="'+action+'"]')) b.setAttribute('aria-pressed',b.dataset.v===edit[field]);
}
function go(p) {
  view.month = p.length === 4 ? p + view.month.slice(4) : p;
  view.expanded = '';
  if (mode) close();
  render();
}

function budgetInput(input) {
  const name = input.dataset.budget;
  const status = $('#saved');
  let value;
  try {
    const raw = input.value.trim();
    value = !raw || /^-\d+(\.\d{0,2})?$/.test(raw) ? 0 : cents(raw)/100;
  } catch {
    status.textContent = '金额无效，未保存';
    input.setAttribute('aria-invalid','true');
    return;
  }
  input.removeAttribute('aria-invalid');
  status.textContent = '保存中…';
  persist(s=>{
    const budgets = {...s.budgets};
    if (name) budgets.tags = {...budgets.tags,[name]:value};
    else budgets.total = value;
    return {...s,budgets};
  }).then(()=>{
    if (!input.hasAttribute('aria-invalid')) status.textContent = '✓ 已自动保存';
  }).catch(e=>{status.textContent='保存失败'; notify(e.message);});
}

function download(content,type) {
  const mime = type === 'csv' ? 'text/csv' : 'application/json';
  const url = URL.createObjectURL(new Blob([content],{type:mime+';charset=utf-8'}));
  const a = document.createElement('a');
  a.href = url;
  a.download = '简记-'+localDate()+'.'+type;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

async function preview(file) {
  if (!file) return;
  const text = await file.text();
  await queue;
  const csv = /\.csv$/i.test(file.name);
  const backup = csv ? null : fromJSON(text);
  const result = csv ? importCSV(state,text) : merge(state,backup);
  pendingImport = {result,backup};
  show('restore',`<div class="row"><h2>导入${csv?' CSV 表格':' JSON 备份'}</h2><button data-do="cancel">取消</button></div>
    <p class="filename">${ui.esc(file.name)}</p><p>合并后将新增 ${result.added} 笔，更新 ${result.updated} 笔，跳过 ${result.skipped} 笔。</p>
    <p class="muted">${csv?'按六列内容和重复次数比对，保留本机设置。':'同编号账单保留较新版本，已有分类和预算以本机为准。'}</p>
    <button class="primary wide" data-do="merge">合并导入</button>
    ${csv?'':`<button class="wide danger" data-do="overwrite">覆盖恢复（${backup.records.length} 笔）</button>`}`);
}

async function action(button) {
  const {do:key,v,dim} = button.dataset;
  switch (key) {
    case 'nav':
      await queue;
      view.page = v;
      render();
      window.scrollTo(0,0);
      break;
    case 'new': openBill(); break;
    case 'edit': openBill(v); break;
    case 'cancel': close(); break;
    case 'left': case 'right': {
      const delta = key==='left'?-1:1;
      if (mode==='picker') {
        year = Math.max(1,Math.min(9999,year+delta*(period().length===4?12:1)));
        show('picker',ui.periodDialog(period(),year));
      } else go(shiftPeriod(period(),delta));
      break;
    }
    case 'period':
      year = Number(view.month.slice(0,4));
      show('picker',ui.periodDialog(period(),year));
      break;
    case 'goto': go(v); break;
    case 'tag':
      view.filters.tag = v;
      render();
      break;
    case 'search':
      view.search = !view.search;
      view.filters.query = '';
      render();
      $('#query')?.focus();
      break;
    case 'filter': case 'reset':
      edit = key==='filter'?{...view.filters}:{...view.filters,category:'',mood:''};
      show('filter',ui.filters(state,edit));
      break;
    case 'apply':
      view.filters = edit;
      close(); render();
      break;
    case 'clear':
      resetFilter(); render();
      break;
    case 'category': case 'label': case 'mood': case 'swatch':
      pick(button);
      break;
    case 'key':
      if (v==='save') return saveBill();
      edit.expression = press(edit.expression,v);
      $('#amount').innerHTML = ui.displayAmount(edit.expression);
      $('#amount output').scrollLeft = 9999;
      $('.keypad [data-v="save"]').textContent = /[-+]/.test(edit.expression)?'= 算出并保存':'保存';
      break;
    case 'discard':
      if (await confirmAction('删除这笔支出？','删除后无法撤销，统计和预算会同步更新。','确认删除')) {
        await persist(s=>({...s,records:s.records.filter(r=>r.id!==edit.id)}));
        close(); render(); notify('已删除这笔支出');
      }
      break;
    case 'dim': view.dim = v; view.expanded = ''; render(); break;
    case 'scale': view.yearly = !!Number(v); view.expanded = ''; render(); break;
    case 'expand': {
      const chart = button.tagName.toLowerCase()==='circle';
      const top = button.getBoundingClientRect().top;
      view.expanded = view.expanded===v && !chart?'':v;
      render();
      const row = [...document.querySelectorAll('.rank-button')].find(b=>b.dataset.v===v);
      if (chart) row.scrollIntoView({block:'start',behavior:'smooth'});
      else window.scrollBy(0,row.getBoundingClientRect().top-top);
      break;
    }
    case 'review':
      view.mood = view.mood===v?'':v;
      render();
      if (view.mood) $('.review').scrollIntoView({block:'start',behavior:'smooth'});
      break;
    case 'manage': {
      const current = state[listKey(dim)].find(i=>i.name===v);
      edit = {dim,previous:v||'',icon:current?.icon||'grid',color:current?.color||colors[state.tags.length%colors.length]};
      show('manager',ui.manager(state,edit));
      if (!current) $('#name').focus();
      break;
    }
    case 'itemSave': {
      const item = {name:$('#name').value,...(edit.dim==='tag'?{color:edit.color}:{icon:edit.icon})};
      await persist(s=>changeItem(s,edit.dim,edit.previous,item,$('#default')?.checked));
      resetFilter(); close(); render(); notify('已保存');
      break;
    }
    case 'remove': {
      const used = state.records.filter(r=>r[edit.dim]===edit.previous).length;
      if (state[listKey(edit.dim)].filter(i=>!i.archived).length <= 1) throw Error('请至少保留一项');
      if (await confirmAction((used?'停用':'删除')+'「'+edit.previous+'」？',
        used?'关联 '+used+' 笔历史账单，停用后仍保留历史显示，可随时重新启用。':'删除后无法撤销。',used?'停用':'确认删除')) {
        await persist(s=>removeItem(s,edit.dim,edit.previous));
        resetFilter(); close(); render();
      }
      break;
    }
    case 'csv':
      await queue;
      download(toCSV(state.records),'csv'); break;
    case 'json': {
      await queue;
      const lastBackupAt = Date.now();
      download(toJSON({...state,lastBackupAt}),'json');
      await persist(s=>({...s,lastBackupAt}));
      render(); notify('已发起备份下载，请确认文件已保存');
      break;
    }
    case 'import': $('#file').click(); break;
    case 'merge': case 'overwrite': {
      const overwrite = key==='overwrite';
      if (await confirmAction(overwrite?'覆盖本机账本？':'确认合并导入？',
        overwrite?'本机 '+state.records.length+' 笔账单和全部设置将被备份替换，无法撤销。建议先导出备份。':'现有账单不会被移除，合并结果将保存到本机。',
        overwrite?'确认覆盖':'确认合并',overwrite)) {
        await persist(()=>overwrite?pendingImport.backup:pendingImport.result.state);
        view.expanded = ''; resetFilter(); close(); render(); notify('导入成功，共 '+state.records.length+' 笔');
      }
      break;
    }
  }
}

async function run(task) {
  if (busy || !state) return;
  busy = true;
  try { await task(); }
  catch (e) { notify(e.message || '操作失败，请重试'); }
  finally { busy = false; refresh(); }
}
document.addEventListener('click',event=>{
  const button = event.target.closest('[data-do]');
  if (button) run(()=>action(button));
  else if (event.target===sheet && event.clientY < sheet.getBoundingClientRect().top && !busy) close();
});
sheet.addEventListener('cancel',e=>{ e.preventDefault(); if (!busy) close(); });
document.addEventListener('keydown',e=>{
  if (confirmBox.open || e.ctrlKey || e.altKey || e.metaKey) return;
  if (e.target.matches('circle[data-do]') && ['Enter',' '].includes(e.key)) {
    e.preventDefault(); run(()=>action(e.target));
  }
  if (mode!=='editor' || e.target.matches('input,textarea')) return;
  const key = e.key==='Backspace'?'back':e.key==='Enter'?'save':e.key;
  if (/^([0-9.+-]|save|back)$/.test(key)) {
    e.preventDefault(); run(()=>action({dataset:{do:'key',v:key}}));
  }
});
document.addEventListener('input',({target})=>{
  if (target.id==='query') {
    view.filters.query = target.value;
    $('#results').innerHTML = ui.results(state,view,meta);
  }
  if (target.id==='date') $('#dateLabel').textContent = target.value || '请选择';
  if (target.hasAttribute('data-budget')) budgetInput(target);
});
document.addEventListener('focusout',({target})=>{
  if (!target.hasAttribute('data-budget')) return;
  queue.then(()=>{
    const key = target.dataset.budget;
    const value = key?state.budgets.tags[key]:state.budgets.total;
    if (target.hasAttribute('aria-invalid')) notify('金额无效，已保留上次预算');
    target.value = value||'';
    target.removeAttribute('aria-invalid');
    refresh();
  });
});
$('#file').addEventListener('change',e=>{
  const file = e.target.files[0];
  e.target.value = '';
  run(()=>preview(file));
});

async function offline() {
  if (!('serviceWorker' in navigator)) return;
  const sw = navigator.serviceWorker;
  let controlled = !!sw.controller;
  sw.addEventListener('controllerchange',()=>{
    if (controlled) {
      if (!mode && !document.querySelector('input:focus') && !busy) queue.then(()=>location.reload());
      else notify('新版本已就绪，下次打开生效');
    }
    controlled = true;
  });
  try {
    const registration = await sw.register('./sw.js',{updateViaCache:'none'});
    document.addEventListener('visibilitychange',()=>{
      if (!document.hidden) registration.update().catch(()=>{});
    });
    await sw.ready;
    ready = true;
    if ($('#offline')) $('#offline').textContent = '简记 · 已可离线使用';
  } catch { notify('离线缓存暂未就绪，请在联网时刷新'); }
}

$('nav').innerHTML = [['home','ledger','明细'],['new','plus','记一笔'],['stats','chart','统计'],['settings','settings','设置']]
  .map(([page,symbol,title])=> page==='new'?`<button class="add" data-do="new" aria-label="记一笔">${icon('plus',32)}</button>`:
    `<button data-do="nav" data-v="${page}">${icon(symbol,23)}${title}</button>`).join('');
offline();
openLedger().then(data=>{
  state = data;
  render();
  if (channel) channel.onmessage = ()=>{ dirty = true; refresh(); };
}).catch(()=>{
  main.innerHTML = '<section class="card failure"><h2>无法读取本地账本</h2><p>请检查浏览器的本地存储权限和可用空间，然后刷新重试。</p></section>';
});
