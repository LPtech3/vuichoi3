// Ứng dụng Quản Lý Xe Điện Trẻ Em (chuyển từ app Flutter QLDV1)
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Car as CarIcon, Receipt, Tag, BarChart3, Bike, Truck, Zap, Motorbike, Bus, Rocket, Baby, Bot, ToyBrick,
  CupSoda, EllipsisVertical, Plus, Pencil, Trash2, ArrowUp, ArrowDown, Printer, Settings, ArrowLeft,
  CircleMinus, CirclePlus, LayoutGrid, ListOrdered,
} from 'lucide-react';
import { createStore, createInvoiceIdGenerator, createSyncService, fmtMoney, fmtDate, localIso, sameDay, uid, stamp, logAction } from './common';
import {
  useToast, Modal, Btn, Field, inputCls, BillModal, BillPaper, BillText, BillRow, BillDash, BillDots,
  BillFooter, StatisticsTab, DetailRow, useCloudStore, CloudLoading, OfflineBanner,
} from './ui';
import { AppShell } from './shell';

const store = createStore('qlxe');
const ids = createInvoiceIdGenerator(store, 'HD1');
const sync = createSyncService(store);

const DRINK_TYPE = 'Hóa đơn đồ uống';

export const CAR_ICONS = {
  car: CarIcon, twoWheeler: Motorbike, truck: Truck, scooter: Zap, bike: Bike, moto: Motorbike,
  shuttle: Bus, f1: Rocket, child: Baby, ecar: CarIcon, smartToy: Bot, toys: ToyBrick,
};
const ICON_KEYS = Object.keys(CAR_ICONS);
const COLORS = ['#2196F3', '#4CAF50', '#FF9800', '#9C27B0', '#009688', '#3F51B5', '#00BCD4', '#795548', '#E91E63', '#FFC107'];

const DEFAULT_TYPES = [
  { id: '1', name: 'Xe 4 chỗ', icon: 'car', color: '#2196F3' },
  { id: '2', name: 'Xe máy', icon: 'twoWheeler', color: '#4CAF50' },
  { id: '3', name: 'Xe tải', icon: 'truck', color: '#FF9800' },
  { id: '4', name: 'Xe điện', icon: 'scooter', color: '#9C27B0' },
  { id: '5', name: 'Xe đạp', icon: 'bike', color: '#009688' },
  { id: '6', name: 'Xe Moto', icon: 'moto', color: '#3F51B5' },
  { id: '7', name: 'Xe đưa đón', icon: 'shuttle', color: '#795548' },
];

const loadTypes = () => {
  const t = store.get('car_types', []);
  if (!t.length) {
    store.set('car_types', DEFAULT_TYPES);
    return DEFAULT_TYPES;
  }
  return t;
};
const UNKNOWN_TYPE = { id: '', name: 'Không rõ', icon: 'car', color: '#9E9E9E' };
const findType = (types, id) => types.find((t) => t.id === id) || UNKNOWN_TYPE;
const TypeIcon = ({ type, size = 24, color }) => {
  const Icon = CAR_ICONS[type.icon] || CarIcon;
  return <Icon size={size} color={color || type.color} />;
};

// ---------------- BILL ----------------
const CarBill = ({ inv }) => {
  const start = new Date(inv.date);
  const end = new Date(start.getTime() + inv.duration * 60000);
  return (
    <BillPaper>
      <BillText size={30} bold center>HÓA ĐƠN THANH TOÁN</BillText>
      <div style={{ height: 14 }} />
      <BillText size={20} center>{fmtDate(start, 'dd/MM/yyyy HH:mm')}</BillText>
      <BillText size={20} center>PT-210</BillText>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <div>
          <BillText size={25} bold color="#555">Bắt đầu</BillText>
          <BillText size={35}>{fmtDate(start, 'HH:mm')}</BillText>
        </div>
        <div style={{ textAlign: 'right' }}>
          <BillText size={25} bold color="#555" right>Kết thúc</BillText>
          <BillText size={35} right>{fmtDate(end, 'HH:mm')}</BillText>
        </div>
      </div>
      <div style={{ height: 16 }} />
      <BillDash />
      <div style={{ height: 16 }} />
      <BillRow label="Mã HĐ:" value={inv.id} />
      <BillRow label="Tên xe:" value={`${inv.carTypeName} (${inv.carId ?? ''})`} />
      <BillRow label="Thời gian thuê:" value={`${inv.duration} phút`} />
      <BillRow label="Thành tiền:" value={fmtMoney(inv.amount)} />
      <BillRow label="Giảm giá:" value={`${inv.discountPercent}%`} />
      <BillDots />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
        <BillText size={22} bold>THANH TOÁN:</BillText>
        <BillText size={30} bold>{fmtMoney(inv.finalAmount, 'đ')}</BillText>
      </div>
      <div style={{ height: 16 }} />
      {inv.note && (
        <>
          <BillDots />
          <BillText size={14} bold>Ghi chú:</BillText>
          <BillText size={14}>{inv.note}</BillText>
          <div style={{ height: 16 }} />
        </>
      )}
      <BillFooter />
    </BillPaper>
  );
};

