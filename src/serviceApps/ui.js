import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, Info, Trash2, Settings, BarChart3, Calendar } from 'lucide-react';
import { fmtMoney, fmtCompact, fmtDate, logAction } from './common';
import VNDateInput from '../VNDateInput';

// ---------- Thông báo nhỏ (giống SnackBar) ----------
export const useToast = () => {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const show = (msg, type = 'success') => {
    clearTimeout(timer.current);
    setToast({ msg, type });
    timer.current = setTimeout(() => setToast(null), 3000);
  };
  const node = toast ? (
    <div
      className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-[300] px-5 py-3 rounded-lg shadow-xl text-white font-medium max-w-[92vw] text-center ${
        toast.type === 'error' ? 'bg-red-600' : toast.type === 'warn' ? 'bg-orange-500' : 'bg-green-600'
      }`}
    >
      {toast.msg}
    </div>
  ) : null;
  return [node, show];
};

// ---------- Hộp thoại ----------
export const Modal = ({ title, onClose, children, actions, wide }) => (
  <div className="fixed inset-0 z-[200] bg-black/50 flex items-center justify-center p-3" onMouseDown={onClose}>
    <div
      className={`bg-white rounded-2xl shadow-2xl w-full ${wide ? 'max-w-3xl' : 'max-w-md'} max-h-[92vh] flex flex-col`}
      onMouseDown={(e) => e.stopPropagation()}
    >
      {title && (
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h3 className="font-bold text-lg text-slate-800">{title}</h3>
          {onClose && (
            <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
              <X size={20} />
            </button>
          )}
        </div>
      )}
      <div className="px-5 py-2 overflow-y-auto flex-1">{children}</div>
      {actions && <div className="flex flex-wrap justify-end gap-2 px-5 py-4">{actions}</div>}
    </div>
  </div>
);

export const Btn = ({ children, onClick, kind = 'primary', disabled, className = '', type = 'button' }) => {
  const styles = {
    primary: 'bg-blue-600 hover:bg-blue-700 text-white',
    danger: 'bg-red-600 hover:bg-red-700 text-white',
    success: 'bg-green-600 hover:bg-green-700 text-white',
    ghost: 'text-slate-600 hover:bg-slate-100',
    dangerText: 'text-red-600 hover:bg-red-50',
    warnText: 'text-orange-600 hover:bg-orange-50',
    okText: 'text-green-700 hover:bg-green-50',
  };
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`px-4 py-2 rounded-lg font-semibold transition disabled:opacity-40 ${styles[kind]} ${className}`}
    >
      {children}
    </button>
  );
};

export const Field = ({ label, children }) => (
  <label className="block mb-3">
    <span className="block text-xs font-bold text-slate-500 mb-1">{label}</span>
    {children}
  </label>
);

export const inputCls =
  'w-full border border-slate-300 rounded-lg p-2.5 outline-none focus:ring-2 focus:ring-blue-500 bg-white';

// Hộp thoại nhập mật khẩu, trả về chuỗi người dùng nhập hoặc null nếu hủy
export const usePasswordPrompt = () => {
  const [state, setState] = useState(null);
  const ask = (title, label = 'Mật khẩu') =>
    new Promise((resolve) => setState({ title, label, resolve, value: '' }));
  const close = (val) => {
    state.resolve(val);
    setState(null);
  };
  const node = state ? (
    <Modal
      title={state.title}
      onClose={() => close(null)}
      actions={
        <>
          <Btn kind="ghost" onClick={() => close(null)}>Hủy</Btn>
          <Btn onClick={() => close(state.value)}>Xác nhận</Btn>
        </>
      }
    >
      <input
        type="password"
        autoFocus
        className={inputCls}
        placeholder={state.label}
        value={state.value}
        onChange={(e) => setState({ ...state, value: e.target.value })}
        onKeyDown={(e) => e.key === 'Enter' && close(state.value)}
      />
    </Modal>
  ) : null;
  return [node, ask];
};

// ---------- In bill khổ 58mm (PT-210) ----------
// Bill được thiết kế rộng 384px (đúng 48mm vùng in của giấy 58mm, 203dpi).
// Khi in, phóng về đúng 48mm. Nếu máy không có máy in thì chỉ xem bill.
const PRINT_ZOOM = (48 / 25.4) * 96 / 384;

const PrintStyles = () => (
  <style>{`
    #bill-print-root { display: none; }
    @media print {
      @page { size: 58mm auto; margin: 0; }
      html, body { background: #fff !important; }
      body > *:not(#bill-print-root) { display: none !important; }
      #bill-print-root { display: block !important; padding: 0 5mm; }
      #bill-print-root .bill { zoom: ${PRINT_ZOOM}; }
    }
  `}</style>
);

export const BillText = ({ size = 20, bold, italic, center, right, color = '#000', children, style }) => (
  <div
    style={{
      fontSize: size,
      fontWeight: bold ? 700 : 400,
      fontStyle: italic ? 'italic' : 'normal',
      textAlign: center ? 'center' : right ? 'right' : 'left',
      color,
      lineHeight: 1.25,
      whiteSpace: 'pre-wrap',
      ...style,
    }}
  >
    {children}
  </div>
);

export const BillRow = ({ label, value, size = 24 }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: size, marginBottom: 4 }}>
    <span>{label}</span>
    <span style={{ textAlign: 'right' }}>{value}</span>
  </div>
);

export const BillDash = () => <BillText size={20} center>— — — — — — — — — — — — —</BillText>;
export const BillDots = () => <BillText size={20} center>............................</BillText>;

export const BillFooter = () => (
  <>
    <BillDash />
    <div style={{ height: 15 }} />
    <BillText size={20} bold italic center>CẢM ƠN QUÝ KHÁCH!</BillText>
    <BillText size={20} bold italic center>Mong nhận góp ý dịch vụ</BillText>
    <BillText size={25} bold italic center>077 999 66 38</BillText>
    <BillText size={20} bold italic center>
      và đánh giá tốt trên Google Maps để Chúng Tôi phát triển tốt hơn
    </BillText>
    <div style={{ height: 15 }} />
    <img src="/bill-logo.png" alt="" style={{ width: 300, display: 'block', margin: '0 auto' }} />
    <div style={{ height: 40 }} />
  </>
);

export const BillPaper = ({ children }) => (
  <div
    className="bill"
    style={{ width: 384, padding: 16, background: '#fff', color: '#000', fontFamily: 'Arial, Helvetica, sans-serif' }}
  >
    {children}
  </div>
);

export const BillModal = ({ bill, onClose }) => {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  if (!bill) return null;
  return (
    <>
      <PrintStyles />
      {createPortal(<div id="bill-print-root">{bill}</div>, document.body)}
      <Modal
        title="Hóa đơn"
        onClose={onClose}
        actions={
          <>
            <Btn kind="ghost" onClick={onClose}>Đóng</Btn>
            <Btn onClick={() => window.print()} className="flex items-center gap-2">
              <Printer size={18} /> In bill
            </Btn>
          </>
        }
      >
        <div className="flex justify-center bg-slate-100 rounded-lg p-3">
          <div style={{ zoom: 0.78 }} className="shadow">{bill}</div>
        </div>
      </Modal>
    </>
  );
};

export const PrinterHelp = ({ onClose }) => (
  <Modal title="Kết nối máy in PT-210 (khổ 58mm)" onClose={onClose} actions={<Btn onClick={onClose}>Đã hiểu</Btn>}>
    <div className="text-sm text-slate-700 space-y-3">
      <p>
        Trên web, bill được in qua lệnh in của trình duyệt. Mỗi khi tạo hóa đơn, bill sẽ hiện ra, bấm{' '}
        <b>In bill</b> để in. Nếu máy chưa cài máy in thì vẫn xem được bill trên màn hình.
      </p>
      <div>
        <p className="font-bold">Điện thoại / máy tính bảng Android:</p>
        <ol className="list-decimal ml-5 space-y-1">
          <li>Ghép đôi Bluetooth với máy in PT-210 trong Cài đặt.</li>
          <li>Cài ứng dụng <b>RawBT</b> (CH Play), chọn máy in PT-210, khổ 58mm.</li>
          <li>Khi bấm In bill, chọn máy in <b>RawBT</b>, khổ giấy 58mm.</li>
        </ol>
      </div>
      <div>
        <p className="font-bold">Máy tính Windows:</p>
        <p>Ghép đôi Bluetooth và cài driver máy in, khi in chọn PT-210, lề "Không có", khổ 58mm.</p>
      </div>
    </div>
  </Modal>
);

// ---------- Biểu đồ đơn giản (không cần thư viện) ----------
export const BarChart = ({ labels, values, tooltipLabel }) => {
  const max = Math.max(1, ...values);
  return (
    <div className="overflow-x-auto">
      <div className="flex items-end gap-1 h-72 pt-6" style={{ minWidth: labels.length * 30 }}>
        {labels.map((l, i) => (
          <div key={l} className="flex-1 flex flex-col items-center justify-end h-full group relative">
            {values[i] > 0 && (
              <div className="absolute -top-1 text-[10px] text-slate-500 whitespace-nowrap">{fmtCompact(values[i])}</div>
            )}
            <div
              className="w-full max-w-[18px] bg-blue-500 rounded-t"
              title={`${tooltipLabel(l)}: ${fmtMoney(values[i])}`}
              style={{ height: `${(values[i] / max) * 100}%`, minHeight: values[i] > 0 ? 2 : 0 }}
            />
            <div className="text-[10px] text-slate-500 mt-1">{l}</div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const PieChart = ({ items, title }) => {
  const total = items.reduce((s, x) => s + x.value, 0);
  if (!total) return <p className="text-center text-slate-500 py-10">Không có dữ liệu để hiển thị.</p>;
  let acc = 0;
  const stops = items
    .map((x) => {
      const from = (acc / total) * 360;
      acc += x.value;
      return `${x.color} ${from}deg ${(acc / total) * 360}deg`;
    })
    .join(', ');
  return (
    <div className="flex flex-col items-center">
      <p className="font-bold mb-4">{title}</p>
      <div className="relative w-60 h-60 rounded-full" style={{ background: `conic-gradient(${stops})` }}>
        <div className="absolute inset-[30%] bg-white rounded-full" />
      </div>
      <div className="w-full max-w-md mt-5 space-y-1">
        {items.map((x) => (
          <div key={x.label} className="flex items-center gap-2 text-sm">
            <span className="w-4 h-4 inline-block rounded-sm" style={{ background: x.color }} />
            <span className="flex-1">{x.label}</span>
            <span className="text-slate-500 w-14 text-right">{((x.value / total) * 100).toFixed(1)}%</span>
            <span className="font-bold w-32 text-right">{fmtMoney(x.value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

const PIE_A = ['#2196F3', '#4CAF50', '#F44336', '#FF9800', '#9C27B0', '#E91E63', '#009688', '#00BCD4', '#795548', '#3F51B5'];
const PIE_B = ['#FFC107', '#03A9F4', '#8BC34A', '#FF5722', '#673AB7', '#FF4081', '#64FFDA', '#18FFFF'];

// ---------- Tab Thống kê (dùng chung) ----------
// options: { nameLabel, typeLabel, showDuration, byNameTab, byTypeTab, withCounts, unitLabel }
export const StatisticsTab = ({ store, sync, toast, options }) => {
  const [all, setAll] = useState(() => store.get('invoices', []));
  const [filterType, setFilterType] = useState('day');
  const [date, setDate] = useState(new Date());
  const [loading, setLoading] = useState(false);

  // Lấy hóa đơn của ngày / tháng / năm đang xem từ Supabase
  const rangeKey = `${filterType}-${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
  useEffect(() => {
    let alive = true;
    const y = date.getFullYear();
    const m = date.getMonth();
    const from = filterType === 'year' ? new Date(y, 0, 1) : filterType === 'month' ? new Date(y, m, 1) : new Date(y, m, date.getDate());
    const to = filterType === 'year' ? new Date(y + 1, 0, 1) : filterType === 'month' ? new Date(y, m + 1, 1) : new Date(y, m, date.getDate() + 1);
    setLoading(true);
    sync
      .fetchRange(from, to)
      .then((list) => {
        if (!alive) return;
        const ids = new Set(list.map((i) => i.id));
        const extra = store.get('unsynced_invoices', []).filter((i) => !ids.has(i.id));
        setAll([...list, ...extra]);
      })
      .catch(() => alive && toast('Không tải được dữ liệu từ máy chủ, đang hiện dữ liệu trên máy.', 'warn'))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeKey]);
  const [detail, setDetail] = useState(null);
  const [report, setReport] = useState(false);
  const [pwNode, askPw] = usePasswordPrompt();

  const filtered = useMemo(() => {
    const list = all.filter((inv) => {
      const d = new Date(inv.date);
      if (d.getFullYear() !== date.getFullYear()) return false;
      if (filterType === 'year') return true;
      if (d.getMonth() !== date.getMonth()) return false;
      return filterType === 'month' || d.getDate() === date.getDate();
    });
    return list.sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [all, filterType, date]);

  const totalRevenue = filtered.reduce((s, i) => s + i.finalAmount, 0);
  const totalDiscount = filtered.reduce((s, i) => s + (i.amount * i.discountPercent) / 100, 0);

  const deleteInvoice = async (inv) => {
    const pw = await askPw(`Xóa vĩnh viễn hóa đơn #${inv.id.substring(0, 6)}?`, 'Nhập mật khẩu');
    if (pw === null) return;
    if (pw !== store.get('delete_password', '')) return toast('Mật khẩu không đúng!', 'error');
    if (!navigator.onLine) return toast('Không có kết nối internet để thực hiện xóa.', 'warn');
    try {
      await sync.deleteInvoice(inv);
    } catch {
      return toast('Xóa không thành công, thử lại sau.', 'error');
    }
    store.set('invoices', store.get('invoices', []).filter((i) => i.id !== inv.id));
    setAll((list) => list.filter((i) => i.id !== inv.id));
    logAction(store.app, 'Xóa hóa đơn', `Xóa HĐ ${inv.id} – ${inv.carTypeName || ''} ${inv.carId || ''} – ${fmtMoney(inv.finalAmount)}${inv.staffName ? ` (do ${inv.staffName} tạo)` : ''}`, { invoice: inv });
    toast(`Đã xóa hóa đơn #${inv.id.substring(0, 6)}.`);
  };

  const managePassword = async () => {
    const current = store.get('delete_password', '');
    if (current) {
      const old = await askPw('Xác nhận mật khẩu cũ', 'Nhập mật khẩu cũ');
      if (old === null) return;
      if (old !== current) return toast('Mật khẩu cũ không đúng!', 'error');
    }
    const next = await askPw(current ? 'Nhập mật khẩu mới' : 'Cài đặt mật khẩu', 'Nhập mật khẩu');
    if (next === null) return;
    store.set('delete_password', next);
    toast('Đã lưu mật khẩu thành công!');
  };

  const dateInput =
    filterType === 'day' ? (
      <VNDateInput
        type="date"
        className={inputCls + ' !w-auto'}
        value={fmtDate(date, 'yyyy-MM-dd')}
        onChange={(e) => e.target.value && setDate(new Date(e.target.value + 'T00:00:00'))}
      />
    ) : filterType === 'month' ? (
      <VNDateInput
        type="month"
        className={inputCls + ' !w-auto'}
        value={fmtDate(date, 'yyyy-MM')}
        onChange={(e) => e.target.value && setDate(new Date(e.target.value + '-01T00:00:00'))}
      />
    ) : (
      <input
        type="number"
        min="2020"
        max="2100"
        className={inputCls + ' !w-28'}
        value={date.getFullYear()}
        onChange={(e) => e.target.value && setDate(new Date(Number(e.target.value), 0, 1))}
      />
    );

  return (
    <div className="p-3 sm:p-4 max-w-3xl mx-auto">
      {pwNode}
      <div className="flex flex-wrap items-center justify-center gap-2 mb-3">
        <Calendar size={18} className="text-blue-600" />
        {dateInput}
        <select className={inputCls + ' !w-auto'} value={filterType} onChange={(e) => setFilterType(e.target.value)}>
          <option value="day">Theo Ngày</option>
          <option value="month">Theo Tháng</option>
          <option value="year">Theo Năm</option>
        </select>
        <button onClick={managePassword} title="Cài đặt mật khẩu" className="p-2 rounded-lg hover:bg-slate-100 text-slate-500">
          <Settings size={20} />
        </button>
        <button onClick={() => setReport(true)} title="Xem báo cáo" className="p-2 rounded-lg hover:bg-slate-100 text-blue-600">
          <BarChart3 size={20} />
        </button>
      </div>

      {loading && <p className="text-center text-slate-400 text-sm py-2">Đang tải...</p>}
      {filtered.length === 0 ? (
        <p className="text-center text-slate-500 py-16">Không có dữ liệu cho khoảng thời gian này.</p>
      ) : (
        <>
          <div className="bg-white rounded-2xl shadow p-4 mb-3">
            <h3 className="text-xl font-bold text-blue-600 mb-2">Tổng Quan</h3>
            <SumRow label={`Số lượt ${options.unitLabel || 'thuê'}:`} value={`${filtered.length} lượt`} />
            <SumRow label="Tổng tiền gốc:" value={fmtMoney(totalRevenue + totalDiscount)} />
            <SumRow label="Tổng tiền giảm giá:" value={fmtMoney(totalDiscount)} cls="text-orange-500" />
            <div className="border-t my-2" />
            <SumRow label="Tổng doanh thu:" value={fmtMoney(totalRevenue)} cls="text-green-600 text-lg" bold />
          </div>
          {filtered.map((inv, idx) => {
            const disc = (inv.amount * inv.discountPercent) / 100;
            return (
              <div key={inv.id} className="bg-white rounded-xl shadow-sm border border-slate-100 p-3 mb-2 flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-blue-50 text-blue-600 font-bold flex items-center justify-center shrink-0">
                  {idx + 1}
                </div>
                <button className="flex-1 text-left min-w-0" onClick={() => setDetail(inv)}>
                  <p className="font-bold truncate">Hóa đơn: {inv.id}</p>
                  <p className="text-sm text-slate-500">Lúc: {fmtDate(inv.date, 'HH:mm dd/MM/yyyy')}</p>
                  {inv.discountPercent > 0 && (
                    <p className="text-xs text-orange-500">
                      Giảm {inv.discountPercent}% (-{fmtMoney(disc)})
                    </p>
                  )}
                </button>
                <div className="text-right shrink-0">
                  <p className="font-bold text-blue-600">{fmtMoney(inv.finalAmount)}</p>
                  <div className="flex justify-end gap-1 mt-1">
                    <button onClick={() => setDetail(inv)} className="text-blue-500 p-1">
                      <Info size={18} />
                    </button>
                    <button onClick={() => deleteInvoice(inv)} className="text-red-500 p-1">
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </>
      )}

      {detail && (
        <Modal
          title={`Chi tiết hóa đơn ${detail.id.substring(0, 6)}`}
          onClose={() => setDetail(null)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setDetail(null)}>Đóng</Btn>
              <Btn
                kind="dangerText"
                onClick={() => {
                  const inv = detail;
                  setDetail(null);
                  setTimeout(() => deleteInvoice(inv), 300);
                }}
              >
                Xóa
              </Btn>
            </>
          }
        >
          <DetailRow label="Mã hóa đơn:" value={detail.id} />
          <DetailRow label="Thời gian:" value={fmtDate(detail.date, 'HH:mm dd/MM/yyyy')} />
          <DetailRow label="Nhân viên:" value={detail.staffName ? `${detail.staffName}${detail.staffUsername ? ` (@${detail.staffUsername})` : ''}` : 'Không rõ'} />
          {options.showDuration && <DetailRow label="Thời gian thuê:" value={`${detail.duration} phút`} />}
          <DetailRow label={options.nameLabel} value={detail.carId || 'N/A'} />
          <DetailRow label={options.typeLabel} value={detail.carTypeName} />
          <div className="border-t my-2" />
          <DetailRow label="Tiền gốc:" value={fmtMoney(detail.amount)} />
          <DetailRow label="Giảm giá:" value={`${detail.discountPercent}%`} />
          <DetailRow label="Tiền giảm giá:" value={fmtMoney((detail.amount * detail.discountPercent) / 100)} />
          <div className="border-t my-2" />
          <DetailRow label="Tổng thanh toán:" value={fmtMoney(detail.finalAmount)} total />
          {detail.note && (
            <>
              <div className="border-t my-2" />
              <DetailRow label="Ghi chú:" value={detail.note} />
            </>
          )}
        </Modal>
      )}

      {report && (
        <ReportScreen invoices={filtered} filterType={filterType} date={date} options={options} onClose={() => setReport(false)} />
      )}
    </div>
  );
};

const SumRow = ({ label, value, cls = '', bold }) => (
  <div className="flex justify-between py-1.5">
    <span className={bold ? 'font-bold' : ''}>{label}</span>
    <span className={`font-bold ${cls}`}>{value}</span>
  </div>
);

export const DetailRow = ({ label, value, total }) => (
  <div className="flex justify-between gap-4 py-1">
    <span className={total ? 'font-bold' : ''}>{label}</span>
    <span className={`font-bold text-right ${total ? 'text-blue-600' : ''}`}>{value}</span>
  </div>
);

const ReportScreen = ({ invoices, filterType, date, options, onClose }) => {
  const [tab, setTab] = useState(0);
  const tabs = ['Theo thời gian', options.byNameTab, options.byTypeTab, 'Giảm giá'];

  const timeChart = () => {
    let keys;
    let keyOf;
    let title;
    let label;
    if (filterType === 'day') {
      keys = Array.from({ length: 24 }, (_, i) => `${String(i).padStart(2, '0')}`);
      keyOf = (d) => fmtDate(d, 'HH');
      title = `Doanh thu theo giờ - ${fmtDate(date, 'dd/MM/yyyy')}`;
      label = (k) => `Giờ ${k}:00`;
    } else if (filterType === 'month') {
      const days = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
      keys = Array.from({ length: days }, (_, i) => String(i + 1).padStart(2, '0'));
      keyOf = (d) => fmtDate(d, 'dd');
      title = `Doanh thu theo ngày - Tháng ${fmtDate(date, 'MM/yyyy')}`;
      label = (k) => `Ngày ${k}`;
    } else {
      keys = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
      keyOf = (d) => fmtDate(d, 'MM');
      title = `Doanh thu theo tháng - Năm ${date.getFullYear()}`;
      label = (k) => `Tháng ${k}`;
    }
    const sums = {};
    invoices.forEach((i) => {
      const k = keyOf(new Date(i.date));
      sums[k] = (sums[k] || 0) + i.finalAmount;
    });
    return (
      <div>
        <p className="font-bold text-center mb-2">{title}</p>
        <BarChart labels={keys} values={keys.map((k) => sums[k] || 0)} tooltipLabel={label} />
      </div>
    );
  };

  const groupChart = (field, palette, titleBase, legendPrefix) => {
    const sums = {};
    const counts = {};
    invoices.forEach((i) => {
      const k = i[field];
      if (k == null) return;
      sums[k] = (sums[k] || 0) + i.finalAmount;
      counts[k] = (counts[k] || 0) + 1;
    });
    let entries = Object.entries(sums);
    if (options.withCounts) entries = entries.sort((a, b) => b[1] - a[1]);
    const totalCount = Object.values(counts).reduce((s, x) => s + x, 0);
    const items = entries.map(([k, v], idx) => ({
      label: options.withCounts ? `${k} (${counts[k]})` : `${legendPrefix}${k}`,
      value: v,
      color: palette[idx % palette.length],
    }));
    return <PieChart items={items} title={options.withCounts ? `${titleBase} (Tổng: ${totalCount})` : titleBase} />;
  };

  const discountChart = () => {
    const rev = invoices.reduce((s, i) => s + i.finalAmount, 0);
    const disc = invoices.reduce((s, i) => s + (i.amount * i.discountPercent) / 100, 0);
    return (
      <div>
        <PieChart
          title="Tổng quan giảm giá"
          items={[
            { label: 'Doanh thu', value: rev, color: '#4CAF50' },
            { label: 'Giảm giá', value: disc, color: '#FF9800' },
          ]}
        />
        <p className="text-center font-bold mt-4">Tổng tiền gốc: {fmtMoney(rev + disc)}</p>
      </div>
    );
  };

  return (
    <Modal title="Báo cáo Doanh thu" onClose={onClose} wide>
      {invoices.length === 0 ? (
        <p className="text-center text-slate-500 py-10">Không có dữ liệu để tạo báo cáo cho khoảng thời gian này.</p>
      ) : (
        <>
          <div className="flex gap-1 overflow-x-auto border-b mb-4">
            {tabs.map((t, i) => (
              <button
                key={t}
                onClick={() => setTab(i)}
                className={`px-3 py-2 whitespace-nowrap font-semibold border-b-2 ${
                  tab === i ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="pb-4">
            {tab === 0 && timeChart()}
            {tab === 1 && groupChart('carId', PIE_A, options.byNameTitle, options.byNamePrefix || '')}
            {tab === 2 && groupChart('carTypeName', PIE_B, options.byTypeTitle, '')}
            {tab === 3 && discountChart()}
          </div>
        </>
      )}
    </Modal>
  );
};

// ---------- Tải dữ liệu chung từ Supabase khi mở app ----------
// rev tăng mỗi khi máy khác (hoặc admin) đổi dữ liệu -> màn hình vẽ lại với dữ liệu mới.
export const useCloudStore = (store, sync) => {
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [rev, setRev] = useState(0);
  useEffect(() => {
    let alive = true;
    store
      .init()
      .then((r) => {
        if (!alive) return;
        setOffline(r.offline);
        setReady(true);
        sync.syncUnsynced();
      })
      .catch(() => alive && (setOffline(true), setReady(true)));
    const off = store.subscribe(() => setRev((n) => n + 1));
    const onOnline = () => {
      store.init().then((r) => { setOffline(r.offline); setRev((n) => n + 1); });
      sync.syncUnsynced();
    };
    window.addEventListener('online', onOnline);
    return () => {
      alive = false;
      off();
      store.stop();
      window.removeEventListener('online', onOnline);
    };
  }, [store, sync]);
  return { ready, offline, rev };
};

export const OfflineBanner = () => (
  <div className="bg-amber-100 text-amber-800 text-sm text-center px-3 py-2">
    Không kết nối được máy chủ: đang dùng dữ liệu trên máy, hóa đơn sẽ tự gửi lên khi có mạng lại.
  </div>
);

export const CloudLoading = ({ inline = false }) => (
  <div className={`${inline ? 'py-16' : 'min-h-screen bg-slate-50'} flex items-center justify-center text-slate-500 gap-3`}>
    <span className="w-6 h-6 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
    Đang tải dữ liệu...
  </div>
);
