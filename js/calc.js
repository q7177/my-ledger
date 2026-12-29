// All arithmetic and comparisons use integer cents. Only the persisted amounts use yuan.
export const LIMIT = 99999999999; // ¥999,999,999.99
export function cents(value) {
  const match = /^(\d{1,9})(?:\.(\d{0,2}))?$/.exec(String(value));
  if (!match) throw Error('请输入不超过 9 位整数、2 位小数的金额');
  return Number(match[1]) * 100 + Number((match[2] || '').padEnd(2, '0'));
}

export function evaluate(expression) {
  const source = expression.trim().replace(/ *([+-]) */g, '$1');
  if (!/^\d+(?:\.\d{0,2})?(?:[+-]\d+(?:\.\d{0,2})?)*$/.test(source))
    throw Error('请补全金额算式，最多保留两位小数');
  let result = 0;
  for (const part of source.match(/[+-]?\d+\.?\d*/g)) {
    result += (part[0] === '-' ? -1 : 1) * cents(part.replace(/^[+-]/, ''));
    if (!Number.isSafeInteger(result)) throw Error('金额过大');
  }
  return result;
}

export function expense(expression) {
  const result = evaluate(expression);
  if (result <= 0 || result > LIMIT) throw Error('支出须大于 0 且不超过 999,999,999.99 元');
  return result / 100;
}

export function press(source, key) {
  if (key === 'back') return source.slice(0, -1);
  if (source.length >= 60) return source;
  if (/^[+-]$/.test(key)) return source ? source.replace(/[+-]$/, '') + key : '';
  const term = source.split(/[+-]/).pop();
  if (key === '.') return term.includes('.') ? source : source + (term ? '.' : '0.');
  if (!/^\d$/.test(key) || (term.includes('.') ? /\.\d\d$/.test(term) : term.length >= 9)) return source;
  return (term === '0' ? source.slice(0, -1) : source) + key;
}

export function budget(amount, spent) {
  if (!(amount > 0)) return null;
  const limit = cents(amount);
  const remaining = limit - spent;
  return { limit, remaining, over: remaining < 0, percent: Math.min(100, 100 * spent / limit),
    color: remaining < 0 ? '#EF4444' : '#10B981' };
}

const format = new Intl.NumberFormat('zh-CN', {minimumFractionDigits:2, maximumFractionDigits:2});
export const number = value => format.format(value / 100);
export const money = value => (value < 0 ? '-' : '') + '¥' + number(Math.abs(value));