const DrinkBill = ({ inv }) => {
  const items = inv.carId ? inv.carId.split(', ') : [];
  return (
    <BillPaper>
      <BillText size={30} bold center>HÓA ĐƠN BÁN LẺ</BillText>
      <div style={{ height: 14 }} />
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <BillText size={20}>{fmtDate(inv.date, 'dd/MM/yyyy HH:mm')}</BillText>
        <BillText size={20}>PT-210</BillText>
      </div>
      <div style={{ height: 16 }} />
      <BillDash />
      <div style={{ height: 16 }} />
      <BillRow label="Mã HĐ:" value={inv.id} size={22} />
      <div style={{ height: 10 }} />
      {items.map((it, i) => (
        <BillText key={i} size={22} center>{it}</BillText>
      ))}
      <div style={{ height: 10 }} />
      <BillDots />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
        <BillText size={22} bold>THANH TOÁN:</BillText>
        <BillText size={28} bold>{fmtMoney(inv.finalAmount, 'đ')}</BillText>
      </div>
      <div style={{ height: 16 }} />
      {inv.note && inv.note !== 'Không có ghi chú' && (
        <>
          <BillDots />
          <BillText size={22} bold>Ghi chú:</BillText>
          <BillText size={22}>{inv.note}</BillText>
          <div style={{ height: 16 }} />
        </>
      )}
      <BillFooter />
    </BillPaper>
  );
};

const billFor = (inv) => (inv.carTypeName === DRINK_TYPE ? <DrinkBill inv={inv} /> : <CarBill inv={inv} />);

const log = (action, text, extra) => logAction('qlxe', action, text, extra);

const addInvoice = (inv) => {
  store.set('invoices', [...store.get('invoices', []), inv]);
  sync.syncInvoice(inv);
};

