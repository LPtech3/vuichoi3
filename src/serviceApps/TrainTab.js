// Tab TÀU LỬA (app Quản lý trò chơi)
// 1 lượt chạy: nhân viên bấm từng ghế cho từng khách (chọn loại giá: trẻ em / người lớn...)
// -> Xong: chụp ảnh toa tàu để giám sát (ảnh nén nhẹ, máy chủ giữ 4 ngày)
// -> Bắt đầu chạy: tạo hóa đơn của lượt, đếm ngược số phút admin cài.
// Admin cài: số toa, số hàng mỗi toa (1 hàng 2 ghế), số phút 1 lượt, các loại giá.
import React, { useEffect, useRef, useState } from 'react';
import { Camera, RotateCcw, Play, Settings, Trash2, Plus, Printer, TrainFront, Square, Clock, Users } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { fmtMoney, fmtDate, localIso, stamp, logAction, uid } from './common';
import { Modal, Btn, Field, inputCls } from './ui';

const SEATS_PER_ROW = 2;
const PRICE_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ec4899', '#8b5cf6', '#ef4444'];
export const DEFAULT_TRAIN = {
  cars: 3,
  rows: 2,
  rowsPerCar: [1, 2, 2], // toa 1 (đầu tàu) 1 hàng, các toa sau 2 hàng
  minutes: 10,
  prices: [
    { id: 'tre-em', name: 'Trẻ em', price: 30000, color: PRICE_COLORS[0] },
    { id: 'nguoi-lon', name: 'Người lớn', price: 50000, color: PRICE_COLORS[1] },
  ],
};
const TRAIN_TYPE = 'Tàu Lửa';
const PHOTO_QUEUE = 'qlvt.train_photo_pending';

// Nén ảnh: cạnh dài tối đa 800px, JPEG chất lượng 0.6 (khoảng 50-100KB)
const compressImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 800 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.6));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Không đọc được ảnh')); };
    img.src = url;
  });

// Gửi ảnh lên máy chủ; mất mạng thì để ở máy, lần sau gửi tiếp
const readQueue = () => { try { return JSON.parse(localStorage.getItem(PHOTO_QUEUE)) || []; } catch { return []; } };
const flushPhotos = async () => {
  const q = readQueue();
  if (!q.length) return;
  const left = [];
  for (const row of q) {
    const { error } = await supabase.from('train_photos').insert(row);
    if (error) left.push(row);
  }
  localStorage.setItem(PHOTO_QUEUE, JSON.stringify(left));
};
const savePhoto = (row) => {
  localStorage.setItem(PHOTO_QUEUE, JSON.stringify([...readQueue(), row]));
  return flushPhotos();
};

const seatKey = (c, r, s) => `${c}-${r}-${s}`;
// Số hàng của toa thứ c (mỗi toa cài riêng; cấu hình cũ chỉ có 1 số chung)
const rowsOf = (cfg, c) => Number((cfg.rowsPerCar || [])[c - 1]) || cfg.rows || 1;
const capacityOf = (cfg) => Array.from({ length: cfg.cars }, (_, i) => rowsOf(cfg, i + 1)).reduce((a, b) => a + b, 0) * SEATS_PER_ROW;
const countBy = (seats, prices) =>
  prices.map((p) => ({ ...p, n: Object.values(seats).filter((v) => v === p.id).length })).filter((p) => p.n > 0);
const summaryText = (counts) => counts.map((p) => `${p.n} ${p.name.toLowerCase()}`).join(', ');

