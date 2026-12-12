// Ứng dụng Quản lý trò chơi trong công viên: nhà phao, câu cá, tàu lửa... (chuyển từ app Flutter QLDV3trochoi)
import React, { useEffect, useMemo, useState } from 'react';
import {
  Receipt, Tag, BarChart3, Gamepad2, Joystick, FerrisWheel, Ticket, Droplet, Wine, Coffee, Pizza,
  Plus, Pencil, Trash2, Printer, ArrowLeft, FilePenLine, LayoutGrid, ListOrdered, Loader2,
} from 'lucide-react';
import { createStore, createInvoiceIdGenerator, createSyncService, fmtMoney, fmtDate, localIso, sameDay, uid, stamp, logAction } from './common';
import {
  useToast, Modal, Btn, Field, inputCls, BillModal, BillPaper, BillText, BillRow, BillDash, BillDots,
  BillFooter, StatisticsTab, DetailRow, useCloudStore, CloudLoading, OfflineBanner,
} from './ui';
import { AppShell } from './shell';
import { SectionTitle, ColorPicker } from './CarApp';
import TrainTab from './TrainTab';
import { TrainFront } from 'lucide-react';

const store = createStore('qlvt');
const ids = createInvoiceIdGenerator(store, 'HD2');
const sync = createSyncService(store);

const ICONS = { game: Gamepad2, video: Joystick, attraction: FerrisWheel, ticket: Ticket, water: Droplet, bar: Wine, drink: Coffee, food: Pizza };
const ICON_KEYS = Object.keys(ICONS);
const COLORS = ['#F44336', '#2196F3', '#4CAF50', '#FF9800', '#9C27B0', '#009688', '#E91E63'];
const GREY = '#9E9E9E';
const BLUE = '#2196F3';
const WATER = 'Nước';

const DEFAULT_TYPES = [
  { id: '1', name: 'Trò chơi', icon: 'game', color: GREY },
  { id: '2', name: WATER, icon: 'water', color: BLUE },
];
const loadTypes = () => {
  const t = store.get('car_types', []);
  if (!t.length) {
    store.set('car_types', DEFAULT_TYPES);
    return DEFAULT_TYPES;
  }
  return t;
};
const TypeIcon = ({ type, size = 24, color }) => {
  const I = ICONS[type?.icon] || Gamepad2;
  return <I size={size} color={color || type?.color || GREY} />;
};
const itemColor = (inv, services, types) => {
  const s = services.find((x) => x.name === inv.carId);
  if (s?.colorValue) return s.colorValue;
  return types.find((t) => t.name === inv.carTypeName)?.color || '#000';
};

// ---------------- BILL GỘP ----------------
const CombinedBill = ({ items, baseId }) => {
  const total = items.reduce((s, i) => s + i.finalAmount, 0);
  return (
    <BillPaper>
      <BillText size={30} bold center>HÓA ĐƠN THANH TOÁN</BillText>
      <div style={{ height: 14 }} />
      <BillRow label="Mã HĐ:" value={baseId} size={22} />
      <BillRow label="Thời gian:" value={fmtDate(items[0].date, 'HH:mm dd/MM/yyyy')} size={22} />
      <div style={{ height: 10 }} />
      <BillDash />
      <div style={{ height: 10 }} />
      {items.map((inv, i) => (
        <div key={i} style={{ padding: '4px 0' }}>
          <BillText size={22} bold>{`${i + 1}. ${inv.carTypeName} (${inv.carId})`}</BillText>
          <BillText size={22}>{`   SL: ${inv.quantity} x ${Math.round(inv.amount / inv.quantity).toLocaleString('vi-VN')}`}</BillText>
          {inv.discountPercent > 0 && <BillText size={22}>{`   Giảm giá: ${inv.discountPercent}%`}</BillText>}
          <BillText size={22} right>{fmtMoney(inv.finalAmount)}</BillText>
        </div>
      ))}
      <div style={{ height: 8 }} />
      <BillDots />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
        <BillText size={24} bold>THANH TOÁN:</BillText>
        <BillText size={32} bold>{fmtMoney(total, 'đ')}</BillText>
      </div>
      <div style={{ height: 16 }} />
      <BillFooter />
    </BillPaper>
  );
};

