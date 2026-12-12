// Tab "Dịch Vụ" trong trang Admin. Mỗi app xem riêng:
//  - Quản lý xe: xe đang chạy (trực tiếp), doanh thu + hóa đơn theo ngày, nhật ký thao tác
//  - Quản lý trò chơi (nhà phao, câu cá, tàu lửa...): doanh thu theo trò chơi, hóa đơn, nhật ký
//  - Nút "Mở app" để cài giá, thêm xe / dịch vụ, thống kê, xóa hóa đơn
import React, { useEffect, useMemo, useState } from 'react';
import { Car, FerrisWheel, ExternalLink, RefreshCcw, Receipt, History, TrendingUp, TrainFront, X } from 'lucide-react';
import { supabase } from '../supabaseClient';
import { fmtMoney, fmtDate } from './common';
import CarApp from './CarApp';
import GameApp from './GameApp';
import VNDateInput from '../VNDateInput';

export const APPS = {
  qlxe: { label: 'Quản lý xe', icon: Car, color: '#2563eb', App: CarApp },
  qlvt: { label: 'Quản lý trò chơi', icon: FerrisWheel, color: '#9333ea', App: GameApp },
};

const todayStr = () => fmtDate(new Date(), 'yyyy-MM-dd');
const dayRange = (day) => {
  const from = new Date(`${day}T00:00:00`);
  return [from, new Date(from.getTime() + 86400000)];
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
    return { text: `Còn ${h ? two(h) + ':' : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`, color: '#E65100', bg: '#FFF9C4', order: 1, end };
  }
  return { text: 'Sẵn sàng', color: '#2E7D32', bg: '#E8F5E9', order: 2 };
};

const Card = ({ title, icon: Icon, right, children }) => (
  <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-3 border-b border-slate-100">
      <h3 className="font-bold text-slate-800 flex items-center gap-2">{Icon && <Icon size={18} />} {title}</h3>
      {right}
    </div>
    <div className="p-4 sm:p-5">{children}</div>
  </div>
);

