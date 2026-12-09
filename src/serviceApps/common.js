// Phần dùng chung cho 2 ứng dụng chuyển từ Flutter sang web:
//  - Quản lý xe (QLDV1)          -> tài khoản role 'app_qlxe'      -> app 'qlxe'
//  - Quản lý trò chơi (QLDV3)    -> tài khoản role 'app_qltrochoi' -> app 'qlvt' (mã lưu dữ liệu giữ nguyên)
// Dữ liệu lưu chung trên Supabase (cùng cơ sở dữ liệu với web quản lý):
//  - service_kv: cài đặt + trạng thái (xe, giá, đồ uống, mật khẩu, số đếm hóa đơn...)
//  - service_invoices: hóa đơn (thay cho Google Sheet trước đây)
// localStorage chỉ còn là bộ nhớ tạm để app chạy được khi mất mạng.
import { supabase } from '../supabaseClient';

// Các khóa chỉ để ở máy: hóa đơn nằm ở bảng service_invoices riêng.
const LOCAL_ONLY = new Set(['invoices', 'unsynced_invoices', 'pending_kv', 'google_script_url']);

export const invoiceRow = (app, inv) => ({
  app,
  id: inv.id,
  inv_date: new Date(inv.date).toISOString(),
  final_amount: Number(inv.finalAmount) || 0,
  data: inv,
});