// ---------------- TAB: DANH SÁCH XE ----------------
const remainingText = (car) => {
  if (!car.startTime) return '';
  const end = new Date(car.startTime).getTime() + car.durationInMinutes * 60000;
  const ms = end - Date.now();
  if (ms < 0) return 'Quá giờ';
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const two = (n) => String(n).padStart(2, '0');
  return `${h > 0 ? two(h) + ':' : ''}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
};

const CarListTab = ({ toast, showBill, openDrinks }) => {
  const [cars, setCarsState] = useState(() => store.get('cars', []));
  const [types] = useState(loadTypes);
  const [blink, setBlink] = useState(false);
  const [dialog, setDialog] = useState(null); // {kind, car}
  const [menuFor, setMenuFor] = useState(null);
  const dragIndex = useRef(null);

  const setCars = useCallback((updater) => {
    setCarsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      store.set('cars', next);
      return next;
    });
  }, []);
  const patchCar = (id, patch) => setCars((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  const clearRun = { startTime: null, durationInMinutes: null, invoiceId: null };

  useEffect(() => {
    sync.syncUnsynced();
    const t = setInterval(() => {
      setBlink((b) => !b);
      setCarsState((list) => {
        let changed = false;
        const next = list.map((c) => {
          if (c.status === 'running' && c.startTime && Date.now() - new Date(c.startTime).getTime() >= c.durationInMinutes * 60000) {
            changed = true;
            return { ...c, status: 'expired' };
          }
          return c;
        });
        if (changed) store.set('cars', next);
        return changed ? next : list;
      });
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const startRental = (car, tier, discountPercent, note) => {
    const now = new Date();
    const invoiceId = ids.next();
    const type = findType(types, car.carTypeId);
    const inv = {
      id: invoiceId,
      date: localIso(now),
      amount: tier.price,
      discountPercent,
      finalAmount: tier.price - (tier.price * discountPercent) / 100,
      duration: tier.duration,
      note: note || null,
      carId: car.name,
      carTypeName: type.name,
      ...stamp(),
    };
    patchCar(car.id, { status: 'running', startTime: localIso(now), durationInMinutes: tier.duration, invoiceId });
    addInvoice(inv);
    log('Cho thuê xe', `Xe ${car.name}: ${tier.duration} phút – ${fmtMoney(inv.finalAmount)}${discountPercent ? ` (giảm ${discountPercent}%)` : ''} – HĐ ${invoiceId}`, { invoiceId, car: car.name });
    setDialog(null);
    showBill(billFor(inv));
  };

  const transfer = (oldCar, newCarId) => {
    const elapsed = Math.floor((Date.now() - new Date(oldCar.startTime).getTime()) / 60000);
    const remaining = oldCar.durationInMinutes - elapsed;
    if (remaining <= 0) return toast('Xe đã hết thời gian, không thể chuyển!', 'warn');
    const newCar = cars.find((c) => c.id === newCarId);
    setCars((list) =>
      list.map((c) => {
        if (c.id === newCarId) return { ...c, status: 'running', startTime: localIso(), durationInMinutes: remaining, invoiceId: oldCar.invoiceId };
        if (c.id === oldCar.id) return { ...c, status: 'broken', ...clearRun };
        return c;
      })
    );
    setDialog(null);
    log('Chuyển xe', `Chuyển ${remaining} phút từ xe ${oldCar.name} (báo hỏng) sang xe ${newCar.name}`, { from: oldCar.name, to: newCar.name });
    toast(`Đã chuyển ${remaining} phút từ "${oldCar.name}" sang "${newCar.name}"`);
  };

  const onCardClick = (car) => {
    if (car.status === 'available') setDialog({ kind: 'rent', car });
    else if (car.status === 'running' || car.status === 'expired') setDialog({ kind: 'end', car });
    else setDialog({ kind: 'fix', car });
  };

  const onDrop = (toIdx) => {
    const from = dragIndex.current;
    dragIndex.current = null;
    if (from == null || from === toIdx) return;
    setCars((list) => {
      const next = [...list];
      const [m] = next.splice(from, 1);
      next.splice(from < toIdx ? toIdx - 1 : toIdx, 0, m);
      log('Đổi thứ tự xe', `Kéo xe ${m.name} từ vị trí ${from + 1} sang ${toIdx + 1}`);
      return next;
    });
  };

  const card = (car, idx) => {
    const type = findType(types, car.carTypeId);
    let bg = '#C8E6C9';
    let statusColor = '#2E7D32';
    let iconColor = type.color;
    let statusText = 'Sẵn sàng';
    if (car.status === 'running') { bg = '#FFF9C4'; statusColor = '#E65100'; iconColor = '#757575'; statusText = 'Đang chạy'; }
    if (car.status === 'expired') { bg = blink ? '#FFB74D' : '#64B5F6'; statusColor = '#fff'; iconColor = '#616161'; statusText = 'Hết giờ'; }
    if (car.status === 'broken') { bg = '#FFCDD2'; statusColor = '#B71C1C'; iconColor = '#D32F2F'; statusText = 'Bị hỏng'; }
    const running = car.status === 'running' || car.status === 'expired';
    return (
      <div
        key={car.id}
        draggable
        onDragStart={() => (dragIndex.current = idx)}
        onDragOver={(e) => e.preventDefault()}
        onDrop={() => onDrop(idx)}
        className="relative rounded-xl shadow-md cursor-pointer select-none transition-colors"
        style={{ background: bg, minHeight: 140 }}
        onClick={() => onCardClick(car)}
      >
        <div className="flex flex-col items-center justify-around h-full p-2 gap-1" style={{ minHeight: 140 }}>
          <TypeIcon type={type} size={50} color={iconColor} />
          <div className="text-lg font-bold text-center leading-tight">{car.name}</div>
          <div className="font-bold" style={{ color: statusColor }}>{running ? remainingText(car) : statusText}</div>
        </div>
        {car.status !== 'broken' && (
          <button
            className="absolute top-1 right-1 p-1 text-slate-500"
            onClick={(e) => { e.stopPropagation(); setMenuFor(menuFor === car.id ? null : car.id); }}
          >
            <EllipsisVertical size={20} />
          </button>
        )}
        {menuFor === car.id && (
          <>
            <div className="fixed inset-0 z-10" onClick={(e) => { e.stopPropagation(); setMenuFor(null); }} />
            <div className="absolute top-8 right-1 z-20 bg-white rounded-lg shadow-xl border">
              <button
                className="px-4 py-2 whitespace-nowrap hover:bg-slate-50"
                onClick={(e) => { e.stopPropagation(); setMenuFor(null); setDialog({ kind: 'broken', car }); }}
              >
                Báo hỏng
              </button>
            </div>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="p-2">
      {cars.length === 0 && (
        <p className="text-center text-slate-500 py-6 px-4">
          Chưa có xe nào được thêm.
          <br />
          Admin vào tab "Dịch Vụ" → "Mở app quản lý" → "Cài Đặt Giá" để thêm loại xe và xe mới.
        </p>
      )}
      <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
        <div className="rounded-xl shadow-md cursor-pointer flex flex-col items-center justify-around p-2" style={{ background: '#BBDEFB', minHeight: 140 }} onClick={openDrinks}>
          <CupSoda size={56} color="#2196F3" />
          <div className="text-lg font-bold text-blue-600">Đặt Đồ Uống</div>
        </div>
        {cars.map(card)}
      </div>
      {cars.length > 1 && <p className="text-center text-xs text-slate-400 mt-3">Kéo thả thẻ xe để sắp xếp (trên máy tính), hoặc sắp xếp trong tab Cài Đặt Giá.</p>}

      {dialog?.kind === 'rent' && <RentalDialog car={dialog.car} onClose={() => setDialog(null)} onStart={startRental} />}
      {dialog?.kind === 'end' && (
        <Modal
          title="Xác nhận kết thúc"
          onClose={() => setDialog(null)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setDialog(null)}>Hủy</Btn>
              <Btn kind="dangerText" onClick={() => {
                const c = cars.find((x) => x.id === dialog.car.id) || dialog.car;
                const left = remainingText(c);
                log('Kết thúc xe', `Kết thúc xe ${c.name}${left && left !== 'Quá giờ' ? ` khi còn ${left}` : ' (đã hết giờ)'}${c.invoiceId ? ` – HĐ ${c.invoiceId}` : ''}`, { car: c.name });
                patchCar(dialog.car.id, { status: 'available', ...clearRun }); setDialog(null);
              }}>Kết thúc</Btn>
            </>
          }
        >
          Bạn có muốn kết thúc phiên chạy của xe "{dialog.car.name}" không?
        </Modal>
      )}
      {dialog?.kind === 'fix' && (
        <Modal
          title="Xác nhận sửa xe"
          onClose={() => setDialog(null)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setDialog(null)}>Hủy</Btn>
              <Btn kind="okText" onClick={() => { log('Sửa xong xe', `Xe ${dialog.car.name} sửa xong, sẵn sàng chạy`, { car: dialog.car.name }); patchCar(dialog.car.id, { status: 'available' }); setDialog(null); }}>Sửa xong</Btn>
            </>
          }
        >
          Xác nhận xe "{dialog.car.name}" đã được sửa và sẵn sàng hoạt động?
        </Modal>
      )}
      {dialog?.kind === 'broken' && (() => {
        const car = cars.find((c) => c.id === dialog.car.id) || dialog.car;
        const isRunning = car.status === 'running' || car.status === 'expired';
        return (
          <Modal
            title="Xác nhận báo hỏng"
            onClose={() => setDialog(null)}
            actions={
              <>
                <Btn kind="ghost" onClick={() => setDialog(null)}>Hủy</Btn>
                {isRunning && (
                  <Btn onClick={() => {
                    if (!cars.some((c) => c.status === 'available' && c.id !== car.id)) {
                      setDialog(null);
                      return toast('Không có xe nào sẵn sàng để chuyển!', 'warn');
                    }
                    setDialog({ kind: 'transfer', car });
                  }}>Chuyển xe</Btn>
                )}
                <Btn kind="warnText" onClick={() => { log('Báo hỏng xe', `Báo hỏng xe ${car.name}${isRunning ? ` khi đang chạy (còn ${remainingText(car)}, không chuyển xe)` : ''}`, { car: car.name }); patchCar(car.id, { status: 'broken', ...clearRun }); setDialog(null); }}>Báo hỏng</Btn>
              </>
            }
          >
            <p>Bạn có chắc muốn báo hỏng xe "{car.name}" không?</p>
            {isRunning && (
              <div className="mt-3">
                <p className="font-bold text-orange-500">⚠️ Xe đang chạy. Bạn có thể:</p>
                <p>• Chuyển thời gian sang xe khác</p>
                <p>• Hoặc kết thúc phiên và báo hỏng</p>
              </div>
            )}
          </Modal>
        );
      })()}
      {dialog?.kind === 'transfer' && (
        <TransferDialog
          brokenCar={cars.find((c) => c.id === dialog.car.id) || dialog.car}
          options={cars.filter((c) => c.status === 'available' && c.id !== dialog.car.id)}
          types={types}
          onClose={() => setDialog(null)}
          onTransfer={transfer}
        />
      )}
    </div>
  );
};

const DISCOUNTS = [0, 10, 15, 20, 25, 50];

const RentalDialog = ({ car, onClose, onStart }) => {
  const [tierIdx, setTierIdx] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [note, setNote] = useState('');
  const tiers = car.priceTiers || [];
  return (
    <Modal
      title={`Bắt đầu thuê xe: ${car.name}`}
      onClose={onClose}
      actions={
        <>
          <Btn kind="ghost" onClick={onClose}>Hủy</Btn>
          <Btn disabled={!tiers.length} onClick={() => onStart(car, tiers[tierIdx], discount, note.trim())}>BẮT ĐẦU & IN</Btn>
        </>
      }
    >
      {tiers.length === 0 ? (
        <p>Xe này chưa có gói giá. Vui lòng thêm giá trong Cài đặt.</p>
      ) : (
        <Field label="Chọn gói giá">
          <select className={inputCls} value={tierIdx} onChange={(e) => setTierIdx(Number(e.target.value))}>
            {tiers.map((t, i) => (
              <option key={i} value={i}>{t.duration} phút - {fmtMoney(t.price)}</option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Chọn mức giảm giá">
        <select className={inputCls} value={discount} onChange={(e) => setDiscount(Number(e.target.value))}>
          {DISCOUNTS.map((p) => (
            <option key={p} value={p}>{p === 0 ? 'Không giảm giá' : `Giảm ${p}%`}</option>
          ))}
        </select>
      </Field>
      <Field label="Ghi chú (tùy chọn)">
        <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
};

const TransferDialog = ({ brokenCar, options, types, onClose, onTransfer }) => {
  const [target, setTarget] = useState(options[0]?.id);
  return (
    <Modal
      title="Chuyển sang xe khác"
      onClose={onClose}
      actions={
        <>
          <Btn kind="ghost" onClick={onClose}>Hủy</Btn>
          <Btn onClick={() => target && onTransfer(brokenCar, target)}>Chuyển xe</Btn>
        </>
      }
    >
      <p className="mb-3">Xe "{brokenCar.name}" gặp lỗi. Chuyển thời gian còn lại sang xe khác?</p>
      <Field label="Chọn xe mới">
        <select className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)}>
          {options.map((c) => (
            <option key={c.id} value={c.id}>{c.name} ({findType(types, c.carTypeId).name})</option>
          ))}
        </select>
      </Field>
      {brokenCar.startTime && <p className="font-bold text-orange-500">Thời gian còn lại: {remainingText(brokenCar)}</p>}
    </Modal>
  );
};

// ---------------- ĐẶT ĐỒ UỐNG ----------------
const DrinkOrderScreen = ({ onBack, toast, showBill, askAdmin }) => {
  const [menu, setMenu] = useState(() => store.get('drinks_list', []));
  const [order, setOrder] = useState({});
  const [checkout, setCheckout] = useState(false);
  const [note, setNote] = useState('Thanh toán tại quầy');
  const [manage, setManage] = useState(false);

  useEffect(() => { sync.syncUnsynced(); }, []);

  const total = Object.entries(order).reduce((s, [id, q]) => s + (menu.find((d) => d.id === id)?.price || 0) * q, 0);
  const change = (d, delta) =>
    setOrder((o) => {
      const q = (o[d.id] || 0) + delta;
      const n = { ...o };
      if (q > 0) n[d.id] = q;
      else delete n[d.id];
      return n;
    });

  const confirm = () => {
    const desc = Object.entries(order).map(([id, q]) => `${menu.find((d) => d.id === id).name} x${q}`).join(', ');
    const inv = {
      id: ids.next(),
      date: localIso(),
      amount: total,
      finalAmount: total,
      discountPercent: 0,
      duration: 0,
      carTypeName: DRINK_TYPE,
      carId: desc,
      note: note || 'Không có ghi chú',
      ...stamp(),
    };
    addInvoice(inv);
    log('Bán đồ uống', `${desc} – ${fmtMoney(total)} – HĐ ${inv.id}`, { invoiceId: inv.id });
    toast(`Đã lưu hóa đơn: ${inv.id}`);
    onBack();
    showBill(billFor(inv));
  };

  if (manage) return <DrinkManagement onBack={() => { setManage(false); setMenu(store.get('drinks_list', [])); }} />;

  return (
    <div className="max-w-2xl mx-auto pb-28">
      <div className="flex items-center gap-2 p-3 bg-white border-b sticky top-14 z-10">
        <button onClick={onBack} className="p-2 rounded-lg hover:bg-slate-100"><ArrowLeft size={20} /></button>
        <h2 className="font-bold text-lg flex-1">Đặt Đồ Uống</h2>
        <button onClick={async () => (await askAdmin()) && setManage(true)} className="p-2 rounded-lg hover:bg-slate-100" title="Quản lý Menu">
          <Settings size={20} />
        </button>
      </div>
      {menu.length === 0 ? (
        <div className="text-center py-16">
          <p className="text-lg mb-3">Menu trống.</p>
          <Btn onClick={async () => (await askAdmin()) && setManage(true)}>Vào quản lý menu</Btn>
        </div>
      ) : (
        menu.map((d) => (
          <div key={d.id} className="flex items-center gap-3 px-4 py-3 bg-white border-b">
            <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center">{order[d.id] || 0}</div>
            <div className="flex-1">
              <p className="font-semibold">{d.name}</p>
              <p className="text-sm text-slate-500">{fmtMoney(d.price)}</p>
            </div>
            <button onClick={() => change(d, -1)} className="text-red-500 p-1"><CircleMinus size={30} /></button>
            <button onClick={() => change(d, 1)} className="text-green-600 p-1"><CirclePlus size={30} /></button>
          </div>
        ))
      )}
      {Object.keys(order).length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 bg-white shadow-[0_-2px_10px_rgba(0,0,0,0.1)] p-4 flex items-center justify-between gap-3 z-20">
          <span className="text-xl font-bold">Tổng: {fmtMoney(total)}</span>
          <Btn onClick={() => setCheckout(true)} className="text-lg px-6 py-3">Thanh Toán</Btn>
        </div>
      )}
      {checkout && (
        <Modal
          title="Xác nhận Thanh toán"
          onClose={() => setCheckout(false)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setCheckout(false)}>Hủy</Btn>
              <Btn onClick={confirm} className="flex items-center gap-2"><Printer size={18} /> Xác nhận & In Bill</Btn>
            </>
          }
        >
          <p className="mb-4">Tổng tiền: <b>{fmtMoney(total)}</b></p>
          <Field label="Ghi chú">
            <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </Modal>
      )}
    </div>
  );
};

const DrinkManagement = ({ onBack }) => {
  const [drinks, setDrinksState] = useState(() => store.get('drinks_list', []));
  const [edit, setEdit] = useState(null); // {id?, name, price}
  const setDrinks = (next) => { setDrinksState(next); store.set('drinks_list', next); };
  const save = () => {
    const price = Number(edit.price);
    if (!edit.name.trim() || edit.price === '' || Number.isNaN(price)) return;
    if (edit.id) setDrinks(drinks.map((d) => (d.id === edit.id ? { ...d, name: edit.name.trim(), price } : d)));
    else setDrinks([...drinks, { id: uid(), name: edit.name.trim(), price }]);
    setEdit(null);
  };
  return (
    <div className="max-w-2xl mx-auto pb-24">
      <div className="flex items-center gap-2 p-3 bg-white border-b sticky top-14 z-10">
        <button onClick={onBack} className="p-2 rounded-lg hover:bg-slate-100"><ArrowLeft size={20} /></button>
        <h2 className="font-bold text-lg">Quản lý Menu Đồ uống</h2>
      </div>
      {drinks.length === 0 && <p className="text-center text-slate-500 py-16">Chưa có đồ uống nào. Nhấn + để thêm.</p>}
      {drinks.map((d) => (
        <div key={d.id} className="flex items-center gap-3 px-4 py-3 bg-white border-b">
          <div className="flex-1">
            <p className="font-semibold">{d.name}</p>
            <p className="text-sm text-slate-500">{Math.round(d.price)}đ</p>
          </div>
          <button onClick={() => setEdit({ ...d, price: String(d.price) })} className="text-blue-600 p-1"><Pencil size={20} /></button>
          <button onClick={() => setDrinks(drinks.filter((x) => x.id !== d.id))} className="text-red-600 p-1"><Trash2 size={20} /></button>
        </div>
      ))}
      <button onClick={() => setEdit({ name: '', price: '' })} className="fixed bottom-6 right-6 w-14 h-14 rounded-2xl bg-blue-600 text-white shadow-xl flex items-center justify-center" title="Thêm đồ uống">
        <Plus size={28} />
      </button>
      {edit && (
        <Modal
          title={edit.id ? 'Chỉnh sửa đồ uống' : 'Thêm đồ uống mới'}
          onClose={() => setEdit(null)}
          actions={<><Btn kind="ghost" onClick={() => setEdit(null)}>Hủy</Btn><Btn onClick={save}>Lưu</Btn></>}
        >
          <Field label="Tên đồ uống"><input autoFocus className={inputCls} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
          <Field label="Giá tiền"><input type="number" inputMode="numeric" className={inputCls} value={edit.price} onChange={(e) => setEdit({ ...edit, price: e.target.value })} /></Field>
        </Modal>
      )}
    </div>
  );
};

// ---------------- TAB: HÓA ĐƠN HÔM NAY ----------------
const InvoiceTab = ({ showBill }) => {
  const [list, setList] = useState([]);
  const [detail, setDetail] = useState(null);
  const load = () => {
    const now = new Date();
    setList(store.get('invoices', []).filter((i) => sameDay(new Date(i.date), now)).sort((a, b) => new Date(b.date) - new Date(a.date)));
  };
  useEffect(load, []);
  return (
    <div className="max-w-2xl mx-auto p-3">
      <h2 className="text-xl font-bold mb-2 px-1">Hóa đơn hôm nay</h2>
      {list.length === 0 ? (
        <button onClick={load} className="w-full text-center text-slate-500 py-16">Chưa có hóa đơn nào hôm nay.<br />(Bấm vào đây để thử lại)</button>
      ) : (
        list.map((inv) => (
          <button key={inv.id} onClick={() => setDetail(inv)} className="w-full flex items-center gap-3 bg-white rounded-xl shadow-sm border border-slate-100 p-3 mb-2 text-left">
            <div className="w-10 h-10 rounded-full bg-slate-200 font-bold flex items-center justify-center shrink-0">
              {inv.carTypeName === DRINK_TYPE ? '🍹' : inv.carId ? inv.carId.substring(0, 2) : '#'}
            </div>
            <div className="min-w-0">
              <p className="font-semibold truncate">Mã HĐ: {inv.id} - {inv.carTypeName}</p>
              <p className="text-sm text-slate-500">Lúc: {fmtDate(inv.date, 'HH:mm')}</p>
            </div>
          </button>
        ))
      )}
      {detail && (
        <Modal
          title={`Chi tiết hóa đơn ${detail.id}`}
          onClose={() => setDetail(null)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setDetail(null)}>Đóng</Btn>
              <Btn onClick={() => { const i = detail; setDetail(null); showBill(billFor(i)); }} className="flex items-center gap-2"><Printer size={18} /> In Lại</Btn>
            </>
          }
        >
          <DetailRow label="Mã hóa đơn:" value={detail.id} />
          <DetailRow label="Thời gian:" value={fmtDate(detail.date, 'HH:mm dd/MM/yyyy')} />
          <DetailRow label="Tên xe:" value={`${detail.carTypeName} (${detail.carId ?? 'N/A'})`} />
          {detail.carTypeName !== DRINK_TYPE && <DetailRow label="Thời gian thuê:" value={`${detail.duration} phút`} />}
          {detail.note && (<><div className="border-t my-2" /><DetailRow label="Ghi chú:" value={detail.note} /></>)}
        </Modal>
      )}
    </div>
  );
};

// ---------------- TAB: CÀI ĐẶT GIÁ ----------------
const PricingTab = ({ toast }) => {
  const [types, setTypesState] = useState(loadTypes);
  const [cars, setCarsState] = useState(() => store.get('cars', []));
  const [carName, setCarName] = useState('');
  const [selType, setSelType] = useState(() => loadTypes()[0]?.id || '');
  const [typeEdit, setTypeEdit] = useState(null);
  const [priceEdit, setPriceEdit] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const setTypes = (n) => { setTypesState(n); store.set('car_types', n); };
  const setCars = (n) => { setCarsState(n); store.set('cars', n); };

  const addCar = () => {
    if (!carName.trim() || !selType) return toast('Vui lòng nhập tên xe và chọn loại xe.', 'warn');
    const car = { id: uid(), name: carName.trim(), priceTiers: [], status: 'available', startTime: null, durationInMinutes: null, invoiceId: null, carTypeId: selType };
    setCars([...store.get('cars', []), car]);
    setCarName('');
    toast(`Đã thêm xe "${car.name}" vào loại "${findType(types, selType).name}"!`);
  };

  const move = (idx, dir) => {
    const list = [...cars];
    const j = idx + dir;
    if (j < 0 || j >= list.length) return;
    [list[idx], list[j]] = [list[j], list[idx]];
    setCars(list);
  };

  const saveType = () => {
    if (!typeEdit.name.trim()) return;
    if (typeEdit.id) setTypes(types.map((t) => (t.id === typeEdit.id ? { ...typeEdit, name: typeEdit.name.trim() } : t)));
    else {
      const t = { ...typeEdit, id: uid(), name: typeEdit.name.trim() };
      setTypes([...types, t]);
      if (!selType) setSelType(t.id);
    }
    setTypeEdit(null);
  };

  const deleteType = (id) => {
    if (cars.some((c) => c.carTypeId === id)) return toast('Không thể xóa! Loại xe này đang được sử dụng.', 'warn');
    setConfirm({
      text: 'Bạn có chắc chắn muốn xóa loại xe này không?',
      run: () => {
        const next = types.filter((t) => t.id !== id);
        setTypes(next);
        if (selType === id) setSelType(next[0]?.id || '');
      },
    });
  };

  return (
    <div className="max-w-3xl mx-auto p-3 sm:p-4 space-y-6">
      <section>
        <SectionTitle icon={LayoutGrid} title="Quản Lý Loại Xe" />
        {types.map((t) => (
          <div key={t.id} className="flex items-center gap-3 bg-white rounded-xl shadow-sm border p-3 mb-2">
            <TypeIcon type={t} size={30} />
            <span className="flex-1 font-bold">{t.name}</span>
            <button className="text-blue-600 p-1" onClick={() => setTypeEdit({ ...t })}><Pencil size={20} /></button>
            <button className="text-red-600 p-1" onClick={() => deleteType(t.id)}><Trash2 size={20} /></button>
          </div>
        ))}
        <Btn kind="ghost" onClick={() => setTypeEdit({ name: '', icon: ICON_KEYS[0], color: COLORS[0] })} className="flex items-center gap-2 text-blue-600">
          <Plus size={18} /> {types.length ? 'Thêm loại xe khác' : 'Thêm loại xe đầu tiên'}
        </Btn>
      </section>

      <section>
        <SectionTitle icon={Plus} title="Thêm Xe Mới" />
        <div className="bg-white rounded-xl shadow-sm border p-4">
          <Field label="Tên xe (Ví dụ: Xe 01, Xe Xanh...)">
            <input className={inputCls} value={carName} onChange={(e) => setCarName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCar()} />
          </Field>
          {types.length ? (
            <Field label="Chọn loại xe">
              <select className={inputCls} value={selType} onChange={(e) => setSelType(e.target.value)}>
                {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
          ) : (
            <p className="mb-3">Vui lòng thêm loại xe trước khi thêm xe mới.</p>
          )}
          <Btn onClick={addCar} disabled={!types.length} className="w-full flex items-center justify-center gap-2"><Plus size={18} /> Thêm Xe</Btn>
        </div>
      </section>

      <section>
        <SectionTitle icon={ListOrdered} title="Danh Sách Xe Hiện Có" />
        {cars.length === 0 && <p className="text-center text-slate-500">Chưa có xe nào.</p>}
        {cars.map((car, idx) => {
          const t = findType(types, car.carTypeId);
          return (
            <div key={car.id} className="flex items-center gap-3 bg-white rounded-xl shadow-sm border p-3 mb-2">
              <TypeIcon type={t} size={36} />
              <div className="flex-1 min-w-0">
                <p className="font-bold truncate">{car.name}</p>
                <p className="text-sm text-slate-500">Loại: {t.name} - {(car.priceTiers || []).length} mức giá</p>
              </div>
              <div className="flex flex-col">
                <button className="text-slate-400 hover:text-slate-700 disabled:opacity-20" disabled={idx === 0} onClick={() => move(idx, -1)}><ArrowUp size={16} /></button>
                <button className="text-slate-400 hover:text-slate-700 disabled:opacity-20" disabled={idx === cars.length - 1} onClick={() => move(idx, 1)}><ArrowDown size={16} /></button>
              </div>
              <Btn kind="ghost" className="flex items-center gap-1 text-blue-600 !px-2" onClick={() => setPriceEdit({ car, tiers: [...(car.priceTiers || [])], d: '', p: '' })}>
                <Pencil size={16} /> Giá
              </Btn>
              <button className="text-red-600 p-1" onClick={() => setConfirm({ text: 'Bạn có chắc chắn muốn xóa xe này không?', run: () => setCars(store.get('cars', []).filter((c) => c.id !== car.id)) })}>
                <Trash2 size={20} />
              </button>
            </div>
          );
        })}
      </section>

      {typeEdit && (
        <Modal
          title={typeEdit.id ? 'Chỉnh sửa loại xe' : 'Thêm loại xe mới'}
          onClose={() => setTypeEdit(null)}
          actions={<><Btn kind="ghost" onClick={() => setTypeEdit(null)}>Hủy</Btn><Btn onClick={saveType}>Lưu</Btn></>}
        >
          <Field label="Tên loại xe"><input autoFocus className={inputCls} value={typeEdit.name} onChange={(e) => setTypeEdit({ ...typeEdit, name: e.target.value })} /></Field>
          <p className="text-xs font-bold text-slate-500 mb-1">Chọn biểu tượng</p>
          <div className="flex flex-wrap gap-2 mb-4">
            {ICON_KEYS.map((k) => {
              const I = CAR_ICONS[k];
              return (
                <button key={k} onClick={() => setTypeEdit({ ...typeEdit, icon: k })} className={`p-2 rounded-lg border-2 ${typeEdit.icon === k ? 'border-blue-600 bg-blue-50' : 'border-transparent bg-slate-100'}`}>
                  <I size={24} />
                </button>
              );
            })}
          </div>
          <p className="text-xs font-bold text-slate-500 mb-1">Chọn một màu</p>
          <ColorPicker colors={COLORS} value={typeEdit.color} onChange={(c) => setTypeEdit({ ...typeEdit, color: c })} />
        </Modal>
      )}

      {priceEdit && (
        <Modal
          title={`Chỉnh sửa giá cho: ${priceEdit.car.name}`}
          onClose={() => setPriceEdit(null)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setPriceEdit(null)}>Hủy</Btn>
              <Btn onClick={() => {
                setCars(store.get('cars', []).map((c) => (c.id === priceEdit.car.id ? { ...c, priceTiers: priceEdit.tiers } : c)));
                setPriceEdit(null);
              }}>Lưu thay đổi</Btn>
            </>
          }
        >
          {priceEdit.tiers.length === 0 && <p className="text-center text-slate-500 py-3">Chưa có mức giá nào.</p>}
          {priceEdit.tiers.map((t, i) => (
            <div key={i} className="flex items-center justify-between border-b py-2">
              <div><p className="font-semibold">{t.duration} phút</p><p className="text-sm text-slate-500">{fmtMoney(t.price)}</p></div>
              <button className="text-red-600" onClick={() => setPriceEdit({ ...priceEdit, tiers: priceEdit.tiers.filter((_, j) => j !== i) })}><Trash2 size={18} /></button>
            </div>
          ))}
          <div className="grid grid-cols-2 gap-2 mt-3">
            <input type="number" inputMode="numeric" placeholder="Phút" className={inputCls} value={priceEdit.d} onChange={(e) => setPriceEdit({ ...priceEdit, d: e.target.value })} />
            <input type="number" inputMode="numeric" placeholder="Giá" className={inputCls} value={priceEdit.p} onChange={(e) => setPriceEdit({ ...priceEdit, p: e.target.value })} />
          </div>
          <Btn className="w-full mt-3" onClick={() => {
            const d = parseInt(priceEdit.d, 10);
            const p = Number(priceEdit.p);
            if (Number.isNaN(d) || priceEdit.p === '' || Number.isNaN(p)) return;
            const tiers = [...priceEdit.tiers, { duration: d, price: p }].sort((a, b) => a.duration - b.duration);
            setPriceEdit({ ...priceEdit, tiers, d: '', p: '' });
          }}>Thêm mức giá</Btn>
        </Modal>
      )}

      {confirm && (
        <Modal
          title="Xác nhận xóa"
          onClose={() => setConfirm(null)}
          actions={<><Btn kind="ghost" onClick={() => setConfirm(null)}>Hủy</Btn><Btn kind="dangerText" onClick={() => { confirm.run(); setConfirm(null); }}>Xóa</Btn></>}
        >
          {confirm.text}
        </Modal>
      )}
    </div>
  );
};

export const SectionTitle = ({ icon: Icon, title }) => (
  <div className="flex items-center gap-2 mb-2 text-slate-800">
    <Icon size={20} className="text-slate-500" />
    <h3 className="text-lg font-bold">{title}</h3>
  </div>
);

export const ColorPicker = ({ colors, value, onChange }) => (
  <div className="flex flex-wrap gap-2">
    {colors.map((c) => (
      <button key={c} onClick={() => onChange(c)} className="w-9 h-9 rounded-full" style={{ background: c, outline: value === c ? '3px solid #1e3a8a' : 'none', outlineOffset: 2 }} />
    ))}
  </div>
);

// ---------------- APP ----------------
const STAT_OPTIONS = {
  nameLabel: 'Mã xe:',
  typeLabel: 'Loại xe:',
  showDuration: true,
  byNameTab: 'Theo xe',
  byTypeTab: 'Theo loại xe',
  byNameTitle: 'Doanh thu theo xe',
  byTypeTitle: 'Doanh thu theo loại xe',
  byNamePrefix: 'Xe ',
  withCounts: false,
  unitLabel: 'thuê',
};

// embedded: các tab của app nằm trong thanh tab chung của trang nhân viên (tab = 0 Danh Sách Xe, 1 Hóa Đơn)
export default function CarApp({ onLogout, startAdmin = false, exitLabel, embedded = false, tab: tabProp = 0 }) {
  const [toastNode, toast] = useToast();
  // Cài Đặt Giá + Thống Kê chỉ dành cho tài khoản admin của web (mở từ tab Dịch Vụ)
  const admin = startAdmin;
  const { ready, offline, rev } = useCloudStore(store, sync);
  const [tabState, setTab] = useState(0);
  const tab = embedded ? tabProp : tabState;
  const [bill, setBill] = useState(null);
  const [drinks, setDrinks] = useState(false);
  useEffect(() => { setDrinks(false); }, [tabProp]);

  // Quản lý menu đồ uống: chỉ admin
  const askAdmin = async () => {
    if (!admin) toast('Chỉ tài khoản admin mới quản lý được menu.', 'warn');
    return admin;
  };

  const tabs = useMemo(() => {
    const base = [
      { label: 'Danh Sách Xe', icon: CarIcon },
      { label: 'Hóa Đơn', icon: Receipt },
    ];
    // Nhân viên chỉ có Danh Sách Xe (không xem hóa đơn cũ); admin thấy hết
    return admin ? [...base, { label: 'Cài Đặt Giá', icon: Tag }, { label: 'Thống Kê', icon: BarChart3 }] : [base[0]];
  }, [admin]);

  if (!ready) return embedded ? <CloudLoading inline /> : <CloudLoading />;

  const content = drinks ? (
    <DrinkOrderScreen onBack={() => setDrinks(false)} toast={toast} showBill={setBill} askAdmin={askAdmin} />
  ) : (
    <>
      {tab === 0 && <CarListTab key={rev} toast={toast} showBill={setBill} openDrinks={() => setDrinks(true)} />}
      {tab === 1 && admin && <InvoiceTab key={rev} showBill={setBill} />}
      {tab === 2 && admin && <PricingTab toast={toast} />}
      {tab === 3 && admin && <StatisticsTab key={rev} store={store} sync={sync} toast={toast} options={STAT_OPTIONS} />}
    </>
  );

  if (embedded) {
    return (
      <div className="svc-embed -mx-4 lg:mx-0">
        {offline && <OfflineBanner />}
        {content}
        <BillModal bill={bill} onClose={() => setBill(null)} />
        {toastNode}
      </div>
    );
  }

  return (
    <AppShell
      title="Quản Lý Xe Điện Trẻ Em"
      offline={offline}
      exitLabel={exitLabel}
      tabs={tabs}
      active={tab}
      setActive={(i) => { setTab(i); setDrinks(false); }}
      isAdmin={admin}
      onToggleAdmin={undefined}
      onLogout={onLogout}
      store={store}
      backupName="qlxe"
      allowBackup={admin}
      toast={toast}
    >
      {content}
      <BillModal bill={bill} onClose={() => setBill(null)} />
      {toastNode}
    </AppShell>
  );
}
