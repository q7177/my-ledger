// Run from the project root with node tests/core.test.mjs. No npm install needed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { budget, cents, evaluate, expense, money, press } from '../js/calc.js';
import { select, sum, groups, breakdown, review, shiftPeriod } from '../js/analytics.js';
import { initial, draft, pickOption, changeItem, removeItem } from '../js/model.js';
import { fromJSON, toJSON, merge, importCSV, toCSV } from '../js/export.js';
import { editor, metadata, stats, home, budgetView } from '../js/ui.js';

const root = new URL('../', import.meta.url);
const file = path => new URL(path, root);
const source = path => readFileSync(file(path), 'utf8');
const files = dir => readdirSync(file(dir)).map(name => dir + name);
const scripts = files('js/').filter(path => path.endsWith('.js'));
const checks = [];
const test = (name, run) => checks.push({name, run});

const row = (id,date,amount,category,tag,mood,note='') =>
  ({id,date,amount,category,tag,mood,note,createdAt:100,updatedAt:200});
const ledger = {
  ...initial(), budgets:{total:100,tags:{基础生存:45,健康:20,工作:60}}, lastBackupAt:123456,
  records:[
    row('a','2024-02-29',30,'吃饭','基础生存','great','含逗号, "引号"\r\n第二行'),
    row('b','2024-02-28',10,'吃饭','健康','great','=1+2'),
    row('c','2024-02-27',20,'医疗','健康','great',"'原文"),
    row('d','2024-02-02',15,'零食','基础生存','regret',' 零食'),
    row('e','2024-02-01',25,'零食','情绪价值','','<咖啡>'),
    row('f','2024-01-31',1.01,'学习','提升自己','ok'),
    row('g','2024-12-31',2.02,'学习','工作','ok'),
    row('h','2023-12-31',3,'娱乐','工作','ok'),
    row('i','2025-01-01',4,'娱乐','工作','regret')
  ]
};
const month = select(ledger.records,'2024-02');
const ids = rows => rows.map(r=>r.id);
const summary = list => list.map(g=>[g.name,g.amount,g.count]);
const renderStats = (overrides={},data=ledger) =>
  stats(data,{month:'2024-02',yearly:false,dim:'category',expanded:'',mood:'',...overrides},metadata(data));

test('算式精确到分、连续加减与非法输入',()=>{
  assert.equal(evaluate(' 12.30 + 0.1 - 2.40 '),1000);
  assert.equal(evaluate('0.1+0.2-0.3'),0);
  assert.equal(evaluate('3-5'),-200);
  assert.equal(expense('999999999.99'),999999999.99);
  assert.equal(expense('0.01'),0.01);
  for (const expr of ['', '1 2','2+','1--2','1/2','1*2','-3','1.001','1e3','1-1','1-2','999999999.99+0.01'])
    assert.throws(()=>expense(expr),Error,expr);
  assert.throws(()=>cents('1234567890'));
});

test('计算器键盘、替换运算符、点号、退格',()=>{
  const enter = keys => [...keys].reduce(press,'');
  assert.equal(enter('+001+-..234'),'1-0.23');
  assert.equal(press('12+3','back'),'12+');
  assert.equal(enter('1234567890'),'123456789');
  assert.equal(expense(enter('8+2.5-0.01')),10.49);
});

test('默认六分类六标签、分类不改标签、表情选填与取消',()=>{
  const state = initial();
  assert.deepEqual(state.categories.map(c=>c.name),['吃饭','零食','医疗','娱乐','日常生活','学习']);
  assert.deepEqual(state.tags.map(t=>t.name),['基础生存','健康','提升自己','情绪价值','工作','人情交往']);
  let bill = draft(state);
  assert.equal(bill.mood,'');
  assert.equal(bill.tag,'基础生存');
  bill = pickOption(bill,'category','医疗');
  assert.equal(bill.tag,'基础生存');
  bill = pickOption(pickOption(bill,'tag','健康'),'category','学习');
  assert.equal(bill.tag,'健康');
  for (const m of ['great','ok','regret']) {
    bill = pickOption(bill,'mood',m);
    assert.equal(bill.mood,m);
    bill = pickOption(bill,'mood',m);
    assert.equal(bill.mood,'');
  }
  const sheet = editor(state,bill);
  assert.equal(sheet.match(/data-do="mood"/g).length,3);
  assert.equal(sheet.match(/data-do="key"/g).length,15);
  assert.doesNotMatch(sheet,/data-do="discard"/);
  assert.match(editor(ledger,{...month[0],expression:'30'}),/data-do="discard"/);
  assert.equal(draft(state).tag,'基础生存');
});

