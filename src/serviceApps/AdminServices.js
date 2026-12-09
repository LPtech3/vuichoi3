// Tab "Dịch Vụ" trong trang Admin:
//  - Theo dõi trực tiếp xe nào đang chạy, còn bao nhiêu phút (dữ liệu từ app Quản lý xe)
//  - Doanh thu + hóa đơn hôm nay của 2 app
//  - Mở thẳng 2 app ở chế độ Admin để quản lý giá, xe, dịch vụ, thống kê...
import React, { useEffect, useMemo, useState } from 'react';
import { Car, Watch, ExternalLink, RefreshCcw, Receipt } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { fmtMoney, fmtDate } from './common';
import CarApp from './CarApp';
import BraceletApp from './BraceletApp';

const APPS = {
  qlxe: { label: 'Quản lý xe', icon: Car, color: '#2563eb' },
  qlvt: { label: 'Quản lý nhà phao - câu cá', icon: Watch, color: '#9333ea' },
};

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

const two = (n) => String(n).padStart(2, '0');
const carState = (car, now) => {
  if (car.status === 'broken') return { text: 'Bị hỏng', color: '#B71C1C', bg: '#FFCDD2', order: 3 };
  if ((car.status === 'running' || car.status === 'expired') && car.startTime) {
    const end = new Date(car.startTime).getTime() + (car.durationInMinutes || 0) * 60000;
    const ms = end - now;
    if (ms <= 0) {
      const over = Math.floor(-ms / 60000);
      return { text: `Hết giờ${over ? ` (quá ${over} phút)` : ''}`, color: '#fff', bg: '#FB8C00', order: 0, end };
    }
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    return {
      text: `Còn ${h ? two(h) + ':' : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`,
      color: '#E65100',
      bg: '#FFF9C4',
      order: 1,
      end,
    };
  }
  return { text: 'Sẵn sàng', color: '#2E7D32', bg: '#E8F5E9', order: 2 };
};