// ---------- Lưu trữ theo từng app ----------
export const createStore = (prefix) => {
  const app = prefix;
  const k = (key) => `${prefix}.${key}`;
  const readLocal = (key, fallback = null) => {
    try {
      const raw = localStorage.getItem(k(key));
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  };
  const writeLocal = (key, value) => localStorage.setItem(k(key), JSON.stringify(value));

  const listeners = new Set();
  const notify = (key) => listeners.forEach((fn) => fn(key));
  const lastLocalWrite = {}; // key -> thời điểm ghi ở máy này (bỏ qua tiếng vọng realtime)
  const timers = {};
  let channel = null;

  const markPending = (key, on) => {
    const p = new Set(readLocal('pending_kv', []));
    if (on) p.add(key);
    else p.delete(key);
    writeLocal('pending_kv', [...p]);
  };

  const pushKey = async (key) => {
    const value = readLocal(key, null);
    const { error } = await supabase
      .from('service_kv')
      .upsert({ app, key, value, updated_at: new Date().toISOString() });
    markPending(key, !!error);
    return !error;
  };

  const pushPending = async () => {
    for (const key of readLocal('pending_kv', [])) await pushKey(key);
  };

  const store = {
    app,
    get: readLocal,
    set(key, value) {
      writeLocal(key, value);
      if (LOCAL_ONLY.has(key)) return;
      lastLocalWrite[key] = Date.now();
      markPending(key, true);
      clearTimeout(timers[key]);
      timers[key] = setTimeout(() => pushKey(key), 250);
    },
    remove(key) {
      localStorage.removeItem(k(key));
      if (LOCAL_ONLY.has(key)) return;
      lastLocalWrite[key] = Date.now();
      supabase.from('service_kv').delete().match({ app, key }).then(() => {});
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    // Gọi 1 lần khi mở app: lấy dữ liệu chung từ Supabase về máy.
    async init() {
      await pushPending();
      const { data, error } = await supabase.from('service_kv').select('key,value').eq('app', app);
      if (error) return { offline: true };
      const pending = new Set(readLocal('pending_kv', []));
      if (!data.length) {
        // Lần đầu: đưa dữ liệu đang có ở máy này lên chung
        const rows = Object.keys(this.exportAll())
          .filter((key) => !LOCAL_ONLY.has(key))
          .map((key) => ({ app, key, value: readLocal(key, null) }));
        if (rows.length) await supabase.from('service_kv').upsert(rows);
        const localInv = readLocal('invoices', []);
        if (localInv.length) await supabase.from('service_invoices').upsert(localInv.map((i) => invoiceRow(app, i)));
      } else {
        data.forEach((r) => {
          if (!pending.has(r.key)) writeLocal(r.key, r.value);
        });
      }
      // Hóa đơn: giữ ở máy 2 ngày gần nhất + hóa đơn chưa gửi được
      const from = new Date();
      from.setDate(from.getDate() - 1);
      from.setHours(0, 0, 0, 0);
      const inv = await supabase
        .from('service_invoices')
        .select('data')
        .eq('app', app)
        .gte('inv_date', from.toISOString());
      if (!inv.error) {
        const cloud = inv.data.map((r) => r.data);
        const ids = new Set(cloud.map((i) => i.id));
        const unsynced = readLocal('unsynced_invoices', []).filter((i) => !ids.has(i.id));
        writeLocal('invoices', [...cloud, ...unsynced].sort((a, b) => new Date(a.date) - new Date(b.date)));
      }
      this.listen();
      return { offline: false };
    },

    // Nhận thay đổi từ máy khác / từ admin ngay lập tức
    listen() {
      if (channel) return;
      channel = supabase
        .channel(`service_kv_${app}_${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'service_kv', filter: `app=eq.${app}` }, (p) => {
          const row = p.new && p.new.key ? p.new : null;
          if (!row) return;
          if (Date.now() - (lastLocalWrite[row.key] || 0) < 3000) return;
          if (new Set(readLocal('pending_kv', [])).has(row.key)) return;
          if (JSON.stringify(readLocal(row.key, null)) === JSON.stringify(row.value)) return;
          writeLocal(row.key, row.value);
          notify(row.key);
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'service_invoices', filter: `app=eq.${app}` }, (p) => {
          const list = readLocal('invoices', []);
          if (p.eventType === 'DELETE') {
            const id = p.old && p.old.id;
            if (!id || !list.some((i) => i.id === id)) return;
            writeLocal('invoices', list.filter((i) => i.id !== id));
          } else {
            const inv = p.new && p.new.data;
            if (!inv || list.some((i) => i.id === inv.id && JSON.stringify(i) === JSON.stringify(inv))) return;
            writeLocal('invoices', [...list.filter((i) => i.id !== inv.id), inv]);
          }
          notify('invoices');
        })
        .subscribe();
    },
    stop() {
      if (channel) supabase.removeChannel(channel);
      channel = null;
    },

    exportAll() {
      const out = {};
      for (let i = 0; i < localStorage.length; i++) {
        const full = localStorage.key(i);
        if (full.startsWith(prefix + '.')) out[full.slice(prefix.length + 1)] = localStorage.getItem(full);
      }
      return out;
    },
    // Phục hồi từ file sao lưu: ghi vào máy rồi đưa lên Supabase
    async importAll(data) {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const full = localStorage.key(i);
        if (full.startsWith(prefix + '.')) toRemove.push(full);
      }
      toRemove.forEach((x) => localStorage.removeItem(x));
      Object.entries(data).forEach(([key, raw]) => localStorage.setItem(k(key), raw));
      const rows = Object.keys(data)
        .filter((key) => !LOCAL_ONLY.has(key))
        .map((key) => ({ app, key, value: readLocal(key, null) }));
      if (rows.length) {
        const { error } = await supabase.from('service_kv').upsert(rows);
        if (error) throw new Error('Không lưu được lên máy chủ: ' + error.message);
      }
      const inv = readLocal('invoices', []);
      if (inv.length) await supabase.from('service_invoices').upsert(inv.map((i) => invoiceRow(app, i)));
    },
  };
  return store;
};

// ---------- Định dạng ----------
const pad = (n, len = 2) => String(n).padStart(len, '0');

export const fmtMoney = (v, symbol = '₫') =>
  `${Math.round(Number(v) || 0).toLocaleString('vi-VN')} ${symbol}`.trim();

export const fmtCompact = (v) => {
  const n = Number(v) || 0;
  if (n >= 1e9) return `${+(n / 1e9).toFixed(1)} T`;
  if (n >= 1e6) return `${+(n / 1e6).toFixed(1)} Tr`;
  if (n >= 1e3) return `${+(n / 1e3).toFixed(0)} N`;
  return String(n);
};

export const fmtDate = (d, pattern) => {
  const dt = d instanceof Date ? d : new Date(d);
  const map = {
    yyyy: dt.getFullYear(),
    yy: pad(dt.getFullYear() % 100),
    MM: pad(dt.getMonth() + 1),
    dd: pad(dt.getDate()),
    HH: pad(dt.getHours()),
    mm: pad(dt.getMinutes()),
    ss: pad(dt.getSeconds()),
  };
  return pattern.replace(/yyyy|yy|MM|dd|HH|mm|ss/g, (t) => map[t]);
};

// Giống DateTime.toIso8601String() của Dart (giờ địa phương, không có 'Z')
export const localIso = (d = new Date()) =>
  `${fmtDate(d, 'yyyy-MM-dd')}T${fmtDate(d, 'HH:mm:ss')}.${pad(d.getMilliseconds(), 3)}`;

export const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export const uid = () => `${Date.now()}${Math.floor(Math.random() * 1000)}`;

// ---------- Sinh mã hóa đơn theo ngày ----------
export const createInvoiceIdGenerator = (store, prefix) => {
  const counterKey = () => `invoice_counter_${fmtDate(new Date(), 'ddMMyy')}`;
  return {
    next() {
      const key = counterKey();
      const n = (store.get(key, 0) || 0) + 1;
      store.set(key, n);
      return `${prefix}-${fmtDate(new Date(), 'ddMMyy')}${pad(n, 4)}`;
    },
    // Số đầu ca: hóa đơn kế tiếp sẽ mang số `start`
    setStartingNumber(start) {
      if (!(start > 0)) return;
      store.set(counterKey(), start - 1);
    },
    isFirstOfDay() {
      return (store.get(counterKey(), 0) || 0) === 0;
    },
    current() {
      return store.get(counterKey(), 0) || 0;
    },
  };
};

// ---------- Ai đang thao tác (để lại dấu vết) ----------
// App.js gọi setActor(user) khi đăng nhập; mọi hóa đơn và thao tác đều ghi lại tài khoản này.
let actor = null;
export const setActor = (u) => {
  actor = u ? { id: u.id, name: u.name, username: u.username } : null;
};
export const getActor = () => actor;
// Gắn vào hóa đơn: nhân viên nào tạo
export const stamp = () => (actor ? { staffId: actor.id, staffName: actor.name, staffUsername: actor.username } : {});

// Nhật ký thao tác (bảng service_logs: chỉ thêm + xem, web không sửa/xóa được).
// Mất mạng thì để ở máy, có mạng lại gửi tiếp.
const LOG_QUEUE = 'service_logs_pending';
const readLogQueue = () => {
  try { return JSON.parse(localStorage.getItem(LOG_QUEUE)) || []; } catch { return []; }
};
const flushLogs = async () => {
  const q = readLogQueue();
  if (!q.length) return;
  try {
    const { error } = await supabase.from('service_logs').insert(q);
    if (!error) {
      const sent = new Set(q.map((x) => x.at));
      localStorage.setItem(LOG_QUEUE, JSON.stringify(readLogQueue().filter((x) => !sent.has(x.at))));
    }
  } catch {
    /* thử lại lần sau */
  }
};
export const logAction = (app, action, text, extra = {}) => {
  const row = {
    at: new Date().toISOString(),
    app,
    user_id: actor ? actor.id : null,
    user_name: actor ? actor.name : 'Không rõ',
    action,
    detail: { text, username: actor ? actor.username : null, ...extra },
  };
  localStorage.setItem(LOG_QUEUE, JSON.stringify([...readLogQueue(), row]));
  flushLogs();
};
if (typeof window !== 'undefined') window.addEventListener('online', flushLogs);

// ---------- Lưu hóa đơn lên Supabase ----------
// Mất mạng thì đưa vào hàng đợi, có mạng lại sẽ gửi tiếp.
export const createSyncService = (store) => {
  const app = store.app;
  const queueKey = 'unsynced_invoices';

  const enqueue = (invoice) => {
    const q = store.get(queueKey, []);
    if (!q.some((x) => x.id === invoice.id)) {
      q.push(invoice);
      store.set(queueKey, q);
    }
  };

  const syncInvoice = async (invoice) => {
    try {
      const { error } = await supabase.from('service_invoices').upsert(invoiceRow(app, invoice));
      if (error) enqueue(invoice);
    } catch {
      enqueue(invoice);
    }
  };

  const syncUnsynced = async () => {
    const q = store.get(queueKey, []);
    if (!q.length) return;
    const existing = new Set(store.get('invoices', []).map((i) => i.id));
    const rows = q.filter((inv) => existing.has(inv.id)).map((inv) => invoiceRow(app, inv));
    try {
      if (rows.length) {
        const { error } = await supabase.from('service_invoices').upsert(rows);
        if (error) return;
      }
      const sent = new Set(q.map((x) => x.id));
      store.set(queueKey, store.get(queueKey, []).filter((x) => !sent.has(x.id)));
    } catch {
      /* thử lại lần sau */
    }
  };

  const deleteInvoice = async (invoice) => {
    const { error } = await supabase.from('service_invoices').delete().match({ app, id: invoice.id });
    if (error) throw new Error(error.message);
  };

  // Lấy hóa đơn trong khoảng thời gian (dùng cho thống kê tháng / năm)
  const fetchRange = async (from, to) => {
    const out = [];
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase
        .from('service_invoices')
        .select('data')
        .eq('app', app)
        .gte('inv_date', from.toISOString())
        .lt('inv_date', to.toISOString())
        .order('inv_date')
        .range(offset, offset + 999);
      if (error) throw new Error(error.message);
      out.push(...data.map((r) => r.data));
      if (data.length < 1000) break;
    }
    return out;
  };

  return { syncInvoice, syncUnsynced, deleteInvoice, fetchRange };
};

// ---------- Sao lưu / phục hồi ----------
export const downloadBackup = (store, appName) => {
  const data = store.exportAll();
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `backup-${appName}-${fmtDate(new Date(), 'yyyyMMdd-HHmmss')}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

export const readBackupFile = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = JSON.parse(r.result);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('bad');
        resolve(data);
      } catch {
        reject(new Error('File sao lưu không hợp lệ.'));
      }
    };
    r.onerror = () => reject(new Error('Không đọc được file.'));
    r.readAsText(file);
  });