test('预算未填隐藏、结余为绿、恰好用完、超支满格负红',()=>{
  for (const limit of [undefined,null,'',0,-1]) {
    assert.equal(budget(limit,100),null);
    assert.equal(budgetView(limit,100),'');
  }
  assert.deepEqual(budget(80,2000),{limit:8000,remaining:6000,over:false,percent:25,color:'#10B981'});
  assert.deepEqual(budget(80,8001),{limit:8000,remaining:-1,over:true,percent:100,color:'#EF4444'});
  assert.equal(money(-1),'-¥0.01');
  assert.match(budgetView(80,8000),/#10B981">剩余 ¥0\.00.*width:100%/);
  assert.match(budgetView(80,8001),/#EF4444">超预算 -¥0\.01.*width:100%;background:#EF4444/);
  const data = {...ledger,budgets:{...ledger.budgets,total:90}};
  const html = home(data,{month:'2024-02',filters:{tag:'健康'}},metadata(data));
  assert.match(html,/超预算 -¥10\.00/);
});

test('跨年、闰月、月度和年度汇总与筛选',()=>{
  assert.equal(shiftPeriod('2024-12',1),'2025-01');
  assert.equal(shiftPeriod('2024-01',-1),'2023-12');
  assert.equal(shiftPeriod('2024',1),'2025');
  assert.deepEqual(ids(month),['a','b','c','d','e']);
  assert.equal(sum(month),10000);
  const year = select(ledger.records,'2024');
  assert.deepEqual(ids(year),['g','a','b','c','d','e','f']);
  assert.equal(sum(year),10303);
  assert.equal(sum(select(ledger.records,'2026')),0);
  assert.deepEqual(ids(select(month,'2024',{category:'吃饭',tag:'健康'})),['b']);
  assert.deepEqual(ids(select(month,'2024',{mood:'none',query:'咖啡'})),['e']);
  assert.match(renderStats({yearly:true}),/¥103\.03/);
});

test('双向联动按选中项重新计算占比与明细',()=>{
  const meal = groups(month,'category').find(g=>g.name==='吃饭');
  assert.equal(meal.percent,40);
  assert.deepEqual(ids(meal.rows),['a','b']);
  const tags = breakdown(meal,'category');
  assert.deepEqual(summary(tags),[['基础生存',3000,1],['健康',1000,1]]);
  assert.deepEqual(tags.map(g=>g.percent),[75,25]);
  const health = groups(month,'tag').find(g=>g.name==='健康');
  assert.deepEqual(ids(health.rows),['b','c']);
  const cats = breakdown(health,'tag');
  assert.deepEqual(summary(cats),[['医疗',2000,1],['吃饭',1000,1]]);
  assert.ok(Math.abs(cats[0].percent-200/3)<1e-9);
});

test('两种排行均在本项下方、下一项之前展开',()=>{
  for (const [dim,expanded,title] of [['category','吃饭','按标签统计'],['tag','基础生存','按分类统计']]) {
    const html = renderStats({dim,expanded});
    const ranks = html.split('<div class="rank">');
    assert.ok(ranks.length>=3);
    assert.ok(ranks[1].includes('data-v="'+expanded+'" aria-expanded="true"'));
    assert.ok(ranks[1].includes('</button>'));
    assert.ok(ranks[1].indexOf('<div class="detail">')>ranks[1].indexOf('</button>'));
    assert.ok(ranks[1].includes(title));
    assert.equal(ranks[1].match(/data-do="edit"/g).length,2);
    assert.equal(html.match(/class="detail"/g).length,1);
  }
});

test('标签月预算含零支出，年视图和分类视图不显示',()=>{
  const html = renderStats({dim:'tag'});
  assert.equal(html.match(/class="budget"/g).length,3);
  assert.match(html,/超预算 -¥10\.00/);
  assert.match(html,/剩余 ¥60\.00/);
  assert.doesNotMatch(html,/NaN|Infinity|<circle [^>]*data-v="工作"/);
  assert.match(renderStats({dim:'tag',month:'2026-02'}),/剩余 ¥45\.00/);
  assert.doesNotMatch(renderStats({dim:'tag',yearly:true}),/class="budget"/);
  assert.doesNotMatch(renderStats(),/class="budget"/);
});

test('三色复盘仅纳入已评账单，切换维度联动汇总与占比条',()=>{
  const cats = review(month,'category');
  const tags = review(month,'tag');
  assert.deepEqual(cats.map(g=>[g.mood,g.count,g.amount]),[['great',3,6000],['ok',0,0],['regret',1,1500]]);
  assert.deepEqual(cats[1].groups,[]);
  assert.deepEqual(summary(cats[0].groups),[['吃饭',4000,2],['医疗',2000,1]]);
  assert.deepEqual(summary(tags[0].groups),[['基础生存',3000,1],['健康',3000,2]]);
  assert.deepEqual(tags[0].groups.map(g=>g.percent),[50,50]);
  assert.deepEqual(ids(tags[0].rows),['a','b','c']);
  for (const [dim,title,pct] of [['category','按分类统计','66.7%'],['tag','按标签统计','50%']]) {
    const detail = renderStats({dim,mood:'great'}).split('class="card review"')[1];
    assert.ok(detail.includes(title) && detail.includes(pct));
    assert.equal(detail.match(/class="track"/g).length,2);
    assert.equal(detail.match(/data-do="edit"/g).length,3);
  }
});

test('默认项保护，改名同步历史、预算与默认标签',()=>{
  assert.throws(()=>removeItem(ledger,'tag','基础生存'));
  assert.throws(()=>removeItem({...ledger,categories:[ledger.categories[0]]},'category','吃饭'));
  const renamed = changeItem(ledger,'tag','基础生存',{name:'日用',color:'#123456'});
  assert.equal(renamed.records[0].tag,'日用');
  assert.equal(renamed.budgets.tags.日用,45);
  assert.equal(draft(renamed).tag,'日用');
  const archived = removeItem(renamed,'category','吃饭');
  assert.equal(archived.categories[0].archived,true);
  assert.equal(archived.records.length,ledger.records.length);
  assert.deepEqual(fromJSON(toJSON(archived)),archived);
});

test('JSON 全量往返与覆盖所需的独立完整状态',()=>{
  const json = toJSON(ledger);
  const restored = fromJSON('\uFEFF'+json);
  assert.deepEqual(restored,ledger);
  assert.notEqual(restored.records,ledger.records);
  assert.deepEqual(fromJSON(toJSON(initial())),initial());
  assert.equal(restored.records[0].note,month[0].note);
});

test('JSON 校验版本、结构、关联项、编号、日期、金额和满意度',()=>{
  assert.throws(()=>fromJSON('{'));
  for (const patch of [{version:2},{records:null},{tags:[]},{defaultTag:'不存在'},
    {categories:[...ledger.categories,ledger.categories[0]]},
    {budgets:{total:1,tags:{未知:1}}},{budgets:{total:-1,tags:{}}},
    {records:[month[0],month[0]]}]) {
    assert.throws(()=>fromJSON(JSON.stringify({...ledger,...patch})));
  }
  for (const patch of [{date:'2023-02-29'},{id:'\0'},{amount:0},{amount:0.001},{amount:'12'},
    {category:'未知'},{tag:'未知'},{mood:'constructor'},{note:null},{updatedAt:-1}]) {
    assert.throws(()=>fromJSON(JSON.stringify({...ledger,records:[{...month[0],...patch}]})));
  }
});

test('JSON 合并去重、同编号取新、保留本机设置、补入新标签',()=>{
  const incoming = fromJSON(toJSON(ledger));
  incoming.records = [{...month[0],updatedAt:201,note:'补评'}, {...month[1],updatedAt:199},
    month[2], {...month[3],id:'new',tag:'出行'}];
  incoming.tags.push({name:'出行',color:'#112233'});
  incoming.defaultTag = '出行';
  incoming.budgets = {total:999,tags:{健康:5,出行:80}};
  const original = toJSON(ledger);
  const {state,added,updated,skipped} = merge(ledger,incoming);
  assert.deepEqual([added,updated,skipped],[1,1,2]);
  assert.equal(state.records.length,10);
  assert.equal(state.records[0].note,'补评');
  assert.equal(state.defaultTag,ledger.defaultTag);
  assert.deepEqual(state.budgets,{total:100,tags:{...ledger.budgets.tags,出行:80}});
  assert.deepEqual(fromJSON(toJSON(state)),state);
  assert.equal(toJSON(ledger),original);
  assert.equal(merge(state,incoming).skipped,4);
});

test('CSV UTF-8 BOM、六列表头、精度、转义、多行和重复次数',()=>{
  const rows = [...ledger.records,month[0],row('j','2024-01-01',0.01,'其他','出行','ok','@备注')];
  const csv = toCSV(rows);
  assert.deepEqual([...Buffer.from(csv).subarray(0,3)],[239,187,191]);
  assert.ok(csv.startsWith('\uFEFF日期,金额,分类,意义标签,满意度,备注\r\n'));
  assert.ok(csv.includes('30.00,吃饭,基础生存,超值,"含逗号, ""引号""\r\n第二行"'));
  assert.ok(csv.includes("'=1+2") && csv.includes("'@备注"));
  const result = importCSV(initial(),csv);
  assert.equal(result.added,rows.length);
  assert.equal(toCSV(result.state.records),csv);
  assert.equal(fromJSON(toJSON(result.state)).records.length,rows.length);
  assert.equal(importCSV(result.state,csv).skipped,rows.length);
  assert.equal(importCSV(ledger,csv).added,2);
});

test('CSV 错误表头、引号、列数、日期、金额、评价均拒绝',()=>{
  const header = toCSV([])+'\r\n';
  assert.throws(()=>importCSV(ledger,'错误表头'));
  for (const line of ['2024-01-01,1,吃饭,健康,超值,"未闭合','2024-01-01,1,吃饭,健康,超值',
    '2024-01-01,1,吃饭,健康,差,','2024-02-30,1,吃饭,健康,,','2024-01-01,-1,吃饭,健康,,',
    '2024-01-01,0,吃饭,健康,,','2024-01-01,1.234,吃饭,健康,,']) {
    assert.throws(()=>importCSV(ledger,header+line));
  }
});

test('清单、图标尺寸、相对路径、全部静态资源预缓存与离线命中',async()=>{
  const manifest = JSON.parse(source('manifest.webmanifest'));
  assert.equal(manifest.display,'standalone');
  for (const key of ['id','scope','start_url']) assert.equal(manifest[key],'./');
  for (const icon of manifest.icons) {
    assert.ok(files('icons/').includes(icon.src));
    const bytes = readFileSync(file(icon.src));
    if (icon.type==='image/png') assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),icon.sizes);
  }
  const assets = ['index.html','style.css','manifest.webmanifest',...scripts,...files('icons/')];
  for (const path of [...assets,'sw.js'].filter(p=>!p.endsWith('.png'))) {
    const code = source(path).replaceAll('http://www.w3.org/2000/svg','');
    assert.doesNotMatch(code,/https?:\/\/|(?:src|href)=["']\/|url\(["']?\/|(?:from|import)\s*["']\//i,path);
  }
  const scope = 'https://example.invalid/apps/ledger/';
  const handlers = {}, stored = new Map();
  const cache = {
    addAll:requests=>requests.forEach(r=>stored.set(r.url,r.cache)),
    match:req=>stored.has(req.url) ? 'hit' : undefined
  };
  runInNewContext(source('sw.js'),{
    self:{registration:{scope},addEventListener:(key,fn)=>{handlers[key]=fn;},skipWaiting:()=>{}},
    caches:{open:async()=>cache},
    Request:class { constructor(path,opts){this.url=new URL(path,scope).href;this.cache=opts.cache;} }
  });
  let ready;
  handlers.install({waitUntil:p=>{ready=p;}});
  assert.ok(ready);
  await ready;
  assert.deepEqual([...stored.keys()].sort(),[scope,...assets.map(path=>scope+path)].sort());
  for (const url of stored.keys()) {
    let result;
    handlers.fetch({request:{url,method:'GET'},respondWith:p=>{result=p;}});
    assert.equal(await result,'hit',url);
  }
});

test('Node --check 验证 '+(scripts.length+1)+' 个 JS 文件',()=>{
  for (const path of [...scripts,'sw.js']) execFileSync(process.execPath,['--check',fileURLToPath(file(path))]);
});

for (const {name,run} of checks) {
  await run();
  console.log('PASS', name);
}
console.log(checks.length+' / '+checks.length+' passed');