export default function AdminServices() {
  const [open, setOpen] = useState(null); // 'qlxe' | 'qlvt'
  const [cars, setCars] = useState([]);
  const [types, setTypes] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const [loadedAt, setLoadedAt] = useState(null);

  const load = async () => {
    const [kv, inv] = await Promise.all([
      supabase.from('service_kv').select('key,value').eq('app', 'qlxe').in('key', ['cars', 'car_types']),
      supabase
        .from('service_invoices')
        .select('app,data')
        .gte('inv_date', startOfToday().toISOString())
        .order('inv_date', { ascending: false }),
    ]);
    if (kv.error || inv.error) {
      setError((kv.error || inv.error).message);
      return;
    }
    setError('');
    const get = (k) => (kv.data.find((r) => r.key === k) || {}).value || [];
    setCars(get('cars'));
    setTypes(get('car_types'));
    setInvoices(inv.data.map((r) => ({ app: r.app, ...r.data })));
    setLoadedAt(new Date());
  };

  useEffect(() => {
    if (open) return undefined;
    load();
    const channel = supabase
      .channel(`admin_services_${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_kv' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_invoices' }, load)
      .subscribe();
    const poll = setInterval(load, 30000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      supabase.removeChannel(channel);
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [open]);

  const carRows = useMemo(
    () =>
      cars
        .map((c) => ({ car: c, type: types.find((t) => t.id === c.carTypeId), st: carState(c, now) }))
        .sort((a, b) => a.st.order - b.st.order || (a.st.end || 0) - (b.st.end || 0)),
    [cars, types, now]
  );
  const count = (o) => carRows.filter((r) => r.st.order === o).length;

  const summary = (app) => {
    const list = invoices.filter((i) => i.app === app);
    return { n: list.length, sum: list.reduce((s, i) => s + (Number(i.finalAmount) || 0), 0) };
  };

  if (open) {
    const App = open === 'qlxe' ? CarApp : BraceletApp;
    return (
      <div className="fixed inset-0 z-[60] bg-slate-50 overflow-auto">
        <App onLogout={() => setOpen(null)} startAdmin exitLabel="Quay lại trang Admin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-red-50 text-red-700 border border-red-200 rounded-xl p-3 text-sm">
          Không tải được dữ liệu dịch vụ: {error}
        </div>
      )}

      <div className="grid sm:grid-cols-2 gap-4">
        {Object.entries(APPS).map(([id, a]) => {
          const s = summary(id);
          return (
            <div key={id} className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2 rounded-xl" style={{ background: a.color + '1a', color: a.color }}>
                  <a.icon size={24} />
                </div>
                <h3 className="font-bold text-lg text-slate-800">{a.label}</h3>
              </div>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="text-sm text-slate-500">Doanh thu hôm nay</div>
                  <div className="text-2xl font-bold text-green-600">{fmtMoney(s.sum)}</div>
                  <div className="text-sm text-slate-500">{s.n} hóa đơn</div>
                </div>
                <button
                  onClick={() => setOpen(id)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl text-white font-bold text-sm"
                  style={{ background: a.color }}
                >
                  <ExternalLink size={16} /> Mở app quản lý
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
            <Car size={20} /> Xe đang chạy
          </h3>
          <div className="flex items-center gap-3 text-sm">
            <span className="px-2 py-1 rounded-lg bg-yellow-100 text-orange-700 font-bold">Đang chạy: {count(1)}</span>
            <span className="px-2 py-1 rounded-lg bg-orange-100 text-orange-700 font-bold">Hết giờ: {count(0)}</span>
            <span className="px-2 py-1 rounded-lg bg-green-50 text-green-700 font-bold">Sẵn sàng: {count(2)}</span>
            {count(3) > 0 && <span className="px-2 py-1 rounded-lg bg-red-50 text-red-700 font-bold">Hỏng: {count(3)}</span>}
            <button onClick={load} className="p-2 text-slate-500 hover:text-blue-600" title="Tải lại">
              <RefreshCcw size={16} />
            </button>
          </div>
        </div>
        {carRows.length === 0 ? (
          <p className="text-slate-500 text-sm">Chưa có xe nào. Bấm "Mở app quản lý" ở Quản lý xe để thêm xe.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {carRows.map(({ car, type, st }) => (
              <div key={car.id} className="rounded-xl p-3 border border-black/5" style={{ background: st.bg }}>
                <div className="font-bold text-slate-800 truncate">{car.name}</div>
                <div className="text-xs text-slate-500 truncate">{type ? type.name : ''}</div>
                <div className="font-bold mt-1" style={{ color: st.order === 0 ? '#E65100' : st.color }}>{st.text}</div>
                {st.end && (
                  <div className="text-xs text-slate-500">
                    {fmtDate(car.startTime, 'HH:mm')} → {fmtDate(new Date(st.end), 'HH:mm')} ({car.durationInMinutes} phút)
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
        {loadedAt && <div className="text-xs text-slate-400 mt-3">Tự cập nhật trực tiếp. Lần tải gần nhất: {fmtDate(loadedAt, 'HH:mm:ss')}</div>}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5">
        <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2 mb-3">
          <Receipt size={20} /> Hóa đơn hôm nay
        </h3>
        {invoices.length === 0 ? (
          <p className="text-slate-500 text-sm">Chưa có hóa đơn nào hôm nay.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-500 border-b">
                  <th className="py-2 pr-3">Giờ</th>
                  <th className="py-2 pr-3">App</th>
                  <th className="py-2 pr-3">Mã HĐ</th>
                  <th className="py-2 pr-3">Nội dung</th>
                  <th className="py-2 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {invoices.slice(0, 100).map((i) => (
                  <tr key={i.app + i.id} className="border-b last:border-0">
                    <td className="py-2 pr-3 whitespace-nowrap">{fmtDate(i.date, 'HH:mm')}</td>
                    <td className="py-2 pr-3 whitespace-nowrap" style={{ color: APPS[i.app]?.color }}>{APPS[i.app]?.label}</td>
                    <td className="py-2 pr-3 whitespace-nowrap font-mono text-xs">{i.id}</td>
                    <td className="py-2 pr-3">
                      {i.carTypeName}
                      {i.carId ? ` – ${i.carId}` : ''}
                      {i.duration ? ` (${i.duration} phút)` : ''}
                      {i.quantity > 1 ? ` x${i.quantity}` : ''}
                    </td>
                    <td className="py-2 text-right font-bold whitespace-nowrap">{fmtMoney(i.finalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
