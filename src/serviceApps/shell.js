import React, { useRef, useState } from 'react';
import { Printer, Settings, EyeOff, LogOut, Download, Upload, EllipsisVertical, ArrowLeft } from 'lucide-react';
import { PrinterHelp } from './ui';
import { downloadBackup, readBackupFile } from './common';

// Thanh trên cùng: các tab, menu máy in / sao lưu, nút chế độ Admin, đăng xuất.
export const AppShell = ({
  title,
  tabs,
  active,
  setActive,
  isAdmin,
  onToggleAdmin,
  onLogout,
  exitLabel,
  offline,
  store,
  backupName,
  allowBackup,
  toast,
  children,
}) => {
  const [menu, setMenu] = useState(false);
  const [printerHelp, setPrinterHelp] = useState(false);
  const fileRef = useRef(null);

  const restore = async (file) => {
    if (!file) return;
    try {
      const data = await readBackupFile(file);
      await store.importAll(data);
      toast('Phục hồi dữ liệu thành công! Đang tải lại...');
      setTimeout(() => window.location.reload(), 1200);
    } catch (e) {
      toast(e.message, 'error');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white shadow-sm sticky top-0 z-50">
        <div className="flex items-center gap-2 px-2 sm:px-4 h-14">
          {exitLabel && (
            <button onClick={onLogout} className="p-2 -ml-1 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0" title={exitLabel}>
              <ArrowLeft size={20} />
            </button>
          )}
          <h1 className="font-bold text-slate-800 truncate hidden md:block mr-2">{title}</h1>
          <nav className="flex-1 flex overflow-x-auto">
            {tabs.map((t, i) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.label}
                  onClick={() => setActive(i)}
                  className={`flex-1 min-w-[72px] flex flex-col items-center justify-center py-1 border-b-[3px] text-[11px] sm:text-xs font-semibold ${
                    active === i ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500'
                  }`}
                >
                  <Icon size={20} />
                  {t.label}
                </button>
              );
            })}
          </nav>
          <div className="relative">
            <button onClick={() => setMenu(!menu)} className="p-2 rounded-lg text-slate-600 hover:bg-slate-100" title="Tùy chọn In & Dữ liệu">
              <EllipsisVertical size={22} />
            </button>
            {menu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
                <div className="absolute right-0 top-11 z-50 bg-white rounded-xl shadow-xl border w-56 py-1">
                  <MenuItem icon={Printer} label="Kết nối máy in" onClick={() => { setMenu(false); setPrinterHelp(true); }} />
                  {allowBackup && (
                    <>
                      <div className="border-t my-1" />
                      <MenuItem icon={Download} label="Sao lưu dữ liệu" onClick={() => { setMenu(false); downloadBackup(store, backupName); toast('Đã tải file sao lưu.'); }} />
                      <MenuItem icon={Upload} label="Phục hồi dữ liệu" onClick={() => {
                        setMenu(false);
                        if (window.confirm('Thao tác này sẽ XÓA SẠCH dữ liệu hiện tại và thay thế bằng dữ liệu từ file sao lưu. Bạn có chắc chắn muốn tiếp tục?')) fileRef.current.click();
                      }} />
                    </>
                  )}
                  <div className="border-t my-1" />
                  {onToggleAdmin && <MenuItem icon={isAdmin ? EyeOff : Settings} label={isAdmin ? 'Thoát Admin' : 'Chế độ Admin'} onClick={() => { setMenu(false); onToggleAdmin(); }} />}
                  <MenuItem icon={LogOut} label={exitLabel || "Đăng xuất"} danger onClick={() => { setMenu(false); onLogout(); }} />
                </div>
              </>
            )}
          </div>
          {onToggleAdmin && <button
            onClick={onToggleAdmin}
            className={`p-2 rounded-lg ${isAdmin ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
            title={isAdmin ? 'Ẩn cài đặt' : 'Hiển thị cài đặt'}
          >
            {isAdmin ? <EyeOff size={20} /> : <Settings size={20} />}
          </button>}
        </div>
      </header>
      {offline && (
        <div className="bg-amber-100 text-amber-800 text-sm text-center px-3 py-2">
          Không kết nối được máy chủ: đang dùng dữ liệu trên máy, hóa đơn sẽ tự gửi lên khi có mạng lại.
        </div>
      )}
      <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" style={{ display: 'none' }} onChange={(e) => { restore(e.target.files[0]); e.target.value = ''; }} />
      <main className="flex-1">{children}</main>
      {printerHelp && <PrinterHelp onClose={() => setPrinterHelp(false)} />}
    </div>
  );
};

const MenuItem = ({ icon: Icon, label, onClick, danger }) => (
  <button onClick={onClick} className={`w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50 ${danger ? 'text-red-600' : 'text-slate-700'}`}>
    <Icon size={18} /> {label}
  </button>
);