// ---------- Xe đang chạy (trực tiếp) ----------
const RunningCars = () => {
  const [cars, setCars] = useState([]);
  const [types, setTypes] = useState([]);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase.from('service_kv').select('key,value').eq('app', 'qlxe').in('key', ['cars', 'car_types']);
      if (!data) return;
      const get = (k) => (data.find((r) => r.key === k) || {}).value || [];
      setCars(get('cars'));
      setTypes(get('car_types'));
    };
    load();
    const channel = supabase
      .channel(`admin_cars_${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_kv' }, load)
      .subscribe();
    const poll = setInterval(load, 30000);
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => { supabase.removeChannel(channel); clearInterval(poll); clearInterval(tick); };
  }, []);

  const rows = useMemo(
    () => cars
      .map((c) => ({ car: c, type: types.find((t) => t.id === c.carTypeId), st: carState(c, now) }))
      .sort((a, b) => a.st.order - b.st.order || (a.st.end || 0) - (b.st.end || 0)),
    [cars, types, now]
  );
  const count = (o) => rows.filter((r) => r.st.order === o).length;

  return (
    <Card
      title="Xe đang chạy"
      icon={Car}
      right={
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="px-2 py-1 rounded-lg bg-yellow-100 text-orange-700 font-bold">Đang chạy {count(1)}</span>
          <span className="px-2 py-1 rounded-lg bg-orange-100 text-orange-700 font-bold">Hết giờ {count(0)}</span>
          <span className="px-2 py-1 rounded-lg bg-green-50 text-green-700 font-bold">Sẵn sàng {count(2)}</span>
          {count(3) > 0 && <span className="px-2 py-1 rounded-lg bg-red-50 text-red-700 font-bold">Hỏng {count(3)}</span>}
        </div>
      }
    >
      {rows.length === 0 ? (
        <p className="text-slate-500 text-sm">Chưa có xe nào. Bấm "Mở app quản lý xe" để thêm xe.</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {rows.map(({ car, type, st }) => (
            <div key={car.id} className="rounded-xl p-3 border border-black/5" style={{ background: st.bg }}>
              <div className="font-bold text-slate-800 truncate">{car.name}</div>
              <div className="text-xs text-slate-500 truncate">{type ? type.name : ''}</div>
              <div className="font-bold mt-1 text-sm" style={{ color: st.order === 0 ? '#E65100' : st.color }}>{st.text}</div>
              {st.end && <div className="text-xs text-slate-500">{fmtDate(car.startTime, 'HH:mm')} → {fmtDate(new Date(st.end), 'HH:mm')}</div>}
            </div>
          ))}
        </div>
      )}
      <div className="text-xs text-slate-400 mt-3">Tự cập nhật trực tiếp.</div>
    </Card>
  );
};

// ---------- Doanh thu + hóa đơn của 1 app trong 1 ngày ----------
const RevenueAndInvoices = ({ app, day }) => {
  const meta = APPS[app];
  const [invoices, setInvoices] = useState([]);
  const [error, setError] = useState('');
  const [loadedAt, setLoadedAt] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [from, to] = dayRange(day);
      const { data, error: err } = await supabase
        .from('service_invoices')
        .select('data')
        .eq('app', app)
        .gte('inv_date', from.toISOString())
        .lt('inv_date', to.toISOString())
        .order('inv_date', { ascending: false })
        .limit(5000);
      if (!alive) return;
      if (err) { setError(err.message); return; }
      setError('');
      setInvoices(data.map((r) => r.data));
      setLoadedAt(new Date());
    };
    load();
    const channel = supabase
      .channel(`admin_inv_${app}_${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'service_invoices' }, load)
      .subscribe();
    const poll = setInterval(load, 60000);
    return () => { alive = false; supabase.removeChannel(channel); clearInterval(poll); };
  }, [app, day, reload]);

  const total = invoices.reduce((s, i) => s + (Number(i.finalAmount) || 0), 0);
  const discount = invoices.reduce((s, i) => s + Math.max(0, (Number(i.amount) || 0) - (Number(i.finalAmount) || 0)), 0);
  // Trò chơi: 1 hóa đơn nhiều dịch vụ dùng mã chung (HD2xxxx-01, -02...) -> đếm theo mã gốc
  const billCount = app === 'qlvt' ? new Set(invoices.map((i) => String(i.id).split('-').slice(0, 2).join('-'))).size : invoices.length;
  const byType = useMemo(() => {
    const m = {};
    invoices.forEach((i) => {
      const k = i.carTypeName || 'Khác';
      m[k] = m[k] || { n: 0, sum: 0 };
      m[k].n += Number(i.quantity) > 1 ? Number(i.quantity) : 1;
      m[k].sum += Number(i.finalAmount) || 0;
    });
    return Object.entries(m).sort((a, b) => b[1].sum - a[1].sum);
  }, [invoices]);

  return (
    <>
      {error && <div className="bg-red-50 text-red-700 border border-red-200 rounded-xl p-3 text-sm">Không tải được hóa đơn: {error}</div>}

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="col-span-2 lg:col-span-1 rounded-2xl p-4 text-white shadow-sm" style={{ background: meta.color }}>
          <div className="text-sm opacity-90">Doanh thu {day === todayStr() ? 'hôm nay' : `ngày ${day.split('-').reverse().join('/')}`}</div>
          <div className="text-3xl font-bold mt-1">{fmtMoney(total)}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <div className="text-sm text-slate-500">Số hóa đơn</div>
          <div className="text-2xl font-bold text-slate-800 mt-1">{billCount}</div>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm">
          <div className="text-sm text-slate-500">Đã giảm giá</div>
          <div className="text-2xl font-bold text-rose-500 mt-1">{fmtMoney(discount)}</div>
        </div>
      </div>

      <Card title={app === 'qlvt' ? 'Doanh thu theo trò chơi' : 'Doanh thu theo loại'} icon={TrendingUp}>
        {byType.length === 0 ? (
          <p className="text-slate-500 text-sm">Chưa có hóa đơn.</p>
        ) : (
          <div className="space-y-2.5">
            {byType.map(([name, v]) => (
              <div key={name}>
                <div className="flex items-center justify-between text-sm gap-2">
                  <span className="font-semibold text-slate-700">{name} <span className="text-slate-400 font-normal">· {v.n} lượt</span></span>
                  <span className="font-bold text-slate-800 whitespace-nowrap">{fmtMoney(v.sum)}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 mt-1 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${total ? Math.max(2, (v.sum / total) * 100) : 0}%`, background: meta.color }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card
        title={`Hóa đơn (${invoices.length})`}
        icon={Receipt}
        right={
          <button onClick={() => setReload((r) => r + 1)} className="flex items-center gap-1 text-xs text-slate-500 hover:text-blue-600">
            <RefreshCcw size={14} /> {loadedAt ? fmtDate(loadedAt, 'HH:mm:ss') : ''}
          </button>
        }
      >
        {invoices.length === 0 ? (
          <p className="text-slate-500 text-sm">Chưa có hóa đơn nào.</p>
        ) : (
          <div className="-mx-4 sm:-mx-5 -my-4 sm:-my-5 max-h-[520px] overflow-y-auto">
            {/* Điện thoại: dạng thẻ; máy tính: dạng bảng */}
            <div className="sm:hidden divide-y divide-slate-100">
              {invoices.map((i) => (
                <div key={i.id} className="px-4 py-2.5 flex items-start gap-3">
                  <div className="font-mono text-xs text-slate-500 pt-0.5 w-11 shrink-0">{fmtDate(i.date, 'HH:mm')}</div>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-slate-800 text-sm">
                      {i.carTypeName}{i.carId ? ` – ${i.carId}` : ''}{i.duration ? ` (${i.duration} phút)` : ''}{i.quantity > 1 ? ` x${i.quantity}` : ''}
                    </div>
                    <div className="text-xs text-slate-400">{i.id}{i.staffName ? ` · ${i.staffName}` : ''}</div>
                  </div>
                  <div className="font-bold text-sm whitespace-nowrap">{fmtMoney(i.finalAmount)}</div>
                </div>
              ))}
            </div>
            <table className="hidden sm:table w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 text-left text-slate-500 text-xs uppercase">
                <tr>
                  <th className="py-2 px-5">Giờ</th>
                  <th className="py-2 pr-3">Mã HĐ</th>
                  <th className="py-2 pr-3">Nội dung</th>
                  <th className="py-2 pr-3">Nhân viên</th>
                  <th className="py-2 px-5 text-right">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((i) => (
                  <tr key={i.id} className="hover:bg-slate-50">
                    <td className="py-2 px-5 whitespace-nowrap font-mono text-slate-600">{fmtDate(i.date, 'HH:mm')}</td>
                    <td className="py-2 pr-3 whitespace-nowrap font-mono text-xs text-slate-500">{i.id}</td>
                    <td className="py-2 pr-3">
                      {i.carTypeName}{i.carId ? ` – ${i.carId}` : ''}{i.duration ? ` (${i.duration} phút)` : ''}{i.quantity > 1 ? ` x${i.quantity}` : ''}
                      {i.discountPercent ? <span className="ml-1 text-xs text-rose-500">-{i.discountPercent}%</span> : null}
                    </td>
                    <td className="py-2 pr-3 whitespace-nowrap">{i.staffName || <span className="text-slate-300">–</span>}</td>
                    <td className="py-2 px-5 text-right font-bold whitespace-nowrap">{fmtMoney(i.finalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
};

// ---------- Ảnh toa tàu mỗi lượt (giữ 4 ngày) ----------
const TrainPhotos = ({ day }) => {
  const [rows, setRows] = useState([]);
  const [big, setBig] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [from, to] = dayRange(day);
      const { data } = await supabase
        .from('train_photos')
        .select('*')
        .gte('at', from.toISOString())
        .lt('at', to.toISOString())
        .order('at', { ascending: false })
        .limit(300);
      if (alive) setRows(data || []);
    };
    load();
    const channel = supabase
      .channel(`train_photos_${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'train_photos' }, load)
      .subscribe();
    return () => { alive = false; supabase.removeChannel(channel); };
  }, [day]);
  const old = (Date.now() - new Date(`${day}T00:00:00`).getTime()) / 86400000 > 4;
  return (
    <Card title={`Ảnh tàu lửa từng lượt (${rows.length})`} icon={TrainFront}>
      {rows.length === 0 ? (
        <p className="text-slate-500 text-sm">{old ? 'Ảnh chỉ giữ 4 ngày, ngày này đã tự xóa.' : 'Chưa có lượt tàu nào.'}</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {rows.map((r) => (
            <button key={r.id} onClick={() => setBig(r)} className="text-left rounded-xl overflow-hidden border border-slate-200 bg-slate-50 hover:shadow">
              <img src={r.image} alt={`Lượt ${r.run_id}`} className="w-full aspect-[4/3] object-cover bg-slate-200" loading="lazy" />
              <div className="p-2 text-xs">
                <div className="font-bold text-slate-800">{fmtDate(r.at, 'HH:mm')} · {r.run_id}</div>
                <div className="text-slate-500 truncate">{r.summary}</div>
                <div className="text-slate-400 truncate">{r.staff_name || 'Không rõ'}</div>
              </div>
            </button>
          ))}
        </div>
      )}
      <p className="text-xs text-slate-400 mt-3">Ảnh tự xóa sau 4 ngày để nhẹ dữ liệu.</p>
      {big && (
        <div className="fixed inset-0 z-[300] bg-black/90 flex flex-col items-center justify-center p-3" onClick={() => setBig(null)}>
          <button className="absolute top-3 right-3 p-2 text-white"><X size={28} /></button>
          <img src={big.image} alt="" className="max-w-full max-h-[80vh] rounded-lg" />
          <div className="text-white text-sm mt-3 text-center">{fmtDate(big.at, 'HH:mm dd/MM/yyyy')} · Lượt {big.run_id} · {big.summary} · {big.staff_name || 'Không rõ'}</div>
        </div>
      )}
    </Card>
  );
};

// ---------- Nhật ký thao tác của 1 app ----------
const ACTION_COLORS = {
  'Xóa hóa đơn': 'bg-red-100 text-red-700',
  'Báo hỏng xe': 'bg-red-50 text-red-600',
  'Kết thúc xe': 'bg-orange-100 text-orange-700',
  'Chuyển xe': 'bg-amber-100 text-amber-700',
  'Cho thuê xe': 'bg-blue-100 text-blue-700',
  'Tạo hóa đơn': 'bg-purple-100 text-purple-700',
  'Bán đồ uống': 'bg-sky-100 text-sky-700',
  'Chạy tàu': 'bg-emerald-100 text-emerald-700',
  'Kết thúc tàu sớm': 'bg-orange-100 text-orange-700',
};

const ActivityLog = ({ app, day }) => {
  const [who, setWho] = useState('');
  const [rows, setRows] = useState([]);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [from, to] = dayRange(day);
      const { data, error } = await supabase
        .from('service_logs')
        .select('*')
        .eq('app', app)
        .gte('at', from.toISOString())
        .lt('at', to.toISOString())
        .order('at', { ascending: false })
        .limit(1000);
      if (!alive) return;
      if (error) setErr(error.message);
      else { setErr(''); setRows(data); }
    };
    load();
    const channel = supabase
      .channel(`service_logs_${app}_${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'service_logs' }, load)
      .subscribe();
    return () => { alive = false; supabase.removeChannel(channel); };
  }, [app, day]);

  const people = useMemo(() => [...new Set(rows.map((r) => r.user_name || 'Không rõ'))].sort(), [rows]);
  const shown = rows.filter((r) => !who || (r.user_name || 'Không rõ') === who);

  return (
    <Card
      title="Nhật ký thao tác"
      icon={History}
      right={
        <select value={who} onChange={(e) => setWho(e.target.value)} className="border rounded-lg px-2 py-1 text-sm bg-white">
          <option value="">Mọi người</option>
          {people.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
      }
    >
      {err && <p className="text-sm text-red-600 mb-2">Không tải được nhật ký: {err}</p>}
      {shown.length === 0 ? (
        <p className="text-slate-500 text-sm">Không có thao tác nào.</p>
      ) : (
        <div className="-mx-4 sm:-mx-5 divide-y divide-slate-100 max-h-[480px] overflow-y-auto">
          {shown.map((r) => (
            <div key={r.id} className="px-4 sm:px-5 py-2 flex gap-3 text-sm">
              <div className="font-mono text-xs text-slate-500 whitespace-nowrap pt-0.5">{fmtDate(r.at, 'HH:mm:ss')}</div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-bold text-slate-800">{r.user_name || 'Không rõ'}</span>
                  <span className={`px-2 py-0.5 rounded text-xs font-bold ${ACTION_COLORS[r.action] || 'bg-slate-100 text-slate-600'}`}>{r.action}</span>
                </div>
                <div className="text-slate-600 break-words">{r.detail && r.detail.text}</div>
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="text-xs text-slate-400 mt-3">Nhật ký chỉ ghi thêm, nhân viên không sửa hay xóa được.</p>
    </Card>
  );
};

export default function AdminServices() {
  const [app, setApp] = useState('qlxe');
  const [day, setDay] = useState(todayStr);
  const [open, setOpen] = useState(false);
  const meta = APPS[app];

  if (open) {
    const App = meta.App;
    return (
      <div className="fixed inset-0 z-[60] bg-slate-50 overflow-auto">
        <App onLogout={() => setOpen(false)} startAdmin exitLabel="Quay lại trang Admin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Chọn app: mỗi app xem riêng doanh thu, hóa đơn, nhật ký */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(APPS).map(([id, a]) => (
            <button
              key={id}
              onClick={() => setApp(id)}
              className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl font-bold text-sm transition-colors border ${app === id ? 'text-white border-transparent shadow-sm' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'}`}
              style={app === id ? { background: a.color } : undefined}
            >
              <a.icon size={18} /> {a.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-slate-500">Ngày:</span>
          <VNDateInput type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="border rounded-xl px-3 py-2 text-sm font-bold text-slate-700 bg-white" />
          {day !== todayStr() && <button onClick={() => setDay(todayStr())} className="text-sm font-bold text-blue-600 px-2">Hôm nay</button>}
          <button
            onClick={() => setOpen(true)}
            className="w-full sm:w-auto sm:ml-auto flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-white font-bold text-sm"
            style={{ background: meta.color }}
          >
            <ExternalLink size={16} /> Mở app {meta.label.toLowerCase()}
          </button>
        </div>
      </div>

      {app === 'qlxe' && day === todayStr() && <RunningCars />}
      <RevenueAndInvoices key={app} app={app} day={day} />
      {app === 'qlvt' && <TrainPhotos day={day} />}
      <ActivityLog key={`log-${app}`} app={app} day={day} />
    </div>
  );
}