// ---------------- TAB: HÓA ĐƠN (gộp theo mã) ----------------
const CombinedTab = ({ showBill, openCreate }) => {
  const [groups, setGroups] = useState({});
  const [detail, setDetail] = useState(null);
  const types = useMemo(loadTypes, []);
  const services = useMemo(() => store.get('cars', []), []);

  useEffect(() => {
    sync.syncUnsynced();
    const now = new Date();
    const today = store.get('invoices', []).filter((i) => sameDay(new Date(i.date), now));
    today.sort((a, b) => b.id.localeCompare(a.id));
    const g = {};
    today.forEach((inv) => {
      const base = inv.id.split('-').slice(0, 2).join('-');
      (g[base] = g[base] || []).push(inv);
    });
    setGroups(g);
  }, []);

  const keys = Object.keys(groups).sort((a, b) => new Date(groups[b][0].date) - new Date(groups[a][0].date));

  return (
    <div className="max-w-2xl mx-auto p-3 pb-24">
      {keys.length === 0 ? (
        <p className="text-center text-lg text-slate-400 py-20">Chưa có hóa đơn nào hôm nay</p>
      ) : (
        keys.map((k) => {
          const list = groups[k];
          return (
            <button key={k} onClick={() => setDetail({ baseId: k, list: [...list].sort((a, b) => a.id.localeCompare(b.id)) })} className="w-full flex items-center gap-3 bg-white rounded-xl shadow-sm border border-slate-100 p-3 mb-2 text-left">
              <div className="w-10 h-10 rounded-full bg-slate-200 font-bold flex items-center justify-center shrink-0">{list.length}</div>
              <div className="min-w-0">
                <p className="font-semibold truncate">Mã HĐ: {k} - {list.length > 1 ? 'Nhiều dịch vụ' : list[0].carTypeName}</p>
                <p className="text-sm text-slate-500">Lúc: {fmtDate(list[0].date, 'HH:mm')}</p>
              </div>
            </button>
          );
        })
      )}
      <button onClick={openCreate} className="fixed bottom-6 right-6 w-14 h-14 rounded-2xl bg-blue-600 text-white shadow-xl flex items-center justify-center z-20" title="Tạo hóa đơn mới">
        <Plus size={28} />
      </button>
      {detail && (
        <Modal
          title={`Chi tiết hóa đơn ${detail.baseId}`}
          onClose={() => setDetail(null)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setDetail(null)}>Đóng</Btn>
              <Btn onClick={() => { const d = detail; setDetail(null); showBill(<CombinedBill items={d.list} baseId={d.baseId} />); }} className="flex items-center gap-2">
                <Printer size={18} /> In Hóa Đơn
              </Btn>
            </>
          }
        >
          <DetailRow label="Mã hóa đơn:" value={detail.baseId} />
          <DetailRow label="Thời gian:" value={fmtDate(detail.list[0].date, 'HH:mm dd/MM/yyyy')} />
          <div className="border-t my-2" />
          {detail.list.map((inv, i) => (
            <p key={inv.id} className="font-bold py-1" style={{ color: itemColor(inv, services, types) }}>
              {i + 1}. {inv.carTypeName} ({inv.carId})
            </p>
          ))}
        </Modal>
      )}
    </div>
  );
};

// ---------------- TẠO HÓA ĐƠN ----------------
const DISCOUNTS = [0, 10, 15, 20, 25, 50];

