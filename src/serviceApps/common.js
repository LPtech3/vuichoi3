// Phần dùng chung cho 2 ứng dụng chuyển từ Flutter sang web:
//  - Quản lý xe (QLDV1)          -> tài khoản role 'app_qlxe'
//  - Quản lý vòng tay (QLDV3)    -> tài khoản role 'app_qlvongtay'
// Dữ liệu lưu trong trình duyệt của từng máy (giống SharedPreferences trên app cũ)
// và đồng bộ hóa đơn lên Google Sheet qua Google Apps Script như trước.

export const DEFAULT_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbzoKZkZopBhAcDCBOXUEi7ZTT5xKRooWZshGma54I3AMDUsE4d3Mhz8ZNF00xPJpEsl/exec';

// ---------- Lưu trữ theo từng app ----------
export const createStore = (prefix) => {
  const k = (key) => `${prefix}.${key}`;
  return {
    get(key, fallback = null) {
      try {
        const raw = localStorage.getItem(k(key));
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      localStorage.setItem(k(key), JSON.stringify(value));
    },
    remove(key) {
      localStorage.removeItem(k(key));
    },
    exportAll() {
      const out = {};
      for (let i = 0; i < localStorage.length; i++) {
        const full = localStorage.key(i);
        if (full.startsWith(prefix + '.')) out[full.slice(prefix.length + 1)] = localStorage.getItem(full);
      }
      return out;
    },
    importAll(data) {
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const full = localStorage.key(i);
        if (full.startsWith(prefix + '.')) toRemove.push(full);
      }
      toRemove.forEach((x) => localStorage.removeItem(x));
      Object.entries(data).forEach(([key, raw]) => localStorage.setItem(k(key), raw));
    },
  };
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

// ---------- Đồng bộ Google Sheet ----------
// Apps Script đọc e.parameter nên gửi dạng form-urlencoded.
// Dùng no-cors: trình duyệt không đọc được phản hồi, nhưng nếu lỗi mạng
// fetch sẽ ném lỗi -> đưa vào hàng đợi để gửi lại sau.
const postForm = async (url, body) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    await fetch(url, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: new URLSearchParams(body).toString(),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(t);
  }
};

export const createSyncService = (store, toSheetBody) => {
  const getUrl = () => store.get('google_script_url', null) || DEFAULT_SCRIPT_URL;
  const queueKey = 'unsynced_invoices';

  const enqueue = (invoice) => {
    const q = store.get(queueKey, []);
    if (!q.some((x) => x.id === invoice.id)) {
      q.push(invoice);
      store.set(queueKey, q);
    }
  };

  const syncInvoice = async (invoice) => {
    if (!navigator.onLine) return enqueue(invoice);
    try {
      await postForm(getUrl(), toSheetBody(invoice));
    } catch {
      enqueue(invoice);
    }
  };

  const syncUnsynced = async () => {
    const q = store.get(queueKey, []);
    if (!q.length || !navigator.onLine) return;
    const existing = new Set(store.get('invoices', []).map((i) => i.id));
    const done = new Set();
    for (const inv of q) {
      if (!existing.has(inv.id)) {
        done.add(inv.id);
        continue;
      }
      try {
        await postForm(getUrl(), toSheetBody(inv));
        done.add(inv.id);
      } catch {
        /* thử lại lần sau */
      }
    }
    if (done.size) store.set(queueKey, store.get(queueKey, []).filter((x) => !done.has(x.id)));
  };

  const deleteInvoice = (invoice) => {
    postForm(getUrl(), { action: 'delete', id: invoice.id, date: invoice.date }).catch(() => {});
  };

  return { syncInvoice, syncUnsynced, deleteInvoice, getUrl };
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