// ---------- Sơ đồ toa tàu ----------
const TrainMap = ({ cfg, seats, priceOf, onSeat, readOnly }) => (
  <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
    {Array.from({ length: cfg.cars }, (_, ci) => {
      const c = ci + 1;
      const used = Object.keys(seats).filter((k) => k.startsWith(`${c}-`)).length;
      return (
        <div key={c} className="snap-start shrink-0 bg-white rounded-2xl border-2 border-slate-200 p-2.5 shadow-sm">
          <div className="flex items-center justify-between mb-2 px-1 gap-3">
            <span className="font-bold text-slate-700 text-sm flex items-center gap-1">{c === 1 ? <TrainFront size={16} /> : null} Toa {c}</span>
            <span className="text-xs text-slate-400">{used}/{rowsOf(cfg, c) * SEATS_PER_ROW}</span>
          </div>
          <div className="space-y-1.5">
            {Array.from({ length: rowsOf(cfg, c) }, (_, ri) => (
              <div key={ri} className="flex items-center gap-1.5">
                <span className="w-4 text-[10px] text-slate-300 text-right">{ri + 1}</span>
                {Array.from({ length: SEATS_PER_ROW }, (_, si) => {
                  const k = seatKey(c, ri + 1, si + 1);
                  const p = seats[k] ? priceOf(seats[k]) : null;
                  return (
                    <button
                      key={si}
                      disabled={readOnly}
                      onClick={() => onSeat(k)}
                      className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl border-2 text-[10px] font-bold leading-tight transition-transform active:scale-95 ${p ? 'text-white border-transparent shadow' : 'bg-slate-50 border-dashed border-slate-300 text-slate-300'}`}
                      style={p ? { background: p.color } : undefined}
                    >
                      {p ? p.name : '+'}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      );
    })}
  </div>
);

// ---------- Admin: cài đặt tàu ----------
const TrainSettings = ({ cfg, onSave, onClose }) => {
  const num = (v, min, max) => Math.max(min, Math.min(max, parseInt(String(v).replace(/\D/g, ''), 10) || min));
  const [f, setF] = useState(() => {
    const x = JSON.parse(JSON.stringify(cfg));
    x.rowsPerCar = Array.from({ length: x.cars }, (_, i) => rowsOf(cfg, i + 1));
    return x;
  });
  const nCars = num(f.cars, 1, 20);
  // Đổi số toa: giữ số hàng các toa cũ, toa mới lấy theo toa cuối
  const setCars = (v) => setF((x) => {
    const n = num(v, 1, 20);
    const last = x.rowsPerCar[x.rowsPerCar.length - 1] || 2;
    const rowsPerCar = Array.from({ length: n }, (_, i) => (x.rowsPerCar[i] !== undefined ? x.rowsPerCar[i] : last));
    return { ...x, cars: v, rowsPerCar };
  });
  const setRows = (i, v) => setF((x) => ({ ...x, rowsPerCar: x.rowsPerCar.map((r, j) => (j === i ? v : r)) }));
  const rowsList = Array.from({ length: nCars }, (_, i) => num(f.rowsPerCar[i], 1, 20));
  const setPrice = (i, patch) => setF((x) => ({ ...x, prices: x.prices.map((p, j) => (j === i ? { ...p, ...patch } : p)) }));
  return (
    <Modal
      title="Cài đặt tàu lửa"
      onClose={onClose}
      actions={
        <>
          <Btn kind="ghost" onClick={onClose}>Hủy</Btn>
          <Btn onClick={() => {
            const prices = f.prices.filter((p) => p.name.trim()).map((p) => ({ ...p, name: p.name.trim(), price: Number(String(p.price).replace(/\D/g, '')) || 0 }));
            if (!prices.length) return;
            onSave({ cars: nCars, rows: Math.max(...rowsList), rowsPerCar: rowsList, minutes: num(f.minutes, 1, 180), prices });
          }}>Lưu</Btn>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Số toa"><input className={inputCls} inputMode="numeric" value={f.cars} onChange={(e) => setCars(e.target.value)} /></Field>
        <Field label="Phút / lượt"><input className={inputCls} inputMode="numeric" value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} /></Field>
      </div>
      <div className="text-xs font-bold text-slate-500 mb-1">Số hàng từng toa (1 hàng = 2 ghế)</div>
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mb-1">
        {rowsList.map((_, i) => (
          <label key={i} className="flex items-center gap-1.5 border border-slate-300 rounded-lg px-2 py-1.5 bg-white">
            <span className="text-xs font-bold text-slate-500 whitespace-nowrap">Toa {i + 1}</span>
            <input className="w-full min-w-0 text-right font-bold outline-none" inputMode="numeric" value={f.rowsPerCar[i]} onChange={(e) => setRows(i, e.target.value)} />
          </label>
        ))}
      </div>
      <p className="text-xs text-slate-500 mb-3">Tổng {rowsList.reduce((a, b) => a + b, 0)} hàng → {rowsList.reduce((a, b) => a + b, 0) * SEATS_PER_ROW} ghế.</p>
      <div className="text-xs font-bold text-slate-500 mb-1">Loại giá</div>
      <div className="space-y-2">
        {f.prices.map((p, i) => (
          <div key={p.id} className="flex items-center gap-2">
            <span className="w-4 h-8 rounded shrink-0" style={{ background: p.color }} />
            <input className={inputCls + ' flex-1 min-w-0'} placeholder="Tên (VD: Trẻ em)" value={p.name} onChange={(e) => setPrice(i, { name: e.target.value })} />
            <input
              className={inputCls + ' !w-28 text-right'}
              inputMode="numeric"
              value={p.price === '' ? '' : Number(String(p.price).replace(/\D/g, '') || 0).toLocaleString('vi-VN')}
              onChange={(e) => setPrice(i, { price: e.target.value.replace(/\D/g, '') })}
            />
            <button onClick={() => setF((x) => ({ ...x, prices: x.prices.filter((_, j) => j !== i) }))} className="p-2 text-red-500" title="Xóa loại giá"><Trash2 size={18} /></button>
          </div>
        ))}
      </div>
      <button
        onClick={() => setF((x) => ({ ...x, prices: [...x.prices, { id: uid(), name: '', price: '', color: PRICE_COLORS[x.prices.length % PRICE_COLORS.length] }] }))}
        className="mt-2 flex items-center gap-1 text-sm font-bold text-blue-600"
      >
        <Plus size={16} /> Thêm loại giá
      </button>
    </Modal>
  );
};

// ---------- Chụp ảnh toa trước khi chạy ----------
const PhotoStep = ({ counts, total, minutes, onCancel, onStart }) => {
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  const pick = () => inputRef.current && inputRef.current.click();
  const onFile = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try { setPhoto(await compressImage(file)); } catch { /* bỏ qua */ }
    setBusy(false);
  };
  return (
    <div className="fixed inset-0 z-[150] bg-slate-900 flex flex-col text-white">
      <input ref={inputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />
      <div className="p-4 flex items-center justify-between">
        <div>
          <div className="font-bold text-lg">Chụp ảnh toa tàu</div>
          <div className="text-sm text-slate-300">{summaryText(counts)} · {fmtMoney(total)} · {minutes} phút</div>
        </div>
        <button onClick={onCancel} className="px-3 py-2 rounded-lg text-slate-300 hover:bg-white/10 text-sm font-bold">Quay lại</button>
      </div>
      <div className="flex-1 flex items-center justify-center p-4 min-h-0">
        {photo ? (
          <img src={photo} alt="Ảnh toa tàu" className="max-h-full max-w-full rounded-xl shadow-2xl object-contain" />
        ) : (
          <button onClick={pick} disabled={busy} className="flex flex-col items-center gap-3 text-slate-300">
            <span className="w-24 h-24 rounded-full bg-white/10 flex items-center justify-center"><Camera size={44} /></span>
            <span className="font-bold">{busy ? 'Đang xử lý ảnh...' : 'Bấm để chụp ảnh toàn bộ toa tàu'}</span>
            <span className="text-xs text-slate-400 max-w-xs text-center">Chụp rõ khách đang ngồi trên các toa để giám sát. Ảnh tự xóa sau 4 ngày.</span>
          </button>
        )}
      </div>
      <div className="p-4 grid grid-cols-2 gap-3" style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom))' }}>
        <button onClick={pick} disabled={busy} className="flex items-center justify-center gap-2 py-3.5 rounded-xl bg-white/10 font-bold">
          {photo ? <><RotateCcw size={18} /> Chụp lại</> : <><Camera size={18} /> Chụp ảnh</>}
        </button>
        <button
          onClick={() => onStart(photo)}
          disabled={!photo || busy}
          className="flex items-center justify-center gap-2 py-3.5 rounded-xl bg-emerald-500 font-bold disabled:opacity-40"
        >
          <Play size={18} /> Bắt đầu chạy
        </button>
      </div>
    </div>
  );
};

const two = (n) => String(n).padStart(2, '0');

export default function TrainTab({ store, ids, sync, toast, showBill, makeBill, admin, rev }) {
  const cfg = { ...DEFAULT_TRAIN, ...(store.get('train_config', null) || {}) };
  const run = store.get('train_run', null) || { status: 'boarding', seats: {} };
  const [current, setCurrent] = useState(cfg.prices[0] && cfg.prices[0].id);
  const [photoStep, setPhotoStep] = useState(false);
  const [settings, setSettings] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [, force] = useState(0);
  const priceOf = (id) => cfg.prices.find((p) => p.id === id) || { id, name: '?', price: 0, color: '#94a3b8' };

  useEffect(() => {
    flushPhotos();
    // Dọn ảnh cũ hơn 4 ngày (máy chủ chỉ cho xóa ảnh cũ)
    supabase.from('train_photos').delete().lt('at', new Date(Date.now() - 4 * 86400000).toISOString()).then(() => {});
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!cfg.prices.some((p) => p.id === current) && cfg.prices[0]) setCurrent(cfg.prices[0].id);
  }, [rev, cfg.prices, current]);

  const setRun = (next) => { store.set('train_run', next); force((x) => x + 1); };
  const seats = run.seats || {};
  const counts = countBy(seats, cfg.prices);
  const nGuests = counts.reduce((s, p) => s + p.n, 0);
  const total = counts.reduce((s, p) => s + p.n * p.price, 0);
  const capacity = capacityOf(cfg);

  const onSeat = (k) => {
    if (run.status !== 'boarding') return;
    const next = { ...seats };
    if (next[k] === current) delete next[k];
    else next[k] = current;
    setRun({ ...run, status: 'boarding', seats: next });
  };

  const start = async (photo) => {
    const minutes = cfg.minutes;
    const baseId = ids.next();
    const date = localIso();
    const items = counts.map((p, i) => ({
      id: `${baseId}-${two(i + 1)}`,
      date,
      carTypeName: TRAIN_TYPE,
      carId: p.name,
      quantity: p.n,
      amount: p.n * p.price,
      discountPercent: 0,
      finalAmount: p.n * p.price,
      duration: minutes,
      note: `Lượt tàu ${baseId}`,
      ...stamp(),
    }));
    store.set('invoices', [...store.get('invoices', []), ...items]);
    items.forEach((inv) => sync.syncInvoice(inv));
    const text = summaryText(counts);
    const me = stamp();
    savePhoto({ run_id: baseId, staff_id: me.staffId || null, staff_name: me.staffName || null, seats: nGuests, summary: `${text} – ${fmtMoney(total)}`, image: photo });
    logAction('qlvt', 'Chạy tàu', `Lượt ${baseId}: ${text} – ${fmtMoney(total)} – ${minutes} phút`, { invoiceId: baseId });
    setRun({ status: 'running', seats, startedAt: date, minutes, baseId, total, by: me.staffName || null, items });
    setPhotoStep(false);
    toast(`Tàu bắt đầu chạy · ${minutes} phút`);
  };

  const finish = (early) => {
    if (early) logAction('qlvt', 'Kết thúc tàu sớm', `Lượt ${run.baseId}: kết thúc khi còn ${left}`);
    setRun({ status: 'boarding', seats: {} });
    setConfirmEnd(false);
  };

  // ----- đang chạy -----
  const endAt = run.startedAt ? new Date(run.startedAt).getTime() + (run.minutes || 0) * 60000 : 0;
  const ms = endAt - now;
  const over = run.status === 'running' && ms <= 0;
  const leftSec = Math.max(0, Math.ceil(ms / 1000));
  const left = `${two(Math.floor(leftSec / 60))}:${two(leftSec % 60)}`;
  const pct = run.minutes ? Math.min(100, Math.max(0, 100 - (ms / (run.minutes * 60000)) * 100)) : 0;

  return (
    <div className="max-w-5xl mx-auto p-3 pb-40 space-y-3">
      <div className="flex items-center gap-2">
        <h2 className="font-bold text-lg flex items-center gap-2"><TrainFront size={22} className="text-rose-500" /> Tàu Lửa</h2>
        <span className="text-xs text-slate-500">{cfg.cars} toa · {capacity} ghế · {cfg.minutes} phút/lượt</span>
        {admin && (
          <button onClick={() => setSettings(true)} className="ml-auto flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 text-white text-sm font-bold">
            <Settings size={16} /> Cài đặt tàu
          </button>
        )}
      </div>

      {run.status === 'running' ? (
        <>
          <div className={`rounded-2xl p-5 text-white shadow ${over ? 'bg-rose-600 animate-pulse' : 'bg-emerald-600'}`}>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm opacity-90 flex items-center gap-1"><Clock size={14} /> {over ? 'Hết giờ — cho tàu về' : 'Tàu đang chạy'}</div>
                <div className="text-6xl font-bold font-mono tracking-wider mt-1">{over ? '00:00' : left}</div>
              </div>
              <div className="text-right text-sm">
                <div className="font-bold">Lượt {run.baseId}</div>
                <div className="opacity-90">{fmtDate(run.startedAt, 'HH:mm')} → {fmtDate(new Date(endAt), 'HH:mm')}</div>
                <div className="opacity-90 flex items-center gap-1 justify-end"><Users size={14} /> {nGuests} khách</div>
              </div>
            </div>
            <div className="h-2 bg-white/25 rounded-full mt-4 overflow-hidden"><div className="h-full bg-white rounded-full transition-all" style={{ width: `${pct}%` }} /></div>
          </div>
          <TrainMap cfg={cfg} seats={seats} priceOf={priceOf} onSeat={() => {}} readOnly />
          <div className="grid grid-cols-2 gap-2">
            {makeBill && run.items && (
              <button onClick={() => showBill(makeBill(run.items, run.baseId))} className="flex items-center justify-center gap-2 py-3 rounded-xl bg-white border font-bold text-slate-700">
                <Printer size={18} /> In hóa đơn
              </button>
            )}
            {over ? (
              <button onClick={() => finish(false)} className="col-span-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-blue-600 text-white font-bold">
                <TrainFront size={18} /> Tàu về · Lượt mới
              </button>
            ) : (
              <button onClick={() => setConfirmEnd(true)} className="flex items-center justify-center gap-2 py-3 rounded-xl bg-rose-50 text-rose-600 border border-rose-200 font-bold">
                <Square size={16} /> Kết thúc sớm
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          {/* Chọn loại giá rồi bấm ghế */}
          <div className="flex flex-wrap gap-2">
            {cfg.prices.map((p) => {
              const n = (counts.find((x) => x.id === p.id) || {}).n || 0;
              const on = current === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => setCurrent(p.id)}
                  className={`flex items-center gap-2 pl-2 pr-3 py-2 rounded-xl border-2 font-bold text-sm transition-colors ${on ? 'text-white border-transparent shadow' : 'bg-white text-slate-700 border-slate-200'}`}
                  style={on ? { background: p.color } : undefined}
                >
                  <span className="w-3 h-3 rounded-full border-2 border-white" style={{ background: p.color }} />
                  {p.name} · {fmtMoney(p.price)}
                  {n > 0 && <span className={`ml-1 px-1.5 rounded-md text-xs ${on ? 'bg-white/25' : 'bg-slate-100'}`}>{n}</span>}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-500">Chọn loại giá rồi bấm vào ghế cho từng khách. Bấm lại ghế cùng loại để bỏ.</p>
          <TrainMap cfg={cfg} seats={seats} priceOf={priceOf} onSeat={onSeat} />
        </>
      )}

      {/* Thanh dưới: tổng khách + tiền, nút Xong */}
      {run.status !== 'running' && (
        <div className="sticky bottom-0 -mx-3 bg-white border-t shadow-[0_-2px_10px_rgba(0,0,0,0.06)] p-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs text-slate-500 truncate">{nGuests}/{capacity} ghế{nGuests ? ` · ${summaryText(counts)}` : ''}</div>
            <div className="text-xl font-bold whitespace-nowrap">{fmtMoney(total)}</div>
          </div>
          {nGuests > 0 && <button onClick={() => setRun({ status: 'boarding', seats: {} })} className="shrink-0 p-3 rounded-xl text-slate-400 hover:bg-slate-100" title="Bỏ chọn hết"><Trash2 size={20} /></button>}
          <button
            disabled={!nGuests}
            onClick={() => setPhotoStep(true)}
            className="shrink-0 flex items-center gap-2 px-4 py-3 rounded-xl bg-emerald-600 text-white font-bold disabled:opacity-40"
          >
            <Camera size={18} /> Xong
          </button>
        </div>
      )}

      {photoStep && <PhotoStep counts={counts} total={total} minutes={cfg.minutes} onCancel={() => setPhotoStep(false)} onStart={start} />}
      {settings && (
        <TrainSettings
          cfg={cfg}
          onClose={() => setSettings(false)}
          onSave={(next) => {
            store.set('train_config', next);
            logAction('qlvt', 'Cài đặt tàu', `${next.cars} toa, ${next.rows} hàng/toa, ${next.minutes} phút; giá: ${next.prices.map((p) => `${p.name} ${fmtMoney(p.price)}`).join(', ')}`);
            setSettings(false);
            force((x) => x + 1);
            toast('Đã lưu cài đặt tàu');
          }}
        />
      )}
      {confirmEnd && (
        <Modal
          title="Kết thúc lượt sớm?"
          onClose={() => setConfirmEnd(false)}
          actions={<><Btn kind="ghost" onClick={() => setConfirmEnd(false)}>Hủy</Btn><Btn kind="danger" onClick={() => finish(true)}>Kết thúc</Btn></>}
        >
          Lượt {run.baseId} còn {left}. Kết thúc sớm sẽ được ghi vào nhật ký.
        </Modal>
      )}
    </div>
  );
}