const CreateInvoiceScreen = ({ onBack, onSaved, toast, showBill }) => {
  const types = useMemo(loadTypes, []);
  const services = useMemo(() => store.get('cars', []), []);
  const [items, setItems] = useState([]);
  const [adding, setAdding] = useState(null); // type
  const [showStart, setShowStart] = useState(() => ids.isFirstOfDay());
  const [startNo, setStartNo] = useState('');
  const [saving, setSaving] = useState(false);
  const total = items.reduce((s, i) => s + i.finalAmount, 0);

  const openAdd = (type) => {
    if (!services.some((s) => s.carTypeId === type.id)) return toast(`Không có dịch vụ nào thuộc loại "${type.name}"`, 'warn');
    setAdding(type);
  };

  const saveAndPrint = () => {
    if (!items.length) return toast('Vui lòng thêm ít nhất một dịch vụ', 'warn');
    setSaving(true);
    try {
      if (showStart && startNo) {
        const n = parseInt(startNo, 10);
        if (n > 0) {
          ids.setStartingNumber(n);
          logAction('qlvt', 'Nhập số đầu ca', `Số hóa đơn đầu ca: ${n}`);
        }
      }
      const baseId = ids.next();
      const now = localIso();
      const saved = items.map((it, i) => ({ ...it, ...stamp(), id: `${baseId}-${String(i + 1).padStart(2, '0')}`, date: now }));
      store.set('invoices', [...store.get('invoices', []), ...saved]);
      saved.forEach((inv) => sync.syncInvoice(inv));
      logAction('qlvt', 'Tạo hóa đơn', `HĐ ${baseId}: ${saved.map((x) => `${x.carTypeName} ${x.carId || ''}${x.quantity > 1 ? ` x${x.quantity}` : ''}`.trim()).join(', ')} – ${fmtMoney(total)}`, { invoiceId: baseId });
      toast(`Đã lưu hóa đơn ${baseId}`);
      onSaved();
      showBill(<CombinedBill items={saved} baseId={baseId} />);
    } catch (e) {
      toast(`Lỗi khi xử lý hóa đơn: ${e.message}`, 'error');
      setSaving(false);
    }
  };

  const nextNo = String(ids.current() + 1).padStart(4, '0');

  return (
    <div className="max-w-2xl mx-auto flex flex-col min-h-[calc(100vh-56px)]">
      <div className="flex items-center gap-2 p-3 bg-white border-b sticky top-14 z-10">
        {onBack && <button onClick={onBack} className="p-2 rounded-lg hover:bg-slate-100"><ArrowLeft size={20} /></button>}
        <h2 className="font-bold text-lg">Tạo Hóa Đơn Mới</h2>
      </div>
      <div className="flex flex-wrap gap-2 p-3">
        {types.map((t) => (
          <button key={t.id} onClick={() => openAdd(t)} className="flex items-center gap-2 px-3 py-2 rounded-full font-semibold shadow-sm" style={{ background: t.color }}>
            <TypeIcon type={t} size={18} color="#fff" />
            <span className="text-black">{t.name}</span>
          </button>
        ))}
      </div>
      <div className="border-t flex-1 bg-white">
        {items.length === 0 ? (
          <p className="text-center text-slate-400 py-16">Chưa có dịch vụ nào được thêm</p>
        ) : (
          items.map((it, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3 border-b">
              <div className="w-9 h-9 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center">{i + 1}</div>
              <div className="flex-1 min-w-0">
                <p className="font-bold truncate" style={{ color: itemColor(it, services, types) }}>{it.carId || 'Dịch vụ không tên'}</p>
                <p className="text-sm text-slate-500">Loại: {it.carTypeName} - SL: {it.quantity}</p>
              </div>
              <span className="font-bold whitespace-nowrap">{fmtMoney(it.finalAmount)}</span>
              <button onClick={() => setItems(items.filter((_, j) => j !== i))} className="text-red-600 p-1"><Trash2 size={20} /></button>
            </div>
          ))
        )}
      </div>
      <div className="sticky bottom-0 bg-white border-t p-4 shadow-[0_-2px_10px_rgba(0,0,0,0.06)]">
        {showStart && (
          <div className="mb-3">
            <input
              inputMode="numeric"
              maxLength={4}
              className={inputCls}
              placeholder="Nhập số HĐ bắt đầu (ví dụ: 0050) - bỏ trống để bắt đầu từ 1"
              value={startNo}
              onChange={(e) => setStartNo(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
            <p className="text-xs text-slate-500 mt-1">
              Số đầu ca. Hóa đơn tiếp theo sẽ là số {startNo ? startNo.padStart(4, '0') : nextNo}.
            </p>
          </div>
        )}
        <div className="flex items-center gap-3">
          <span className="text-xl font-bold flex-1 truncate">Tổng: {fmtMoney(total)}</span>
          <button onClick={() => setShowStart(true)} title="Sửa số hóa đơn bắt đầu" className="p-2 text-blue-600 rounded-lg hover:bg-blue-50">
            <FilePenLine size={24} />
          </button>
          <Btn onClick={saveAndPrint} disabled={saving} className="flex items-center gap-2 text-lg px-6 py-3">
            {saving ? <Loader2 size={20} className="animate-spin" /> : <Printer size={20} />}
            {saving ? 'Đang xử lý...' : 'IN & LƯU'}
          </Btn>
        </div>
      </div>
      {adding && (
        <AddServiceDialog
          type={adding}
          services={services.filter((s) => s.carTypeId === adding.id)}
          onClose={() => setAdding(null)}
          onAdd={(inv) => { setItems([...items, inv]); setAdding(null); }}
        />
      )}
    </div>
  );
};

const AddServiceDialog = ({ type, services, onClose, onAdd }) => {
  const [svcId, setSvcId] = useState(services[0]?.id);
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState(String(Math.round(services[0]?.price || 0)));
  const [discount, setDiscount] = useState(0);
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const svc = services.find((s) => s.id === svcId);

  const add = () => {
    const q = parseInt(qty, 10);
    if (!(q > 0)) return setErr('Số lượng phải lớn hơn 0');
    if (price === '') return setErr('Vui lòng nhập đơn giá');
    const p = Number(price) || 0;
    const amount = p * q;
    onAdd({
      id: `temp_${Date.now()}`,
      date: localIso(),
      carId: svc.name,
      carTypeName: type.name,
      amount,
      discountPercent: discount,
      finalAmount: amount * (1 - discount / 100),
      note: note.trim(),
      quantity: q,
      duration: 0,
    });
  };

  return (
    <Modal
      title={`Thêm Dịch Vụ: ${type.name}`}
      onClose={onClose}
      actions={<><Btn kind="ghost" onClick={onClose}>Hủy</Btn><Btn onClick={add}>Thêm</Btn></>}
    >
      <Field label="Chọn dịch vụ">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-full shrink-0" style={{ background: svc?.colorValue || type.color }} />
          <select className={inputCls} value={svcId} onChange={(e) => {
            const s = services.find((x) => x.id === e.target.value);
            setSvcId(e.target.value);
            setPrice(String(Math.round(s?.price || 0)));
          }}>
            {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      </Field>
      <Field label="Số lượng">
        <input inputMode="numeric" className={inputCls} value={qty} onChange={(e) => { setQty(e.target.value.replace(/\D/g, '')); setErr(''); }} />
      </Field>
      <Field label="Đơn giá">
        <input inputMode="numeric" className={inputCls} value={price} onChange={(e) => { setPrice(e.target.value.replace(/\D/g, '')); setErr(''); }} />
      </Field>
      <Field label="Giảm giá">
        <select className={inputCls} value={discount} onChange={(e) => setDiscount(Number(e.target.value))}>
          {DISCOUNTS.map((p) => <option key={p} value={p}>{p === 0 ? 'Không giảm' : `${p}%`}</option>)}
        </select>
      </Field>
      <Field label="Ghi chú (tùy chọn)">
        <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {err && <p className="text-red-600 text-sm">{err}</p>}
    </Modal>
  );
};

// ---------------- TAB: CÀI ĐẶT GIÁ ----------------
const PricingTab = ({ toast }) => {
  const [types, setTypesState] = useState(loadTypes);
  const [services, setServicesState] = useState(() => store.get('cars', []));
  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [selType, setSelType] = useState(() => loadTypes()[0]?.id || '');
  const [color, setColor] = useState(COLORS[0]);
  const [typeEdit, setTypeEdit] = useState(null);
  const [svcEdit, setSvcEdit] = useState(null);
  const [confirm, setConfirm] = useState(null);

  const setTypes = (n) => { setTypesState(n); store.set('car_types', n); };
  const setServices = (n) => { setServicesState(n); store.set('cars', n); };
  const typeOf = (id) => types.find((t) => t.id === id) || { name: 'Không rõ', icon: 'game', color: GREY };
  const selIsWater = typeOf(selType).name === WATER;

  const addService = () => {
    const p = Number(price);
    if (!name.trim() || !selType || price === '' || Number.isNaN(p) || p < 0) return toast('Vui lòng nhập tên và giá hợp lệ.', 'warn');
    const svc = {
      id: uid(),
      name: name.trim(),
      price: p,
      carTypeId: selType,
      colorValue: selIsWater ? (types.find((t) => t.name === WATER)?.color || BLUE) : color,
    };
    setServices([...services, svc]);
    setName('');
    setPrice('');
    setColor(COLORS[0]);
    toast(`Đã thêm dịch vụ "${svc.name}"!`);
  };

  const saveType = () => {
    const n = typeEdit.name.trim();
    if (!n) return;
    if (typeEdit.id) setTypes(types.map((t) => (t.id === typeEdit.id ? { ...t, name: n, icon: typeEdit.icon } : t)));
    else {
      const t = { id: uid(), name: n, icon: typeEdit.icon, color: n === WATER ? BLUE : GREY };
      setTypes([...types, t]);
      if (!selType) setSelType(t.id);
    }
    setTypeEdit(null);
  };

  const deleteType = (id) => {
    if (services.some((s) => s.carTypeId === id)) return toast('Không thể xóa! Loại dịch vụ này đang được sử dụng.', 'warn');
    setConfirm({
      text: 'Bạn có chắc chắn muốn xóa loại dịch vụ này không?',
      run: () => {
        const next = types.filter((t) => t.id !== id);
        setTypes(next);
        if (selType === id) setSelType(next[0]?.id || '');
      },
    });
  };

  const move = (idx, dir) => {
    const list = [...services];
    const j = idx + dir;
    if (j < 0 || j >= list.length) return;
    [list[idx], list[j]] = [list[j], list[idx]];
    setServices(list);
  };

  return (
    <div className="max-w-3xl mx-auto p-3 sm:p-4 space-y-6">
      <section>
        <SectionTitle icon={LayoutGrid} title="Quản Lý Loại Dịch Vụ" />
        {types.map((t) => (
          <div key={t.id} className="flex items-center gap-3 bg-white rounded-xl shadow-sm border p-3 mb-2">
            <TypeIcon type={t} size={30} />
            <span className="flex-1 font-bold">{t.name}</span>
            <button className="text-blue-600 p-1" onClick={() => setTypeEdit({ ...t })}><Pencil size={20} /></button>
            <button className="text-red-600 p-1" onClick={() => deleteType(t.id)}><Trash2 size={20} /></button>
          </div>
        ))}
        <Btn kind="ghost" onClick={() => setTypeEdit({ name: '', icon: ICON_KEYS[0] })} className="flex items-center gap-2 text-blue-600">
          <Plus size={18} /> {types.length ? 'Thêm loại dịch vụ khác' : 'Thêm loại dịch vụ đầu tiên'}
        </Btn>
      </section>

      <section>
        <SectionTitle icon={Plus} title="Thêm Dịch Vụ Mới" />
        <div className="bg-white rounded-xl shadow-sm border p-4">
          <Field label="Tên dịch vụ"><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          {types.length ? (
            <Field label="Chọn loại dịch vụ">
              <select className={inputCls} value={selType} onChange={(e) => setSelType(e.target.value)}>
                {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </Field>
          ) : (
            <p className="mb-3">Vui lòng thêm loại dịch vụ trước.</p>
          )}
          <Field label="Giá (VNĐ)">
            <input inputMode="numeric" className={inputCls} value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} />
          </Field>
          {!selIsWater && (
            <div className="mb-4">
              <p className="text-xs font-bold text-slate-500 mb-1">Chọn màu cho dịch vụ</p>
              <ColorPicker colors={COLORS} value={color} onChange={setColor} />
            </div>
          )}
          <Btn onClick={addService} disabled={!types.length} className="w-full">Lưu Dịch Vụ Mới</Btn>
        </div>
      </section>

      <section>
        <SectionTitle icon={ListOrdered} title="Danh Sách Dịch Vụ" />
        {services.length === 0 && <p className="text-center text-slate-500">Chưa có dịch vụ nào được thêm.</p>}
        {services.map((s, idx) => {
          const t = typeOf(s.carTypeId);
          return (
            <div key={s.id} className="flex items-center gap-3 bg-white rounded-xl shadow-sm border p-3 mb-2">
              <TypeIcon type={t} size={36} color={s.colorValue || t.color} />
              <div className="flex-1 min-w-0">
                <p className="font-bold truncate">{s.name}</p>
                <p className="text-sm text-slate-500">Loại: {t.name} - {fmtMoney(s.price)}</p>
              </div>
              <div className="flex flex-col text-slate-400">
                <button disabled={idx === 0} className="disabled:opacity-20" onClick={() => move(idx, -1)}>▲</button>
                <button disabled={idx === services.length - 1} className="disabled:opacity-20" onClick={() => move(idx, 1)}>▼</button>
              </div>
              <Btn kind="warnText" className="flex items-center gap-1 !px-2" onClick={() => setSvcEdit({ ...s, priceText: String(Math.round(s.price)), isWater: t.name === WATER })}>
                <Pencil size={16} /> Sửa
              </Btn>
              <button className="text-red-600 p-1" onClick={() => setConfirm({ text: 'Bạn có chắc chắn muốn xóa dịch vụ này không?', run: () => setServices(store.get('cars', []).filter((x) => x.id !== s.id)) })}>
                <Trash2 size={20} />
              </button>
            </div>
          );
        })}
      </section>

      {typeEdit && (
        <Modal
          title={typeEdit.id ? 'Chỉnh sửa loại dịch vụ' : 'Thêm loại dịch vụ mới'}
          onClose={() => setTypeEdit(null)}
          actions={<><Btn kind="ghost" onClick={() => setTypeEdit(null)}>Hủy</Btn><Btn onClick={saveType}>Lưu</Btn></>}
        >
          <Field label="Tên loại dịch vụ"><input autoFocus className={inputCls} value={typeEdit.name} onChange={(e) => setTypeEdit({ ...typeEdit, name: e.target.value })} /></Field>
          <p className="text-xs font-bold text-slate-500 mb-1">Chọn biểu tượng</p>
          <div className="flex flex-wrap gap-2">
            {ICON_KEYS.map((k) => {
              const I = ICONS[k];
              return (
                <button key={k} onClick={() => setTypeEdit({ ...typeEdit, icon: k })} className={`p-2 rounded-lg border-2 ${typeEdit.icon === k ? 'border-blue-600 bg-blue-50' : 'border-transparent bg-slate-100'}`}>
                  <I size={24} />
                </button>
              );
            })}
          </div>
        </Modal>
      )}

      {svcEdit && (
        <Modal
          title={`Chỉnh sửa: ${svcEdit.name}`}
          onClose={() => setSvcEdit(null)}
          actions={
            <>
              <Btn kind="ghost" onClick={() => setSvcEdit(null)}>Hủy</Btn>
              <Btn onClick={() => {
                const p = Number(svcEdit.priceText);
                if (svcEdit.priceText === '' || Number.isNaN(p) || p < 0) return;
                setServices(services.map((x) => (x.id === svcEdit.id ? { ...x, price: p, colorValue: svcEdit.isWater ? x.colorValue : svcEdit.colorValue } : x)));
                setSvcEdit(null);
              }}>Lưu thay đổi</Btn>
            </>
          }
        >
          <Field label="Giá (VNĐ)">
            <input autoFocus inputMode="numeric" className={inputCls} value={svcEdit.priceText} onChange={(e) => setSvcEdit({ ...svcEdit, priceText: e.target.value.replace(/\D/g, '') })} />
          </Field>
          {!svcEdit.isWater && <ColorPicker colors={COLORS} value={svcEdit.colorValue} onChange={(c) => setSvcEdit({ ...svcEdit, colorValue: c })} />}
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

// ---------------- APP ----------------
const STAT_OPTIONS = {
  nameLabel: 'Tên:',
  typeLabel: 'Loại :',
  showDuration: false,
  byNameTab: 'Theo tên',
  byTypeTab: 'Theo loại',
  byNameTitle: 'Doanh thu theo',
  byTypeTitle: 'Doanh thu theo loại',
  withCounts: true,
  unitLabel: 'thuê',
};

// embedded: tab nằm trong thanh tab chung của trang nhân viên (0 = Tạo hóa đơn, 1 = Tàu Lửa)
export default function GameApp({ onLogout, startAdmin = false, exitLabel, embedded = false, tab: tabProp = 0 }) {
  const [toastNode, toast] = useToast();
  // Cài Đặt Giá + Thống Kê chỉ dành cho tài khoản admin của web (mở từ tab Dịch Vụ)
  const admin = startAdmin;
  const { ready, offline, rev } = useCloudStore(store, sync);
  const [tabState, setTab] = useState(0);
  const tab = embedded ? tabProp : tabState;
  const [bill, setBill] = useState(null);
  const [creating, setCreating] = useState(false);
  const [listKey, setListKey] = useState(0);

  const tabs = useMemo(() => {
    const base = [{ label: 'Hóa Đơn', icon: Receipt }, { label: 'Tàu Lửa', icon: TrainFront }];
    return admin ? [...base, { label: 'Cài Đặt Giá', icon: Tag }, { label: 'Thống Kê', icon: BarChart3 }] : base;
  }, [admin]);

  if (!ready) return embedded ? <CloudLoading inline /> : <CloudLoading />;

  // Nhân viên: chỉ tạo hóa đơn mới, không xem danh sách hóa đơn cũ (cần xem / xóa thì nhắn admin)
  const train = <TrainTab store={store} ids={ids} sync={sync} toast={toast} showBill={setBill} makeBill={(items, baseId) => <CombinedBill items={items} baseId={baseId} />} admin={admin} rev={rev} />;
  const content = tab === 1 ? train : !admin ? (
    <>
      <CreateInvoiceScreen
        key={listKey}
        onBack={null}
        onSaved={() => setListKey((k) => k + 1)}
        toast={toast}
        showBill={setBill}
      />
      <p className="text-center text-xs text-slate-400 px-4 pb-6">Cần xem lại hoặc xóa hóa đơn: nhắn admin.</p>
    </>
  ) : creating ? (
    <CreateInvoiceScreen
      onBack={() => setCreating(false)}
      onSaved={() => { setCreating(false); setListKey((k) => k + 1); }}
      toast={toast}
      showBill={setBill}
    />
  ) : (
    <>
      {tab === 0 && <CombinedTab key={`${listKey}-${rev}`} showBill={setBill} openCreate={() => setCreating(true)} />}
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
      title="Quản Lý Trò Chơi"
      offline={offline}
      exitLabel={exitLabel}
      tabs={tabs}
      active={tab}
      setActive={(i) => { setTab(i); setCreating(false); }}
      isAdmin={admin}
      onToggleAdmin={undefined}
      onLogout={onLogout}
      store={store}
      backupName="qltrochoi"
      allowBackup={admin}
      toast={toast}
    >
      {content}
      <BillModal bill={bill} onClose={() => setBill(null)} />
      {toastNode}
    </AppShell>
  );
}
