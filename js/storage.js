import { initial } from './model.js';

let db;
let revision = 0;
export const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('jianji:' + new URL('.',import.meta.url).href) : null;

export async function openLedger() {
  db = await new Promise((resolve,reject) => {
    const request = indexedDB.open('jianji:' + new URL('.',import.meta.url).pathname, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('settings');
      request.result.createObjectStore('records',{keyPath:'id'});
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  db.onversionchange = () => db.close();
  return read();
}

export function read() {
  return new Promise((resolve,reject) => {
    const tx = db.transaction(['settings','records']);
    const settings = tx.objectStore('settings').get('config');
    const records = tx.objectStore('records').getAll();
    tx.oncomplete = () => {
      revision = settings.result?.revision ?? 0;
      resolve({...settings.result?.config || initial(),records:records.result});
    };
    tx.onabort = () => reject(tx.error);
  });
}

// A single transaction protects renames, imports and configuration changes across tabs.
export function write(previous, next) {
  return new Promise((resolve,reject) => {
    const tx = db.transaction(['settings','records'],'readwrite');
    const settings = tx.objectStore('settings');
    const store = tx.objectStore('records');
    const current = settings.get('config');
    let stale = false;
    current.onsuccess = () => {
      if ((current.result?.revision ?? 0) !== revision) {
        stale = true;
        tx.abort();
        return;
      }
      const {records,...config} = next;
      settings.put({revision:revision+1,config},'config');
      if (records === previous.records) return;
      const before = new Map(previous.records.map(r => [r.id,r]));
      for (const row of records) {
        if (row !== before.get(row.id)) store.put(row);
        before.delete(row.id);
      }
      for (const id of before.keys()) store.delete(id);
    };
    tx.oncomplete = () => {
      revision++;
      channel?.postMessage(revision);
      resolve();
    };
    tx.onabort = () => reject(Error(stale ? '其他页面已更新账本，请刷新后重试' : '未能保存，请检查本机存储空间和权限'));
  });
}
