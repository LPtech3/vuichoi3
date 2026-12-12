import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import CarApp from './serviceApps/CarApp';
import GameApp from './serviceApps/GameApp';
import { setActor, getActor } from './serviceApps/common';
import AdminServices from './serviceApps/AdminServices';
import {
  User, Lock, LogOut, RefreshCcw, Trash2,
  CheckCircle2, Clock, Send, Loader2,
  LayoutDashboard, Menu, X, ShieldCheck, Plus,
  Users, ListTodo, MapPin, Briefcase,
  CalendarClock, AlertTriangle, AlertCircle,
  Edit3, Key, Save, BarChart3, TrendingUp, DollarSign, Calendar, Filter, ChevronRight,
  Eye, EyeOff, UserCog, Layers, CarFront, Receipt, TrainFront // <--- Thêm vào đây
} from 'lucide-react';
import VNDateInput from './VNDateInput';

// --- STYLES ---
const CustomStyles = () => (
  <style>{`
    @keyframes blink-red {
      0%, 100% { background-color: #fff; border-color: #ef4444; box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.7); }
      50% { background-color: #fef2f2; border-color: #b91c1c; box-shadow: 0 0 10px 2px rgba(239, 68, 68, 0.3); }
    }
    .urgent-blink {
      animation: blink-red 1.5s infinite;
      border-width: 2px;
    }
    .animate-bounce-short {
      animation: bounce 0.5s 1;
    }
    /* Điện thoại / máy tính bảng: bảng cuộn ngang thay vì bị bóp méo, chữ gọn lại */
    @media (max-width: 767px) {
      main table { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
      main table th, main table td { padding: 0.5rem 0.6rem !important; white-space: nowrap; }
      main h2 { font-size: 1.25rem; }
    }
    /* Chừa chỗ cho thanh tab cố định ở cuối trang (điện thoại / máy tính bảng) */
    .admin-bottom-pad { padding-bottom: calc(5.5rem + env(safe-area-inset-bottom)); }
    @media (min-width: 1024px) { .admin-bottom-pad { padding-bottom: 0; } }
    /* App bán hàng nằm trong trang nhân viên: không có thanh tiêu đề riêng,
       các nút / thanh dính đáy phải nằm trên thanh tab cuối trang */
    .svc-embed .sticky.top-14 { top: 0; }
    @media (max-width: 1023px) {
      .svc-embed .fixed.bottom-0 { bottom: calc(58px + env(safe-area-inset-bottom)); }
      .svc-embed .sticky.bottom-0 { bottom: calc(58px + env(safe-area-inset-bottom)); }
      .svc-embed .fixed.bottom-6 { bottom: calc(58px + 1rem + env(safe-area-inset-bottom)); }
    }
    /* Hide file input default style */
    input[type="file"] {
        display: none;
    }
  `}</style>
);

// --- UTILS ---
const getTodayISO = () => {
  const tzOffset = (new Date()).getTimezoneOffset() * 60000;
  return (new Date(Date.now() - tzOffset)).toISOString().split('T')[0];
};

const showNotify = (setter, msg, type = 'success') => {
  setter({ msg, type });
  setTimeout(() => setter({ msg: '', type: '' }), 3000);
};

// --- Hàm lấy vị trí (ĐÃ SỬA LẠI: Thêm timeout và độ chính xác cao) ---
const getCurrentLocation = () => {
  return new Promise((resolve, reject) => {
    // 1. Kiểm tra trình duyệt có hỗ trợ không
    if (!navigator.geolocation) {
      reject(new Error("Trình duyệt không hỗ trợ GPS."));
      return;
    }

    // 2. Cấu hình quan trọng để không bị treo
    const options = {
      enableHighAccuracy: true, // Bắt buộc dùng chip GPS để chính xác nhất
      timeout: 15000,           // Chỉ chờ tối đa 15 giây (tránh treo app mãi mãi)
      maximumAge: 0             // Không lấy lại vị trí cũ lưu trong cache
    };

    // 3. Gọi hàm lấy vị trí
    navigator.geolocation.getCurrentPosition(
      (position) => {
        // Thành công
        resolve({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        });
      },
      (error) => {
        // Thất bại - Báo lỗi rõ ràng hơn để bạn biết nguyên nhân
        let msg = "Lỗi không xác định.";
        switch (error.code) {
          case 1: // PERMISSION_DENIED
            msg = "Bạn đã chặn quyền Vị trí. Hãy vào cài đặt trình duyệt để Bật lại.";
            break;
          case 2: // POSITION_UNAVAILABLE
            msg = "Thiết bị không bắt được sóng GPS. Hãy ra chỗ thoáng hơn.";
            break;
          case 3: // TIMEOUT
            msg = "Hết thời gian chờ (mạng hoặc GPS quá yếu). Hãy thử lại.";
            break;
          default:
            msg = error.message;
        }
        reject(new Error(msg));
      },
      options // <--- QUAN TRỌNG: Phải truyền tham số này vào
    );
  });
};

const checkIsDue = (timeLabel, isDone = false) => {
  if (isDone || !timeLabel || typeof timeLabel !== 'string' || !timeLabel.includes(':')) return false;
  try {
      const now = new Date();
      const [h, m] = timeLabel.split(':').map(Number);
      const taskTime = new Date();
      taskTime.setHours(h, m, 0, 0);
      return now >= taskTime;
  } catch (e) { return false; }
};
// --- UTILS BỔ SUNG ---
const checkTaskVisibleToday = (task) => {
    const today = new Date();
    const currentDay = today.getDay(); // 0 (CN) - 6 (T7)
    const currentDate = today.getDate(); // 1 - 31

    if (!task.repeat_type || task.repeat_type === 'daily') return true;
    if (task.repeat_type === 'weekly') return parseInt(task.repeat_on) === currentDay;
    if (task.repeat_type === 'monthly') return parseInt(task.repeat_on) === currentDate;
    return true;
};
const checkIsLateWithBuffer = (timeLabel, bufferMins = 0, isDone = false) => {
    if (isDone || !timeLabel || typeof timeLabel !== 'string' || !timeLabel.includes(':')) return false;
    try {
        const now = new Date();
        const [h, m] = timeLabel.split(':').map(Number);
        const taskTime = new Date();
        taskTime.setHours(h, m, 0, 0);
        const buffer = parseInt(bufferMins) || 0;
        const deadline = new Date(taskTime.getTime() + (buffer * 60000));
        return now > deadline;
    } catch (e) { return false; }
}

// eslint-disable-next-line no-unused-vars
const sortTasksByTime = (tasks) => {
    if(!tasks || !Array.isArray(tasks)) return [];
    return tasks.sort((a, b) => {
        const timeA = a.time_label || '23:59';
        const timeB = b.time_label || '23:59';
        return timeA.localeCompare(timeB);
    });
};


// --- MAIN APP COMPONENT ---
// ... (Giữ nguyên phần Imports và Utils ở trên)

// --- QUYỀN DÙNG APP BÁN HÀNG (Quản lý xe / Quản lý trò chơi) ---
// Admin > Nhân Sự: tick "Quản lý xe" / "Quản lý trò chơi" (lưu chung trong cột role).
// Có tick thì nhân viên thấy thêm tab app đó. Tài khoản chỉ có tick app thì vào thẳng app.
export const SERVICE_APP_ROLES = { app_qlxe: 'Quản lý xe', app_qltrochoi: 'Quản lý trò chơi' };
// Mã quyền cũ, đọc vào thì đổi sang mã mới
const OLD_ROLE_CODES = { app_qlvongtay: 'app_qltrochoi' };
const isAppCode = (r) => Object.prototype.hasOwnProperty.call(SERVICE_APP_ROLES, r);
const splitRoles = (role) => (role || '').split(',').map(r => r.trim()).filter(Boolean).map(r => OLD_ROLE_CODES[r] || r);
// Hiện role dạng chữ dễ đọc: "Xe Điện, Quản lý xe"
const roleText = (role, roles = []) => splitRoles(role).map(r => SERVICE_APP_ROLES[r] || (roles.find(x => x.code === r) || {}).name || r).join(', ');
const appRolesOf = (role) => splitRoles(role).filter(isAppCode);
const workRoleOf = (role) => splitRoles(role).filter(r => !isAppCode(r)).join(',');
// Tài khoản chỉ dùng app (không chấm công): ẩn khỏi các màn hình nhân viên
const isServiceAppRole = (role) => appRolesOf(role).length > 0 && !workRoleOf(role);
// Nhớ đăng nhập trên máy: chỉ lưu id tài khoản (không lưu mật khẩu), mở web lại sẽ hỏi máy chủ.
const SESSION_KEY = 'app_session';
const OLD_SERVICE_SESSION_KEY = 'service_app_session';
const loadSessionId = () => {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY) || localStorage.getItem(OLD_SERVICE_SESSION_KEY));
    return s && s.id ? s.id : null;
  } catch {
    return null;
  }
};
const saveSession = (id) => {
  localStorage.setItem(SESSION_KEY, JSON.stringify({ id }));
  localStorage.removeItem(OLD_SERVICE_SESSION_KEY);
  // Xin trình duyệt giữ dữ liệu lâu dài (không tự xóa khi máy thiếu bộ nhớ)
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* bỏ qua */ }
};
const clearSession = () => {
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(OLD_SERVICE_SESSION_KEY);
};

// --- MAIN APP COMPONENT ---
export default function App() {
  const [user, setUser] = useState(null);
  const [restoring, setRestoring] = useState(() => !!loadSessionId()); // đang mở lại phiên đăng nhập đã nhớ
  // App xe / nhà phao ghi lại tài khoản này ở mỗi hóa đơn và thao tác
  setActor(user);
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });

  // Data States
  const [tasksConfig, setTasksConfig] = useState([]);
  const [checklistData, setChecklistData] = useState({});
  const [usersList, setUsersList] = useState([]);
  const [rolesList, setRolesList] = useState([]);

  // UI States
  const [loading, setLoading] = useState(false);
  const [notification, setNotification] = useState({ msg: '', type: '' });
  const [isSidebarOpen, setSidebarOpen] = useState(false);
  const [showChangePass, setShowChangePass] = useState(false);

  // --- STATE MỚI: CHẾ ĐỘ QUẢN LÝ ---
  // false: Xem checklist chấm công (mặc định)
  // true: Xem dashboard quản lý
  const [openApp, setOpenApp] = useState(null); // app bán hàng đang mở (app_qlxe / app_qltrochoi)
  const [staffTab, setStaffTab] = useState(null); // tab đang chọn của tài khoản không phải admin

  // Áp dụng tài khoản sau khi đăng nhập / mở lại phiên đã nhớ
  const applyUser = (raw) => {
    // Tài khoản chỉ dùng app bán hàng: vào thẳng app
    if (isServiceAppRole(raw.role)) {
      setOpenApp(appRolesOf(raw.role)[0]);
      setUser({ ...raw, appRoles: appRolesOf(raw.role) });
      return;
    }
    // Tách quyền app ra khỏi role để các phần chấm công / quản lý chạy như cũ
    const data = { ...raw, rawRole: raw.role, role: workRoleOf(raw.role), appRoles: appRolesOf(raw.role) };
    setOpenApp(null);
    setStaffTab(null);
    setUser(data);
    if (data.role === 'admin') {
       fetchAllDataAdmin();
    } else if (data.role.includes('manager')) {
       fetchAllDataManager();
    } else {
       fetchTasksConfig(data.role);
       fetchTodayReport(data.role);
       supabase.from('job_roles').select('*').order('created_at').then(({ data: r }) => setRolesList(r || []));
    }
  };

  const logout = () => {
    clearSession();
    setUser(null);
    setOpenApp(null);
    setStaffTab(null);
    setChecklistData({});
  };

  // Mở web lại: tự đăng nhập bằng phiên đã nhớ trên máy này
  useEffect(() => {
    const id = loadSessionId();
    if (!id) return;
    supabase.from('app_users').select('*').eq('id', id).maybeSingle().then(({ data, error }) => {
      if (error) {
        showNotify(setNotification, 'Không kết nối được máy chủ, thử tải lại trang', 'error');
      } else if (!data) {
        clearSession();
        showNotify(setNotification, 'Tài khoản không còn tồn tại, vui lòng đăng nhập lại', 'error');
      } else {
        saveSession(data.id);
        applyUser(data);
      }
      setRestoring(false);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Kiểm tra lại tài khoản khi quay lại tab và mỗi 5 phút:
  // bị xóa -> tự đăng xuất; admin đổi quyền -> cập nhật lại các tab.
  const userId = user ? user.id : null;
  const userRawRole = user ? (user.rawRole || user.role) : null;
  useEffect(() => {
    if (!userId) return undefined;
    let alive = true;
    const verify = async () => {
      const { data, error } = await supabase.from('app_users').select('*').eq('id', userId).maybeSingle();
      if (!alive || error) return; // lỗi mạng: giữ nguyên, thử lại lần sau
      if (!data) {
        logout();
        showNotify(setNotification, 'Tài khoản không còn tồn tại, vui lòng đăng nhập lại', 'error');
        return;
      }
      if (data.role !== userRawRole) applyUser(data);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') verify(); };
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(verify, 5 * 60 * 1000);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, userRawRole]);

  const handleLogin = async () => {
    setLoading(true);
    try {
      let { data, error } = await supabase
        .from('app_users')
        .select('*')
        .eq('username', loginForm.username)
        .eq('password', loginForm.password)
        .single();

      if (error || !data) throw new Error("Sai thông tin đăng nhập");

      // Nhớ đăng nhập trên máy này
      saveSession(data.id);
      setLoginForm({ username: '', password: '' });
      applyUser(data);
    } catch (err) {
      showNotify(setNotification, err.message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (newPass) => {
    if(!newPass || newPass.length < 3) return showNotify(setNotification, "Mật khẩu quá ngắn", "error");
    setLoading(true);
    try {
      const { error } = await supabase.from('app_users').update({ password: newPass }).eq('id', user.id);
      if(error) throw error;
      showNotify(setNotification, "Đổi mật khẩu thành công!");
      setShowChangePass(false);
    } catch (err) {
      showNotify(setNotification, "Lỗi đổi mật khẩu", "error");
    } finally {
      setLoading(false);
    }
  }

  const fetchTasksConfig = async (roleString) => {
    const roles = roleString.split(',').map(r => r.trim());
    const { data } = await supabase.from('task_definitions').select('*').in('role', roles).order('time_label', { ascending: true });
    if(data) setTasksConfig(data);
  };

  const fetchTodayReport = async (roleString) => {
    const today = getTodayISO();
    const roles = roleString.split(',').map(r => r.trim());
    const { data } = await supabase.from('checklist_logs').select('role, data').eq('report_date', today).in('role', roles);

    const combinedData = {};
    if (data) {
        data.forEach(item => {
            combinedData[item.role] = item.data || {};
        });
    }
    setChecklistData(combinedData);
  };

  const fetchAllDataAdmin = async () => {
    try {
        const today = getTodayISO();
        const { data: uData } = await supabase.from('app_users').select('*').order('created_at');
        setUsersList(uData || []);
        const { data: rData } = await supabase.from('job_roles').select('*').order('created_at');
        setRolesList(rData || []);
        const { data: tData } = await supabase.from('task_definitions').select('*').order('time_label', { ascending: true });
        setTasksConfig(tData || []);
        const { data: repData } = await supabase.from('checklist_logs').select('role, data').eq('report_date', today);
        const reportMap = {};
        if(repData) repData.forEach(r => reportMap[r.role] = r.data);
        setChecklistData(reportMap);
    } catch (error) {
        showNotify(setNotification, "Lỗi tải dữ liệu admin", "error");
    }
  };

  const fetchAllDataManager = async () => {
     try {
        const today = getTodayISO();
        const { data: uData } = await supabase.from('app_users').select('*').neq('role', 'admin').order('name');
        setUsersList((uData || []).filter(u => !isServiceAppRole(u.role)));
        const { data: rData } = await supabase.from('job_roles').select('*').order('created_at');
        setRolesList(rData || []);
        const { data: tData } = await supabase.from('task_definitions').select('*').order('time_label', { ascending: true });
        setTasksConfig(tData || []);
        const { data: repData } = await supabase.from('checklist_logs').select('role, data').eq('report_date', today);
        const reportMap = {};
        if(repData) repData.forEach(r => reportMap[r.role] = r.data);
        setChecklistData(reportMap);
     } catch (error) {
        showNotify(setNotification, "Lỗi tải dữ liệu quản lý", "error");
     }
  };

  if (!user && restoring) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-500 gap-3">
      <Loader2 className="animate-spin text-blue-600" /> Đang đăng nhập...
    </div>
  );

  if (!user) return <ModernLogin loginForm={loginForm} setLoginForm={setLoginForm} handleLogin={handleLogin} notification={notification} loading={loading} />;

  if (isServiceAppRole(user.role)) {
    const logoutService = logout;
    const apps = user.appRoles || appRolesOf(user.role);
    const current = apps.includes(openApp) ? openApp : apps[0];
    return (
      <div>
        {apps.length > 1 && (
          <div className="flex bg-slate-800 text-white text-sm">
            {apps.map(a => (
              <button key={a} onClick={() => setOpenApp(a)} className={`flex-1 py-2 font-bold ${a === current ? 'bg-blue-600' : 'hover:bg-slate-700'}`}>
                {SERVICE_APP_ROLES[a]}
              </button>
            ))}
          </div>
        )}
        {current === 'app_qlxe' ? <CarApp key={current} onLogout={logoutService} /> : <GameApp key={current} onLogout={logoutService} />}
      </div>
    );
  }

  const displayRole = user.role === 'admin' ? 'Quản Trị Viên' : (user.role.includes('manager') ? 'Quản Lý' : 'Nhân Viên');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans">
      <CustomStyles />
      {showChangePass && (
        <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4">
           <div className="bg-white rounded-xl p-6 w-full max-w-sm shadow-2xl">
              <h3 className="font-bold text-lg mb-4">Đổi mật khẩu mới</h3>
              <input type="password" id="newPassInput" className="w-full border p-3 rounded-lg mb-4" placeholder="Nhập mật khẩu mới..." />
              <div className="flex justify-end gap-3">
                 <button onClick={() => setShowChangePass(false)} className="px-4 py-2 text-slate-500 font-medium">Hủy</button>
                 <button onClick={() => handleChangePassword(document.getElementById('newPassInput').value)} className="px-4 py-2 bg-blue-600 text-white rounded-lg font-bold">Lưu</button>
              </div>
           </div>
        </div>
      )}


      {notification.msg && (
        <div className={`fixed top-4 right-4 z-[100] px-5 py-3 rounded-lg shadow-xl border flex items-center gap-3 animate-bounce-short ${notification.type === 'error' ? 'bg-white border-red-100 text-red-600' : 'bg-white border-emerald-100 text-emerald-600'}`}>
          {notification.type === 'error' ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
          <span className="font-medium">{notification.msg}</span>
        </div>
      )}

      <div className="flex flex-col lg:flex-row min-h-screen">
        <aside className="lg:w-72 bg-white border-r border-slate-200 lg:h-screen lg:sticky lg:top-0 z-40 flex flex-col">
          {/* --- SIDEBAR HEADER --- */}
          <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-white">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center font-bold text-lg shadow-lg">
                {user.name ? user.name.charAt(0) : 'U'}
              </div>
              <div>
                <h1 className="font-bold text-slate-800 text-sm lg:text-base">{user.name}</h1>
                <span className="text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full uppercase">
                   {displayRole}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
                <button className="lg:hidden p-2 text-slate-500" onClick={() => setSidebarOpen(!isSidebarOpen)}>
                  {isSidebarOpen ? <X /> : <Menu />}
                </button>
            </div>
          </div>

          <div className={`absolute lg:static w-full bg-white border-b lg:border-none border-slate-200 p-4 transition-all duration-300 z-30 ${isSidebarOpen ? 'top-20 opacity-100 visible shadow-xl' : 'top-[-400px] opacity-0 invisible lg:opacity-100 lg:visible'}`}>
             <div className="mt-4 space-y-2">
                <button onClick={() => setShowChangePass(true)} className="w-full flex items-center gap-3 p-3 rounded-xl text-slate-600 hover:bg-slate-50 transition-all font-medium">
                   <Key size={18} /> Đổi mật khẩu
                </button>
             </div>
             <div className="mt-auto pt-4 lg:absolute lg:bottom-0 lg:w-full lg:left-0 lg:p-4 border-t border-slate-100">
                <button onClick={logout} className="w-full flex items-center justify-center gap-2 p-3 rounded-xl text-rose-600 bg-rose-50 hover:bg-rose-100 transition-all font-medium">
                  <LogOut size={18} /> Đăng xuất
                </button>
             </div>
          </div>
        </aside>

        <main className="flex-1 bg-slate-50/50 p-4 lg:p-8 overflow-y-auto">
          <div className="max-w-6xl mx-auto">
            {user.role === 'admin' ? (
              // Admin: Luôn hiện AdminDashboard
              <AdminDashboard
                users={usersList}
                roles={rolesList}
                allTasks={tasksConfig}
                initialReports={checklistData}
                onRefresh={fetchAllDataAdmin}
                setNotify={(m, t) => showNotify(setNotification, m, t)}
              />
            ) : (() => {
              // Tài khoản không phải admin: thanh tab chung gồm khu vực làm việc, quản lý (nếu là manager), app bán hàng
              const notify = (m, t) => showNotify(setNotification, m, t);
              const isManager = splitRoles(user.role).some(r => r.toLowerCase().includes('manager'));
              const areas = splitRoles(user.role).filter(r => !r.toLowerCase().includes('manager'));
              const areaName = (code) => rolesList.find(r => r.code === code)?.name || code.toUpperCase();
              const hasCar = (user.appRoles || []).includes('app_qlxe');
              const hasGame = (user.appRoles || []).includes('app_qltrochoi');
              // Chỉ 1 khu vực và không phải manager: tab checklist tên là "Tiến Độ"
              const areaLabel = (code) => (areas.length === 1 && !isManager ? 'Tiến Độ' : areaName(code));
              const tabs = [
                ...areas.map(code => ({ id: `role:${code}`, icon: Layers, label: areaLabel(code) })),
                ...(isManager ? [
                  { id: 'mgr:shift', icon: Calendar, label: 'Sắp Lịch' },
                  { id: 'mgr:assignment', icon: Briefcase, label: 'Phân Công' },
                  { id: 'mgr:reports', icon: LayoutDashboard, label: 'Tiến Độ' },
                  { id: 'mgr:timesheet', icon: CalendarClock, label: 'Giám Sát' },
                ] : []),
                // Tab của app bán hàng nằm thẳng trong thanh tab (không phải bấm mở app)
                ...(hasCar ? [
                  { id: 'car:0', icon: CarFront, label: 'Danh Sách Xe' },
                ] : []),
                ...(hasGame ? [
                  { id: 'game:0', icon: Receipt, label: hasCar ? 'Tạo HĐ Trò Chơi' : 'Tạo Hóa Đơn' },
                  { id: 'game:1', icon: TrainFront, label: 'Tàu Lửa' },
                ] : []),
              ];
              const current = tabs.find(t => t.id === staffTab) || tabs[0];
              const pick = (t) => {
                setStaffTab(t.id);
                window.scrollTo(0, 0);
              };
              const onCar = current && current.id.startsWith('car:');
              const onGame = current && current.id.startsWith('game:');
              const showBar = tabs.length > 1;
              return (
                <div className={showBar ? 'admin-bottom-pad' : ''}>
                  {showBar && (
                    <>
                      {/* Máy tính: tab ở trên */}
                      <div className="hidden lg:flex flex-wrap gap-x-1 mb-6 border-b border-slate-200">
                        {tabs.map(t => (
                          <button key={t.id} onClick={() => pick(t)} className={`flex items-center gap-2 px-3 py-3 font-bold text-sm whitespace-nowrap transition-all border-b-2 ${current && current.id === t.id ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}><t.icon size={18}/> {t.label}</button>
                        ))}
                      </div>
                      {/* Điện thoại: tên tab ở trên, thanh tab cố định cuối trang, trượt ngang */}
                      <h2 className="lg:hidden font-bold text-lg text-slate-800 mb-4">{current?.label}</h2>
                      <nav className="lg:hidden fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-t border-slate-200 bg-white shadow-[0_-2px_8px_rgba(0,0,0,0.05)]" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
                        {tabs.map(t => (
                          <button key={t.id} onClick={() => pick(t)} className={`flex min-w-[76px] flex-auto shrink-0 flex-col items-center gap-0.5 px-2 py-2 text-[11px] font-semibold whitespace-nowrap ${current && current.id === t.id ? 'text-blue-600' : 'text-slate-500'}`}>
                            <t.icon size={20}/> {t.label}
                          </button>
                        ))}
                      </nav>
                    </>
                  )}
                  {current && current.id.startsWith('mgr:') ? (
                    <ManagerDashboard
                      users={usersList}
                      roles={rolesList}
                      allTasks={tasksConfig}
                      initialReports={checklistData}
                      onRefresh={fetchAllDataManager}
                      setNotify={notify}
                      currentUser={user}
                      tab={current.id.slice(4)}
                    />
                  ) : current && current.id.startsWith('role:') ? (
                    <StaffDashboard
                      key={current.id}
                      user={user}
                      tasks={tasksConfig}
                      checklistData={checklistData}
                      onUpdateLocal={setChecklistData}
                      setNotify={notify}
                      role={current.id.slice(5)}
                      roleName={areaName(current.id.slice(5))}
                    />
                  ) : (onCar || onGame) ? null : (
                    <StaffDashboard user={user} tasks={tasksConfig} checklistData={checklistData} onUpdateLocal={setChecklistData} setNotify={notify} />
                  )}
                  {/* App bán hàng: giữ chạy nền khi chuyển tab để không phải tải lại */}
                  {hasCar && (
                    <div className={onCar ? '' : 'hidden'}>
                      <CarApp embedded tab={onCar ? Number(current.id.slice(4)) : 0} onLogout={logout} />
                    </div>
                  )}
                  {hasGame && (
                    <div className={onGame ? '' : 'hidden'}>
                      <GameApp embedded tab={onGame ? Number(current.id.slice(5)) : 0} onLogout={logout} />
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </main>
      </div>
    </div>
  );
}
// ... (Các component con bên dưới giữ nguyên)

// ==========================================
// LOGIN COMPONENT
// ==========================================
const ModernLogin = ({ loginForm, setLoginForm, handleLogin, notification, loading }) => (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
      <div className="bg-white p-8 rounded-3xl shadow-xl w-full max-w-md border border-slate-200">
        <div className="text-center mb-8">
           <div className="w-16 h-16 bg-blue-600 rounded-2xl mx-auto flex items-center justify-center text-white mb-4 shadow-lg shadow-blue-500/30">
              <ShieldCheck size={32}/>
           </div>
           <h1 className="text-2xl font-bold text-slate-800">Đăng Nhập Hệ Thống</h1>
        </div>
        <div className="space-y-4">
           <div className="relative">
              <User className="absolute left-4 top-3.5 text-slate-400" size={20}/>
              <input type="text" placeholder="Tên đăng nhập" className="w-full pl-12 pr-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none" value={loginForm.username} onChange={e => setLoginForm({...loginForm, username: e.target.value})}/>
           </div>
           <div className="relative">
              <Lock className="absolute left-4 top-3.5 text-slate-400" size={20}/>
              <input type="password" placeholder="Mật khẩu" className="w-full pl-12 pr-4 py-3 bg-slate-50 rounded-xl border border-slate-200 focus:ring-2 focus:ring-blue-500 outline-none" value={loginForm.password} onChange={e => setLoginForm({...loginForm, password: e.target.value})} onKeyDown={e => e.key === 'Enter' && handleLogin()}/>
           </div>
           {notification.msg && <div className={`text-sm text-center font-medium ${notification.type==='error'?'text-red-500':'text-emerald-500'}`}>{notification.msg}</div>}
           <button onClick={handleLogin} disabled={loading} className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2">
             {loading ? <Loader2 className="animate-spin" /> : "Đăng Nhập"}
           </button>
        </div>
      </div>
    </div>
);

// ==========================================
// STAFF COMPONENTS (MULTI-ROLE & IMAGE COMPRESSION)
// ==========================================
const StaffDashboard = ({ user, tasks, checklistData, onUpdateLocal, setNotify, role, roleName }) => {
    // --- SỬA: Lọc bỏ 'manager' khỏi danh sách hiển thị Tabs ---
    const allRoles = user.role.split(',').map(r => r.trim());

    // Chỉ lấy các role không chứa chữ 'manager' để hiện tab công việc
    const workRoles = allRoles.filter(r => !r.toLowerCase().includes('manager'));

    // (Phòng hờ trường hợp user chỉ có đúng 1 quyền manager thì vẫn hiện để không lỗi,
    // còn bình thường sẽ ưu tiên workRoles)
    const displayRoles = workRoles.length > 0 ? workRoles : allRoles;

    const [activeRoleState, setActiveRole] = useState(displayRoles[0]);
    const activeRole = role || activeRoleState; // khu vực do thanh tab chung chọn

    // Switch role logic
    // TRONG StaffDashboard
    // Tìm dòng: const displayedTasks = tasks.filter(t => t.role === activeRole);
    // Sửa thành:n
    const displayedTasks = tasks.filter(t => t.role === activeRole && checkTaskVisibleToday(t));
    const reportData = checklistData[activeRole] || {};

    const [attendance, setAttendance] = useState({ open: null, shifts: [] }); // open: ca đang làm (chưa ra)
    const [loadingSend, setLoadingSend] = useState(null);
    const [attLoading, setAttLoading] = useState(false);
    const [, setTick] = useState(0);

    useEffect(() => {
        checkAttendanceStatus();
        const timer = setInterval(() => setTick(t => t + 1), 30000);
        return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const checkAttendanceStatus = async () => {
      try {
          const today = getTodayISO();
          const { data } = await supabase.from('time_logs').select('*').eq('user_id', user.id).eq('report_date', today);
          if (data) {
            // Một ngày có thể làm nhiều ca: ca cuối chưa có giờ ra là ca đang làm
            const shifts = pairShifts(data);
            const last = shifts[shifts.length - 1];
            setAttendance({ open: last && last.in && !last.out ? last : null, shifts });
          }
      } catch (e) { console.error(e); }
    };

    // Chấm công chỉ lấy vị trí GPS (không chụp ảnh cho nhẹ)
    const handleAttendance = async (type) => {
      setAttLoading(true);
      setNotify("Đang lấy vị trí GPS...", "info");

      try {
         const location = await getCurrentLocation();

         const { error } = await supabase.from('time_logs').insert({
             user_id: user.id,
             action_type: type,
             report_date: getTodayISO(),
             lat: location.lat,
             lng: location.lng
         });

         if (error) throw error;
         setNotify(`Đã ${type === 'check_in' ? 'Check-in' : 'Check-out'} thành công!`);
         checkAttendanceStatus();

      } catch (err) {
         setNotify(err.message || "Lỗi. Hãy kiểm tra GPS và mạng.", "error");
      } finally {
         setAttLoading(false);
      }
    };

    const handleTaskAction = async (taskDefId, actionType, value) => {
       const currentTaskData = reportData[taskDefId] || {};
       if (currentTaskData.sent) return;
       let updatedItem = { ...currentTaskData };
       if (actionType === 'toggle') {
          const isDone = !updatedItem.done;
          updatedItem = { ...updatedItem, done: isDone, time: isDone ? new Date().toLocaleTimeString('vi-VN', {hour:'2-digit', minute:'2-digit'}) : '' };
       } else if (actionType === 'input') updatedItem.val = value;

       // Update nested state
       const newRoleData = { ...reportData, [taskDefId]: updatedItem };
       onUpdateLocal(prev => ({ ...prev, [activeRole]: newRoleData }));
    };

    const sendSingleTask = async (taskDefId) => {

       const item = reportData[taskDefId];
       if(!item || !item.done) return setNotify("Chưa hoàn thành!", "error");
       const taskDef = tasks.find(t => t.id === taskDefId);
       if(taskDef?.require_input && !item.val) return setNotify("Thiếu thông tin!", "error");

       setLoadingSend(taskDefId);
       try {
         const newItem = { ...item, sent: true };
         const newReportData = { ...reportData, [taskDefId]: newItem };

         // Optimistic Update
         onUpdateLocal(prev => ({ ...prev, [activeRole]: newReportData }));

         const { error } = await supabase.from('checklist_logs').upsert({ report_date: getTodayISO(), role: activeRole, data: newReportData }, { onConflict: 'report_date, role' });
         if(error) throw error;

         setNotify("Đã gửi báo cáo!");
       } catch (err) {
         setNotify("Gửi lỗi, vui lòng thử lại", "error");
       } finally { setLoadingSend(null); }
    };

    const totalTasks = displayedTasks.length;
    const completedTasks = displayedTasks.filter(t => reportData[t.id]?.sent).length;
    const progressPercent = totalTasks === 0 ? 0 : Math.round((completedTasks / totalTasks) * 100);

    return (
      <div className="space-y-6">
        {/* Chỉ hiện Tabs nếu có nhiều hơn 1 công việc thực tế */}
        {!role && displayRoles.length > 1 && (
            <div className="flex bg-white rounded-xl shadow-sm border border-slate-200 p-1">
                {displayRoles.map(r => (
                    <button
                        key={r}
                        onClick={() => setActiveRole(r)}
                        className={`flex-1 py-3 px-4 rounded-lg font-bold text-sm transition-all flex items-center justify-center gap-2 ${activeRole === r ? 'bg-blue-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
                    >
                       <Layers size={16}/> {r.toUpperCase()}
                    </button>
                ))}
            </div>
        )}

        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
           <div className="flex justify-between items-end mb-2">
              <span className="font-bold text-slate-700">Tiến độ ({roleName || activeRole})</span>
              <span className="text-blue-600 font-bold text-lg">{progressPercent}%</span>
           </div>
           <div className="w-full bg-slate-100 rounded-full h-2.5">
              <div className="bg-blue-600 h-2.5 rounded-full transition-all duration-500" style={{ width: `${progressPercent}%` }}></div>
           </div>
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col md:flex-row items-center justify-between gap-4">
           <div><h2 className="text-xl font-bold text-slate-800">Chấm công</h2><p className="text-slate-500 text-sm">Bấm để vào/ra ca (cần bật định vị GPS)</p></div>

           {attLoading ? (
             <div className="flex items-center gap-2 text-blue-600 font-bold bg-blue-50 px-6 py-3 rounded-xl animate-pulse">
               <Loader2 className="animate-spin"/> Đang xử lý...
             </div>
           ) : (
             <div className="flex gap-3">
                <div className="relative">
                   <button type="button" disabled={!!attendance.open} onClick={() => handleAttendance('check_in')} className={`px-6 py-2.5 rounded-xl font-bold flex items-center gap-2 cursor-pointer transition-all ${attendance.open ? 'bg-slate-100 text-slate-400 cursor-not-allowed pointer-events-none' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-lg shadow-blue-500/30'}`}>
                     <MapPin size={18} /> {attendance.open ? `Vào: ${fmtHHMM(attendance.open.in.log_time)}` : (attendance.shifts.length ? 'Vào ca mới' : 'Check In')}
                   </button>
                </div>
                <div className="relative">
                   <button type="button" disabled={!attendance.open} onClick={() => handleAttendance('check_out')} className={`px-6 py-2.5 rounded-xl font-bold flex items-center gap-2 cursor-pointer transition-all ${!attendance.open ? 'opacity-50 cursor-not-allowed pointer-events-none text-slate-400' : 'bg-rose-50 text-rose-600 border border-rose-200 hover:bg-rose-100'}`}>
                     <LogOut size={18} /> Check Out
                   </button>
                </div>
             </div>
           )}
           {attendance.shifts.length > 0 && (
             <div className="w-full md:w-auto text-sm text-slate-600 space-y-0.5">
               {attendance.shifts.map((sh, i) => (
                 <div key={i}>Ca {i + 1}: <b className="font-mono">{sh.in ? fmtHHMM(sh.in.log_time) : '--:--'}</b> → <b className="font-mono">{sh.out ? fmtHHMM(sh.out.log_time) : (sh === attendance.open ? 'đang làm' : '--:--')}</b></div>
               ))}
             </div>
           )}
        </div>

        <div className="grid gap-4">
          {displayedTasks.map((task) => {
            const item = reportData[task.id] || {};
            const isDone = item.done;
            const isSent = item.sent;
            const isDue = checkIsDue(task.time_label, isDone);
            const isLate = checkIsLateWithBuffer(task.time_label, task.late_buffer, isDone);
            const cardClass = isSent
                ? 'border-emerald-100 bg-emerald-50/20'
                : (isDue && !isDone)
                    ? 'urgent-blink text-red-800'
                    : isDone
                        ? 'border-blue-100 bg-white'
                        : 'border-transparent shadow-sm bg-white';

            return (
               <div key={task.id} className={`p-4 rounded-xl border-2 transition-all ${cardClass}`}>
                  <div className="flex flex-col md:flex-row md:items-center gap-4">
                     <div className="flex items-center gap-4 flex-1 cursor-pointer" onClick={() => !isSent && handleTaskAction(task.id, 'toggle')}>
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center ${isDone ? (isSent ? 'bg-emerald-100 text-emerald-600' : 'bg-blue-100 text-blue-600') : (isDue ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-300')}`}>{isDue && !isDone ? <AlertTriangle size={20}/> : <CheckCircle2 size={20}/>}</div>
                        <div>
                           <div className="flex items-center gap-2 text-xs mb-1">
                               <span className={`font-bold px-2 py-0.5 rounded ${isLate && !isDone ? 'bg-red-600 text-white' : (isDue && !isDone ? 'bg-orange-500 text-white' : 'bg-slate-100 text-slate-500')}`}>
                                   {task.time_label} {isLate && !isDone ? '(TRỄ)' : (isDue && !isDone ? '(ĐẾN GIỜ)' : '')}
                               </span>
                               {item.time && <span className="text-blue-600 font-medium"><Clock size={10} className="inline mr-1"/>{item.time}</span>}
                           </div>
                           <h3 className={`font-semibold ${isDue && !isDone ? 'text-red-700' : 'text-slate-800'}`}>{task.title}</h3>
                        </div>
                     </div>
                     <div className="flex flex-col sm:flex-row gap-3 items-end sm:items-center mt-2 md:mt-0 pl-12 md:pl-0">
                        {task.require_input && <input disabled={!isDone || isSent} value={item.val || ''} onChange={(e) => handleTaskAction(task.id, 'input', e.target.value)} placeholder="Nhập số..." className="w-full sm:w-24 px-3 py-2 text-sm border rounded-lg text-center bg-slate-50"/>}
                        {isDone && !isSent && <button onClick={() => sendSingleTask(task.id)} disabled={loadingSend === task.id} className="w-10 h-10 bg-blue-600 text-white rounded-lg flex items-center justify-center shadow-lg">{loadingSend === task.id ? <Loader2 className="animate-spin" size={18}/> : <Send size={18}/>}</button>}
                        {isSent && <span className="text-emerald-600 font-bold text-xs bg-emerald-100 px-3 py-2 rounded-lg"><CheckCircle2 size={14} className="inline"/> Đã gửi</span>}
                     </div>
                  </div>
               </div>
            );
          })}
        </div>
      </div>
    );
  };

// ==========================================
// --- COMPONENT MỚI: LỊCH SỬ HOẠT ĐỘNG (BỘ LỌC NÂNG CAO) ---
// eslint-disable-next-line no-unused-vars
const AdminHistoryLog = ({ users, roles }) => {
  // State quản lý bộ lọc
  const [filterType, setFilterType] = useState('date'); // 'date' | 'month' | 'range'
  const [dateRange, setDateRange] = useState({
    start: new Date().toISOString().split('T')[0],
    end: new Date().toISOString().split('T')[0]
  });
  const [filterRole, setFilterRole] = useState('');
  const [filterUserId, setFilterUserId] = useState('');

  // State dữ liệu
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  // Xử lý thay đổi loại lọc thời gian
  const handleFilterTypeChange = (type) => {
    setFilterType(type);
    const today = new Date().toISOString().split('T')[0];
    if (type === 'date') {
      setDateRange({ start: today, end: today });
    } else if (type === 'month') {
      const d = new Date();
      handleMonthChange(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    } else {
      setDateRange({ start: today, end: today });
    }
  };

  // Xử lý khi chọn tháng
  const handleMonthChange = (monthStr) => {
    if (!monthStr) return;
    const [y, m] = monthStr.split('-');
    const start = `${monthStr}-01`;
    // Lấy ngày cuối tháng
    const end = new Date(y, m, 0).toISOString().split('T')[0];
    setDateRange({ start, end });
  };

  // Hàm tải dữ liệu
  const fetchLogs = async () => {
    setLoading(true);
    try {
      // 1. Query cơ bản vào bảng time_logs
      // Lưu ý: Dùng !inner để lọc được theo bảng app_users nếu cần
      let query = supabase
        .from('time_logs')
        .select('*, app_users!inner(name, role, username)')
        .order('log_time', { ascending: false });

      // 2. Áp dụng lọc thời gian
      if (dateRange.start) query = query.gte('report_date', dateRange.start);
      if (dateRange.end) query = query.lte('report_date', dateRange.end);

      // 3. Áp dụng lọc nhân viên (nếu có chọn)
      if (filterUserId) {
        query = query.eq('user_id', filterUserId);
      }

      const { data, error } = await query;
      if (error) throw error;

      // 4. Áp dụng lọc Khu vực (Role) ở phía Client (vì quan hệ N-N string khó lọc query chuẩn)
      let result = data || [];
      if (filterRole && !filterUserId) {
        // Nếu chọn Role mà chưa chọn User -> lọc những log của user có role đó
        result = result.filter(log => log.app_users?.role?.includes(filterRole));
      }

      setLogs(result);
    } catch (err) {
      console.error("Lỗi tải lịch sử:", err);
    } finally {
      setLoading(false);
    }
  };

  // Tự động tải khi thay đổi filter (có thể bỏ nếu muốn bấm nút mới tải)
  useEffect(() => {
    fetchLogs();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateRange, filterUserId, filterRole]); // Dependency: Chạy lại khi bộ lọc đổi

  // Lọc danh sách user theo Role đã chọn (để hiển thị trong dropdown)
  const filteredUsers = filterRole
    ? users.filter(u => u.role.includes(filterRole))
    : users;

  return (
    <div className="space-y-4">
      {/* --- THANH BỘ LỌC --- */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-4">

        {/* Dòng 1: Chọn kiểu thời gian */}
        <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 pb-4">
          <div className="flex gap-2 bg-slate-100 p-1 rounded-lg">
            <button onClick={() => handleFilterTypeChange('date')} className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${filterType === 'date' ? 'bg-white shadow text-blue-600' : 'text-slate-500'}`}>Ngày</button>
            <button onClick={() => handleFilterTypeChange('range')} className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${filterType === 'range' ? 'bg-white shadow text-blue-600' : 'text-slate-500'}`}>Khoảng</button>
            <button onClick={() => handleFilterTypeChange('month')} className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${filterType === 'month' ? 'bg-white shadow text-blue-600' : 'text-slate-500'}`}>Tháng</button>
          </div>

          {/* Input Thời gian linh hoạt */}
          <div className="flex items-center gap-2">
             {filterType === 'date' && (
               <VNDateInput type="date" value={dateRange.start} onChange={e => setDateRange({start: e.target.value, end: e.target.value})} className="border rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700"/>
             )}
             {filterType === 'month' && (
               <VNDateInput type="month" onChange={e => handleMonthChange(e.target.value)} defaultValue={dateRange.start.slice(0,7)} className="border rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700"/>
             )}
             {filterType === 'range' && (
               <div className="flex items-center gap-2">
                 <VNDateInput type="date" value={dateRange.start} onChange={e => setDateRange({...dateRange, start: e.target.value})} className="border rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700"/>
                 <span className="text-slate-400">-</span>
                 <VNDateInput type="date" value={dateRange.end} onChange={e => setDateRange({...dateRange, end: e.target.value})} className="border rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700"/>
               </div>
             )}
          </div>
        </div>

        {/* Dòng 2: Chọn Khu vực & Nhân viên */}
        <div className="flex flex-wrap items-center gap-4">
          {/* Lọc Role */}
          <div className="flex items-center gap-2">
            <Filter size={16} className="text-slate-400"/>
            <select value={filterRole} onChange={e => { setFilterRole(e.target.value); setFilterUserId(''); }} className="border rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700 min-w-[150px]">
              <option value="">-- Tất cả Khu vực --</option>
              {roles.map(r => <option key={r.code} value={r.code}>{r.name}</option>)}
            </select>
          </div>

          {/* Lọc User */}
          <div className="flex items-center gap-2">
            <Users size={16} className="text-slate-400"/>
            <select value={filterUserId} onChange={e => setFilterUserId(e.target.value)} className="border rounded-lg px-3 py-1.5 text-sm font-bold text-slate-700 min-w-[150px]">
              <option value="">-- Tất cả Nhân viên --</option>
              {filteredUsers.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>

          <button onClick={fetchLogs} className="ml-auto bg-blue-600 hover:bg-blue-700 text-white px-4 py-1.5 rounded-lg text-sm font-bold flex items-center gap-2 shadow-lg shadow-blue-500/30">
            {loading ? <Loader2 className="animate-spin" size={16}/> : <RefreshCcw size={16}/>} Tải dữ liệu
          </button>
        </div>
      </div>

      {/* --- BẢNG KẾT QUẢ --- */}
      <div className="bg-white rounded-xl shadow border border-slate-200 overflow-hidden">
         <div className="bg-slate-50 px-4 py-2 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase flex justify-between">
            <span>Tìm thấy {logs.length} lượt hoạt động</span>
            <span>{dateRange.start} <span className="mx-1">→</span> {dateRange.end}</span>
         </div>
         <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 text-slate-500 uppercase font-bold text-xs border-b">
                <tr>
                  <th className="p-4">Thời gian</th>
                  <th className="p-4">Nhân viên</th>
                  <th className="p-4">Khu vực</th>
                  <th className="p-4">Hành động</th>
                  <th className="p-4">Vị trí</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {logs.length === 0 ? (
                   <tr><td colSpan="5" className="p-8 text-center text-slate-400 italic">Không có dữ liệu nào trong khoảng thời gian này.</td></tr>
                ) : logs.map(log => (
                  <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                    <td className="p-4">
                       <div className="font-mono font-bold text-slate-700">{new Date(log.log_time).toLocaleTimeString('vi-VN')}</div>
                       <div className="text-xs text-slate-400">{log.report_date}</div>
                    </td>
                    <td className="p-4 font-bold text-slate-700">{log.app_users?.name}</td>
                    <td className="p-4">
                       {/* Hiển thị các role của user này */}
                       <div className="flex gap-1">
                          {log.app_users?.role.split(',').map(r => (
                             <span key={r} className="text-[10px] uppercase bg-slate-100 px-1.5 py-0.5 rounded text-slate-500 border border-slate-200">{r}</span>
                          ))}
                       </div>
                    </td>
                    <td className="p-4">
                      {log.action_type === 'check_in' ? (
                        <span className="bg-emerald-100 text-emerald-700 px-2 py-1 rounded text-xs font-bold flex w-fit items-center gap-1 border border-emerald-200"><MapPin size={12}/> VÀO CA</span>
                      ) : (
                        <span className="bg-rose-100 text-rose-700 px-2 py-1 rounded text-xs font-bold flex w-fit items-center gap-1 border border-rose-200"><LogOut size={12}/> TAN CA</span>
                      )}
                    </td>
                    <td className="p-4">
                       {log.lat ? (
                         <a href={`https://maps.google.com/?q=${log.lat},${log.lng}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-blue-600 font-bold hover:underline">
                            <MapPin size={14}/> Xem Map
                         </a>
                       ) : <span className="text-slate-300 text-xs">Không có GPS</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
         </div>
      </div>
    </div>
  );
};
// --- MANAGER DASHBOARD (ĐÃ CẬP NHẬT) ---
// ==========================================
// MANAGER DASHBOARD (Cập nhật thêm tab Tiến độ)
// ==========================================
// --- MANAGER DASHBOARD (ĐÃ Cập nhật thêm tab Tiến độ)
// ==========================================
const ManagerDashboard = ({ users, roles, allTasks, initialReports, onRefresh, setNotify, currentUser, tab }) => {
  const [activeTabState, setActiveTab] = useState('shift');
  const activeTab = tab || activeTabState; // tab do thanh tab chung điều khiển

  // ===== FILTER LOGIC DÙNG CHUNG CHO TẤT CẢ TAB =====
  const managedUserIds = currentUser?.managed_users
    ? currentUser.managed_users.split(',').map(id => id.trim()).filter(id => id)
    : [];
  const managedRoleCodes = currentUser?.managed_roles
    ? currentUser.managed_roles.split(',').map(r => r.trim()).filter(r => r)
    : [];

  // Lọc users: chỉ hiện user thuộc managed_users HOẶC có role thuộc managed_roles
  const filteredUsers = users.filter(u => {
  // Ưu tiên: Nếu có chọn nhân viên cụ thể
  if (managedUserIds.length > 0) {
    return managedUserIds.includes(u.id);
  }

  // Nếu không chọn nhân viên cụ thể → Lọc theo khu vực
  const userRoles = u.role.split(',').map(r => r.trim());
  return userRoles.some(r => managedRoleCodes.includes(r));
});

  // Lọc roles: chỉ hiện roles trong managed_roles
  const filteredRoles = roles.filter(r => managedRoleCodes.includes(r.code));

  // Lọc tasks: chỉ hiện task thuộc managed_roles
  const filteredTasks = allTasks.filter(t => managedRoleCodes.includes(t.role));

  return (
    <div className="space-y-6">
      {/* --- BANNER THÔNG TIN QUYỀN (CHỈ HIỆN CHO MANAGER) --- */}
      {filteredRoles.length > 0 && (
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200 rounded-xl p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-blue-100 rounded-lg text-blue-600">
              <ShieldCheck size={24} />
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-blue-900 mb-1">Quyền Quản Lý Của Bạn</h3>
              <div className="flex flex-wrap gap-3 text-sm text-blue-700">
                <div className="flex items-center gap-1">
                  <Briefcase size={14}/>
                  <span><strong>{filteredRoles.length}</strong> Khu vực: {filteredRoles.map(r => r.name).join(', ')}</span>
                </div>
                <div className="h-4 w-px bg-blue-300"></div>
                <div className="flex items-center gap-1">
                  <Users size={14}/>
                  <span><strong>{filteredUsers.length}</strong> Nhân viên</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- THANH ĐIỀU HƯỚNG TABS (ẩn khi dùng thanh tab chung) --- */}
      {!tab && (
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-wrap gap-2">
        <button
          onClick={() => setActiveTab('shift')}
          className={`px-4 py-2 rounded-lg font-bold flex items-center gap-2 transition-all ${
            activeTab === 'shift' ? 'bg-blue-100 text-blue-700' : 'hover:bg-slate-100 text-slate-600'
          }`}
        >
          <Calendar size={18} /> Sắp Lịch Làm
        </button>

        <button
          onClick={() => setActiveTab('assignment')}
          className={`px-4 py-2 rounded-lg font-bold flex items-center gap-2 transition-all ${
            activeTab === 'assignment' ? 'bg-orange-100 text-orange-700' : 'hover:bg-slate-100 text-slate-600'
          }`}
        >
          <Briefcase size={18} /> Phân Công
        </button>

        <button
          onClick={() => setActiveTab('reports')}
          className={`px-4 py-2 rounded-lg font-bold flex items-center gap-2 transition-all ${
            activeTab === 'reports' ? 'bg-emerald-100 text-emerald-700' : 'hover:bg-slate-100 text-slate-600'
          }`}
        >
          <LayoutDashboard size={18} /> Tiến Độ
        </button>

        <button
          onClick={() => setActiveTab('timesheet')}
          className={`px-4 py-2 rounded-lg font-bold flex items-center gap-2 transition-all ${
            activeTab === 'timesheet' ? 'bg-indigo-100 text-indigo-700' : 'hover:bg-slate-100 text-slate-600'
          }`}
        >
          <CalendarClock size={18} /> Giám Sát
        </button>
      </div>
      )}

      {/* --- Nội dung TABS (TRUYỀN DỮ LIỆU ĐÃ LỌC) --- */}
      <div className="min-h-[500px]">
        {activeTab === 'shift' && (
          <AdminShiftScheduler
            users={filteredUsers}
            roles={filteredRoles}
            setNotify={setNotify}
            currentUser={currentUser}
          />
        )}

        {activeTab === 'assignment' && (
          <ManagerTaskAssignment
            users={filteredUsers}
            roles={filteredRoles}
            onRefresh={onRefresh}
            setNotify={setNotify}
            currentUser={currentUser}
          />
        )}

        {activeTab === 'reports' && (
          <AdminReports
            users={filteredUsers}
            roles={filteredRoles}
            allTasks={filteredTasks}
          />
        )}

        {activeTab === 'timesheet' && (
          <AdminTimesheet
            users={filteredUsers}
          />
        )}
      </div>
    </div>
  );
};
// --- NEW COMPONENT: MANAGER TASK ASSIGNMENT (ĐÃ SỬA) ---
const ManagerTaskAssignment = ({ users, roles, onRefresh, setNotify, currentUser }) => {
  // Local state để quản lý checkbox thay đổi trước khi bấm lưu
  const [userRolesState, setUserRolesState] = useState({});
  const [loadingSave, setLoadingSave] = useState(null);

  // ===== LOGIC LỌC USER VÀ ROLES THEO QUYỀN MANAGER =====
  const managedUserIds = currentUser?.managed_users
    ? currentUser.managed_users.split(',').map(id => id.trim()).filter(id => id)
    : [];
  const managedRoleCodes = currentUser?.managed_roles
    ? currentUser.managed_roles.split(',').map(r => r.trim()).filter(r => r)
    : [];

  // Lọc users: chỉ hiện user thuộc managed_users HOẶC có role thuộc managed_roles
 const filteredUsers = users.filter(u => {
  // Ưu tiên: Nếu có chọn nhân viên cụ thể
  if (managedUserIds.length > 0) {
    return managedUserIds.includes(u.id);
  }

  // Nếu không chọn nhân viên cụ thể → Lọc theo khu vực
  const userRoles = u.role.split(',').map(r => r.trim());
  return userRoles.some(r => managedRoleCodes.includes(r));
});
  // Lọc roles: chỉ hiện roles trong managed_roles (và loại bỏ admin, manager)
  const filteredRoles = roles.filter(r =>
    managedRoleCodes.includes(r.code) &&
    r.code !== 'admin' &&
    !r.code.includes('manager')
  );

  // Init state từ props users
  useEffect(() => {
    const init = {};
    filteredUsers.forEach(u => {
      init[u.id] = u.role.split(',').map(r => r.trim());
    });
    setUserRolesState(init);
  }, [filteredUsers]);

  const toggleRole = (userId, roleCode) => {
    setUserRolesState(prev => {
      const currentRoles = prev[userId] || [];
      if (currentRoles.includes(roleCode)) {
        return { ...prev, [userId]: currentRoles.filter(r => r !== roleCode) };
      } else {
        return { ...prev, [userId]: [...currentRoles, roleCode] };
      }
    });
  };

  const handleSaveUser = async (userId) => {
    setLoadingSave(userId);
    try {
      const newRoles = userRolesState[userId];
      if (!newRoles || newRoles.length === 0) throw new Error("Phải chọn ít nhất 1 role");

      const roleString = newRoles.join(',');

      const { error } = await supabase
        .from('app_users')
        .update({ role: roleString })
        .eq('id', userId);

      if (error) throw error;
      setNotify("Đã cập nhật phân công!");
      onRefresh(); // Load lại dữ liệu gốc
    } catch (err) {
      setNotify("Lỗi: " + err.message, "error");
    } finally {
      setLoadingSave(null);
    }
  };

  // Nếu không có quyền gì -> hiển thị thông báo
  if (filteredUsers.length === 0 || filteredRoles.length === 0) {
    return (
      <div className="bg-white p-8 rounded-xl shadow border border-slate-200 text-center">
        <AlertCircle className="mx-auto text-orange-400 mb-3" size={48}/>
        <h3 className="font-bold text-slate-700 text-lg mb-2">Chưa được phân quyền</h3>
        <p className="text-slate-500">Bạn chưa được cấp quyền quản lý khu vực hoặc nhân viên nào. Liên hệ Admin để được hỗ trợ.</p>
      </div>
    );
  }

  return (
    <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
       <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
          <h3 className="font-bold text-blue-700 mb-1 flex items-center gap-2">
            <UserCog size={18}/> Phân Công Nhân Sự (Chỉ Job)
          </h3>
          <p className="text-xs text-blue-600">
            Bạn đang quản lý: <strong>{filteredRoles.length} khu vực</strong> và <strong>{filteredUsers.length} nhân viên</strong>
          </p>
       </div>

       <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
             <thead className="bg-slate-50 text-slate-500 uppercase font-bold text-xs">
                <tr>
                   <th className="p-4 rounded-tl-lg">Nhân viên</th>
                   <th className="p-4">Vai trò / Công việc</th>
                   <th className="p-4 rounded-tr-lg text-right">Lưu</th>
                </tr>
             </thead>
             <tbody className="divide-y divide-slate-50">
                {filteredUsers.map(u => {
                   const currentSelected = userRolesState[u.id] || [];
                   // Kiểm tra nếu có thay đổi so với DB
                   const originalRoles = u.role.split(',').map(r => r.trim()).sort().join(',');
                   const newRolesStr = [...currentSelected].sort().join(',');
                   const isChanged = originalRoles !== newRolesStr;

                   return (
                      <tr key={u.id} className="hover:bg-slate-50">
                         <td className="p-4 align-top">
                            <div className="font-bold text-slate-700 text-base">{u.name}</div>
                            <div className="text-slate-400 text-xs font-mono mt-1">@{u.username}</div>
                         </td>
                         <td className="p-4">
                             <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                                 {filteredRoles.map(r => {
                                      const isChecked = currentSelected.includes(r.code);
                                      return (
                                         <div
                                            key={r.code}
                                            onClick={() => toggleRole(u.id, r.code)}
                                            className={`cursor-pointer border rounded-lg px-3 py-2 flex items-center gap-2 transition-all select-none ${isChecked ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-100'}`}
                                         >
                                            <div className={`w-4 h-4 rounded border flex items-center justify-center ${isChecked ? 'bg-blue-600 border-blue-600' : 'border-slate-300'}`}>
                                                {isChecked && <CheckCircle2 size={12} className="text-white"/>}
                                            </div>
                                            <span className="font-bold text-xs">{r.name}</span>
                                         </div>
                                      )
                                 })}
                             </div>
                         </td>
                         <td className="p-4 text-right align-top">
                            {isChanged && (
                               <button
                                 onClick={() => handleSaveUser(u.id)}
                                 disabled={loadingSave === u.id}
                                 className="bg-blue-600 text-white px-4 py-2 rounded-lg font-bold shadow-lg shadow-blue-500/30 hover:bg-blue-700 transition-all flex items-center gap-2 ml-auto"
                               >
                                  {loadingSave === u.id ? <Loader2 className="animate-spin" size={16}/> : <Save size={16}/>}
                                  Lưu
                               </button>
                            )}
                         </td>
                      </tr>
                   )
                })}
             </tbody>
          </table>
       </div>
    </div>
  );
};
// ==========================================
// COMPONENT: SẮP CA LÀM VIỆC (MULTI-DAY & MULTI-ROLE)
// ==========================================
const AdminShiftScheduler = ({ users, roles }) => {
  // State form
  const [fromDate, setFromDate] = useState(getTodayISO());
  const [toDate, setToDate] = useState(getTodayISO());
  const [selectedUser, setSelectedUser] = useState('');
  const [selectedRoles, setSelectedRoles] = useState([]); // Array roles
  const [note, setNote] = useState('');

  // State lọc thứ (Mặc định chọn hết cả tuần)
  const [selectedDaysOfWeek, setSelectedDaysOfWeek] = useState([0,1,2,3,4,5,6]); // 0=CN, 1=T2...

  const [loading, setLoading] = useState(false);
  const [shifts, setShifts] = useState([]);
  const [viewDate, setViewDate] = useState(getTodayISO()); // Để xem lịch

  // Danh sách thứ
  const daysOfWeek = [
    { val: 1, label: 'T2' },
    { val: 2, label: 'T3' },
    { val: 3, label: 'T4' },
    { val: 4, label: 'T5' },
    { val: 5, label: 'T6' },
    { val: 6, label: 'T7' },
    { val: 0, label: 'CN' },
  ];

  // Load lịch làm việc để hiển thị bên dưới
  const fetchShifts = async () => {
    const { data, error } = await supabase
      .from('work_shifts')
      .select('*')
      .eq('date', viewDate);
    if (!error) setShifts(data || []);
  };

  useEffect(() => {
    fetchShifts();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewDate]);

  // Xử lý chọn Role (Multi-select)
  const toggleRole = (roleCode) => {
    setSelectedRoles(prev =>
      prev.includes(roleCode)
        ? prev.filter(r => r !== roleCode)
        : [...prev, roleCode]
    );
  };

  // Xử lý chọn Thứ (Multi-select)
  const toggleDay = (dayVal) => {
    setSelectedDaysOfWeek(prev =>
      prev.includes(dayVal)
        ? prev.filter(d => d !== dayVal)
        : [...prev, dayVal]
    );
  };

  // HÀM LƯU CA (QUAN TRỌNG)
  const handleSaveShift = async () => {
    if (!selectedUser || selectedRoles.length === 0) {
      alert("Vui lòng chọn Nhân viên và ít nhất 1 Công việc.");
      return;
    }

    setLoading(true);
    try {
      const inserts = [];

      // 1. Tạo danh sách các ngày trong khoảng From - To
      let currentDate = new Date(fromDate);
      const end = new Date(toDate);

      while (currentDate <= end) {
        const dayOfWeek = currentDate.getDay(); // 0-6

        // 2. Chỉ tạo lịch nếu ngày đó nằm trong danh sách thứ đã chọn
        if (selectedDaysOfWeek.includes(dayOfWeek)) {
           const dateStr = currentDate.toISOString().split('T')[0];

           // 3. Với mỗi ngày, tạo record cho từng Role đã chọn
           selectedRoles.forEach(roleCode => {
             inserts.push({
               user_id: selectedUser,
               role: roleCode,
               date: dateStr,
               shift_name: 'Ca hành chính', // Mặc định hoặc bỏ
               start_time: null, // Đã bỏ nhập giờ theo yêu cầu
               end_time: null,
               note: note
             });
           });
        }
        // Tăng thêm 1 ngày
        currentDate.setDate(currentDate.getDate() + 1);
      }

      if (inserts.length === 0) {
        alert("Không có ngày nào được chọn trong khoảng thời gian này.");
        setLoading(false);
        return;
      }

      // 4. Gửi lên Supabase (Upsert để đè nếu trùng, hoặc Insert)
      // Lưu ý: Cần cấu hình UNIQUE(user_id, date, role) trong DB nếu muốn tránh trùng lặp
      const { error } = await supabase.from('work_shifts').insert(inserts);

      if (error) throw error;

      alert(`Đã xếp thành công ${inserts.length} lượt ca!`);
      // Reset form
      setNote('');
      fetchShifts(); // Refresh list

    } catch (error) {
      console.error("Lỗi lưu ca:", error);
      alert("Lỗi: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  // Hàm xóa ca
  const handleDeleteShift = async (id) => {
    if(!window.confirm("Xóa ca làm việc này?")) return;
    await supabase.from('work_shifts').delete().eq('id', id);
    fetchShifts();
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">

      {/* --- FORM SẮP CA --- */}
      <div className="bg-white p-6 rounded-xl shadow-lg border border-slate-200">
        <h3 className="font-bold text-lg text-slate-800 mb-4 flex items-center gap-2">
           <CalendarClock className="text-blue-600"/> Sắp Xếp Lịch Làm Việc
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

          {/* CỘT TRÁI: Thời gian & Nhân sự */}
          <div className="space-y-4">
             {/* Chọn khoảng ngày */}
             <div>
               <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Khoảng thời gian áp dụng</label>
               <div className="flex items-center gap-2">
                 <VNDateInput type="date" value={fromDate} onChange={e => setFromDate(e.target.value)} className="w-full min-w-0 px-2 border rounded-lg px-3 py-2 font-bold text-slate-700"/>
                 <span className="text-slate-400">➔</span>
                 <VNDateInput type="date" value={toDate} onChange={e => setToDate(e.target.value)} className="w-full min-w-0 px-2 border rounded-lg px-3 py-2 font-bold text-slate-700"/>
               </div>
             </div>

             {/* Lọc Thứ trong tuần */}
             <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Lặp lại vào các thứ</label>
                <div className="flex gap-2">
                   {daysOfWeek.map(day => (
                      <button
                        key={day.val}
                        onClick={() => toggleDay(day.val)}
                        className={`w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center transition-all ${selectedDaysOfWeek.includes(day.val) ? 'bg-blue-600 text-white shadow-md scale-110' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'}`}
                      >
                        {day.label}
                      </button>
                   ))}
                </div>
             </div>

             {/* Chọn Nhân viên */}
             <div>
               <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nhân viên</label>
               <select
                  value={selectedUser}
                  onChange={e => setSelectedUser(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 font-bold text-slate-700 bg-slate-50 outline-none focus:ring-2 focus:ring-blue-500"
               >
                  <option value="">-- Chọn nhân viên --</option>
                  {users.map(u => (
                    <option key={u.id} value={u.id}>{u.name} ({roleText(u.role, roles)})</option>
                  ))}
               </select>
             </div>
          </div>

          {/* CỘT PHẢI: Công việc & Ghi chú */}
          <div className="space-y-4">
             {/* Chọn Công việc (Multi-select) */}
             <div>
               <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Phân công vị trí (Chọn nhiều)</label>
               <div className="grid grid-cols-2 gap-2 max-h-[150px] overflow-y-auto p-2 border rounded-lg bg-slate-50">
                  {roles.map(r => (
                     <label key={r.code} className={`flex items-center gap-2 p-2 rounded cursor-pointer transition-colors border ${selectedRoles.includes(r.code) ? 'bg-blue-50 border-blue-200' : 'bg-white border-transparent hover:bg-slate-100'}`}>
                        <input
                           type="checkbox"
                           checked={selectedRoles.includes(r.code)}
                           onChange={() => toggleRole(r.code)}
                           className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                        />
                        <span className={`text-sm font-semibold ${selectedRoles.includes(r.code) ? 'text-blue-700' : 'text-slate-600'}`}>{r.name}</span>
                     </label>
                  ))}
               </div>
             </div>

             {/* Ghi chú */}
             <div>
               <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Ghi chú (Tùy chọn)</label>
               <textarea
                  value={note}
                  onChange={e => setNote(e.target.value)}
                  placeholder="Ví dụ: Làm ca sáng, hỗ trợ tiệc..."
                  className="w-full border rounded-lg px-3 py-2 text-sm h-20 resize-none outline-none focus:ring-2 focus:ring-blue-500"
               />
             </div>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-100 flex justify-end">
           <button
              onClick={handleSaveShift}
              disabled={loading}
              className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-lg font-bold shadow-lg shadow-blue-200 flex items-center gap-2 active:scale-95 transition-all disabled:opacity-50"
           >
              {loading ? <Loader2 className="animate-spin"/> : <Save size={18}/>}
              Lưu Lịch Làm Việc
           </button>
        </div>
      </div>

      {/* --- DANH SÁCH ĐÃ XẾP (Preview) --- */}
      <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
         <div className="flex justify-between items-center mb-4">
            <h3 className="font-bold text-slate-700">Lịch đã xếp ngày: {new Date(viewDate).toLocaleDateString('vi-VN')}</h3>
            <VNDateInput type="date" value={viewDate} onChange={e => setViewDate(e.target.value)} className="border rounded px-2 py-1 text-sm"/>
         </div>

         <div className="overflow-hidden rounded-lg border border-slate-200">
            <table className="w-full text-sm text-left">
               <thead className="bg-slate-50 text-slate-500 uppercase font-bold text-xs">
                  <tr>
                     <th className="p-3">Nhân viên</th>
                     <th className="p-3">Vị trí</th>
                     <th className="p-3">Ghi chú</th>
                     <th className="p-3 text-right">Hành động</th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-slate-50">
                  {shifts.length === 0 ? (
                     <tr><td colSpan="4" className="p-8 text-center text-slate-400 italic">Chưa có lịch làm việc cho ngày này</td></tr>
                  ) : (
                     shifts.map(s => {
                        const u = users.find(user => user.id === s.user_id) || { name: 'Unknown' };
                        const r = roles.find(role => role.code === s.role) || { name: s.role };
                        return (
                           <tr key={s.id} className="hover:bg-slate-50">
                              <td className="p-3 font-bold text-slate-700">{u.name}</td>
                              <td className="p-3"><span className="bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs font-bold">{r.name}</span></td>
                              <td className="p-3 text-slate-500 italic">{s.note || '-'}</td>
                              <td className="p-3 text-right">
                                 <button onClick={() => handleDeleteShift(s.id)} className="text-red-500 hover:text-red-700 p-1 hover:bg-red-50 rounded"><Trash2 size={16}/></button>
                              </td>
                           </tr>
                        )
                     })
                  )}
               </tbody>
            </table>
         </div>
      </div>
    </div>
  );
};
// --- ADMIN DASHBOARD ---
const ADMIN_TABS = [
  {id: 'services', icon: CarFront, label: 'Dịch Vụ'},
  {id: 'timesheet', icon: CalendarClock, label: 'Giám Sát'},
  {id: 'statistics', icon: BarChart3, label: 'Thống Kê & Lương'},
  {id: 'reports', icon: LayoutDashboard, label: 'Tiến Độ'},
  {id: 'users', icon: Users, label: 'Nhân Sự'},
  {id: 'tasks', icon: ListTodo, label: 'Cấu Hình Việc'},
  {id: 'shifts', icon: Calendar, label: 'Sắp Ca'},
  {id: 'roles', icon: Briefcase, label: 'Khu Vực'},
];
const AdminDashboard = ({ users: allUsers, roles, allTasks, initialReports, onRefresh, setNotify }) => {
  const [tab, setTab] = useState('services');
  // Tài khoản ứng dụng bán hàng không phải nhân viên: chỉ hiện ở tab Nhân Sự
  const users = allUsers.filter(u => !isServiceAppRole(u.role));
  return (
    <div className="admin-bottom-pad">
      {/* Máy tính: tab ở trên */}
      <div className="hidden lg:flex flex-wrap gap-x-1 mb-6 border-b border-slate-200">
        {ADMIN_TABS.map(t => (
           <button key={t.id} onClick={() => setTab(t.id)} className={`flex items-center gap-2 px-3 py-3 font-bold text-sm whitespace-nowrap transition-all border-b-2 ${tab === t.id ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`}><t.icon size={18}/> {t.label}</button>
        ))}
        <button onClick={onRefresh} className="ml-auto p-2 text-slate-400 hover:text-blue-600" title="Tải lại"><RefreshCcw size={18}/></button>
      </div>
      {/* Điện thoại / máy tính bảng: tên tab + nút tải lại ở trên, thanh tab cố định ở cuối trang, trượt ngang */}
      <div className="lg:hidden flex items-center justify-between mb-4">
        <h2 className="font-bold text-lg text-slate-800">{ADMIN_TABS.find(t => t.id === tab)?.label}</h2>
        <button onClick={onRefresh} className="p-2 text-slate-400 hover:text-blue-600" title="Tải lại"><RefreshCcw size={18}/></button>
      </div>
      <nav className="lg:hidden fixed inset-x-0 bottom-0 z-40 flex overflow-x-auto border-t border-slate-200 bg-white shadow-[0_-2px_8px_rgba(0,0,0,0.05)]" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {ADMIN_TABS.map(t => (
           <button key={t.id} onClick={() => { setTab(t.id); window.scrollTo(0, 0); }} className={`flex min-w-[76px] flex-auto shrink-0 flex-col items-center gap-0.5 px-2 py-2 text-[11px] font-semibold whitespace-nowrap ${tab === t.id ? 'text-blue-600' : 'text-slate-500'}`}>
             <t.icon size={20}/> {t.label}
           </button>
        ))}
      </nav>
      {tab === 'timesheet' && <AdminTimesheet users={users} canEdit setNotify={setNotify} />}
      {tab === 'statistics' && <AdminStatistics users={users} roles={roles} />}
      {tab === 'reports' && <AdminReports allTasks={allTasks} roles={roles} users={users} />}
      {tab === 'users' && <AdminUserManager users={allUsers} roles={roles} onRefresh={onRefresh} setNotify={setNotify} />}
      {tab === 'tasks' && <AdminTaskManager allTasks={allTasks} roles={roles} onRefresh={onRefresh} setNotify={setNotify} />}
      {tab === 'shifts' && <AdminShiftScheduler users={users} roles={roles} setNotify={setNotify} />}
      {tab === 'services' && <AdminServices />}
      {tab === 'roles' && <AdminRoleManager roles={roles} allTasks={allTasks} onRefresh={onRefresh} setNotify={setNotify} />}
    </div>
  );
};

// ==========================================
// COMPONENT: THỐNG KÊ & TÍNH LƯƠNG (ĐÃ SỬA LỌC & ĐA VAI TRÒ)
// ==========================================
// ==========================================
// COMPONENT: THỐNG KÊ & TÍNH LƯƠNG (NÂNG CẤP BỘ LỌC)
// ==========================================
const AdminStatistics = ({ users, roles }) => {
  // --- STATE BỘ LỌC ---
  const [filterType, setFilterType] = useState('month'); // 'date', 'range', 'month', 'year'

  // Các giá trị thời gian
  const [selectedDate, setSelectedDate] = useState(getTodayISO());
  const [selectedRange, setSelectedRange] = useState({ start: getTodayISO(), end: getTodayISO() });
  const [selectedMonth, setSelectedMonth] = useState(getTodayISO().slice(0, 7));
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());

  // Bộ lọc đối tượng
  const [filterUserId, setFilterUserId] = useState('');
  const [filterRole, setFilterRole] = useState('');

  // Data & UI State
  const [stats, setStats] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null); // Để xem chi tiết

  // --- HÀM TÍNH TOÁN NGÀY BẮT ĐẦU - KẾT THÚC ---
  const getDateRange = () => {
    let start, end;
    switch (filterType) {
      case 'date':
        start = selectedDate;
        end = selectedDate;
        break;
      case 'range':
        start = selectedRange.start;
        end = selectedRange.end;
        break;
      case 'month':
        // Đầu tháng đến cuối tháng
        const [y, m] = selectedMonth.split('-');
        start = `${y}-${m}-01`;
        // Lấy ngày cuối tháng
        const lastDay = new Date(y, m, 0).getDate();
        end = `${y}-${m}-${lastDay}`;
        break;
      case 'year':
        start = `${selectedYear}-01-01`;
        end = `${selectedYear}-12-31`;
        break;
      default:
        start = getTodayISO();
        end = getTodayISO();
    }
    return { start, end };
  };

  const calculateStats = async () => {
    setLoading(true);
    try {
      const { start, end } = getDateRange();

      // 1. Lấy dữ liệu CHẤM CÔNG trong khoảng thời gian
      const { data: logsData, error: logError } = await supabase
        .from('time_logs')
        .select('*')
        .gte('report_date', start)
        .lte('report_date', end)
        .order('log_time', { ascending: true });

      if(logError) throw logError;

      // 2. Lấy dữ liệu CÔNG VIỆC (Checklist) trong khoảng thời gian
      const { data: checkData, error: checkError } = await supabase
        .from('checklist_logs')
        .select('*')
        .gte('report_date', start)
        .lte('report_date', end);

      if(checkError) throw checkError;

      // 3. Lọc danh sách nhân viên cần tính
      let targetUsers = users;

      // Lọc theo Role
      if (filterRole) {
        targetUsers = targetUsers.filter(u => u.role.includes(filterRole));
      }
      // Lọc theo Tên nhân viên cụ thể
      if (filterUserId) {
        targetUsers = targetUsers.filter(u => u.id === filterUserId);
      }

      // 4. Tính toán chi tiết cho từng user
      const processed = targetUsers.map(user => {
        // Lọc logs của user này
        const userLogs = (logsData || []).filter(l => l.user_id === user.id);

        // Tính tổng giờ làm & Số ngày có đi làm
        let totalMillis = 0;
        const validWorkDays = new Set();

        // Group log theo ngày để tính giờ vào/ra
        const logsByDate = {};
        userLogs.forEach(log => {
          if (!logsByDate[log.report_date]) logsByDate[log.report_date] = [];
          logsByDate[log.report_date].push(log);
        });

        // Duyệt từng ngày để cộng giờ
        Object.keys(logsByDate).forEach(dateStr => {
           const dayLogs = logsByDate[dateStr].sort((a,b) => new Date(a.log_time) - new Date(b.log_time));
           let currentCheckIn = null;

           dayLogs.forEach(log => {
              if(log.action_type === 'check_in') {
                  currentCheckIn = new Date(log.log_time);
              } else if (log.action_type === 'check_out' && currentCheckIn) {
                  const time = new Date(log.log_time);
                  // Chỉ tính nếu check-out cùng ngày (hoặc xử lý qua đêm tùy logic, ở đây giữ đơn giản)
                  if (time > currentCheckIn) {
                      totalMillis += (time - currentCheckIn);
                      validWorkDays.add(dateStr);
                  }
                  currentCheckIn = null;
              }
           });
        });

        const totalHours = (totalMillis / (1000 * 60 * 60));

        // Tính % Hoàn thành công việc
        // Lấy checklist của user này (theo role của họ) trong khoảng thời gian
        const userChecklists = (checkData || []).filter(c => c.role === user.role);

        let totalTasksAssigned = 0;
        let totalTasksDone = 0;

        userChecklists.forEach(cl => {
           const tasks = Object.values(cl.data || {});
           totalTasksAssigned += tasks.length;
           totalTasksDone += tasks.filter(t => t.sent).length;
        });

        const completionRate = totalTasksAssigned === 0 ? 0 : Math.round((totalTasksDone / totalTasksAssigned) * 100);

        return {
          id: user.id,
          name: user.name,
          role: user.role,
          username: user.username,
          workDays: validWorkDays.size,
          totalHours: totalHours.toFixed(1),
          rawHours: totalHours,
          wage: user.hourly_wage || 0,
          salary: Math.round(totalHours * (user.hourly_wage || 0)),
          completionRate
        };
      });

      setStats(processed);
    } catch (error) {
      console.error("Stats Error:", error);
    } finally {
      setLoading(false);
    }
  };

  // Tự động tính lại khi thay đổi bất kỳ bộ lọc nào
  useEffect(() => {
    calculateStats();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterType, selectedDate, selectedRange, selectedMonth, selectedYear, filterUserId, filterRole]);


  // --- SUB-COMPONENT: CHI TIẾT NHÂN VIÊN (Giữ nguyên logic hiển thị nhưng lọc theo ngày range) ---
  const UserDetailView = ({ user }) => {
     // Chúng ta cần query lại chi tiết từng ngày trong khoảng đã chọn để hiển thị bảng chi tiết
     const [dailyStats, setDailyStats] = useState([]);
     const { start, end } = getDateRange();

     useEffect(() => {
        const fetchDetail = async () => {
           // Lấy logs và checklist của user này trong range
           const { data: logs } = await supabase.from('time_logs').select('*').eq('user_id', user.id).gte('report_date', start).lte('report_date', end);
           const { data: checks } = await supabase.from('checklist_logs').select('*').eq('role', user.role).gte('report_date', start).lte('report_date', end);

           // Tạo danh sách các ngày trong range để hiển thị
           const dateArray = [];
           let currentDate = new Date(start);
           const endDate = new Date(end);

           while (currentDate <= endDate) {
               dateArray.push(currentDate.toISOString().split('T')[0]);
               currentDate.setDate(currentDate.getDate() + 1);
           }

           const details = dateArray.map(dateStr => {
               const dayLogs = (logs || []).filter(l => l.report_date === dateStr).sort((a,b) => new Date(a.log_time) - new Date(b.log_time));

               // Nhiều ca / ngày: cộng giờ từng ca, hiện từng khoảng vào - ra
               const dayShifts = pairShifts(dayLogs);
               const shiftText = dayShifts.map(sh => `${sh.in ? fmtHHMM(sh.in.log_time) : '--:--'} - ${sh.out ? fmtHHMM(sh.out.log_time) : '--:--'}`).join(', ');
               const h = dayShifts.reduce((t, sh) => t + shiftMinutes(sh), 0) / 60;

               // Task
               const cl = (checks || []).find(c => c.report_date === dateStr);
               const tasks = cl ? Object.values(cl.data || {}) : [];
               const done = tasks.filter(t => t.sent).length;
               const total = tasks.length;

               // Rating đơn giản
               let rating = "Không làm";
               let ratingClass = "text-slate-300";
               if (h > 0 || total > 0) {
                   if (total > 0 && done/total === 1) { rating = "Tốt"; ratingClass = "text-emerald-600 font-bold"; }
                   else if (h > 8) { rating = "Đủ công"; ratingClass = "text-blue-600 font-bold"; }
                   else { rating = "Bình thường"; ratingClass = "text-slate-600"; }
               }

               return {
                   date: dateStr,
                   dayName: new Date(dateStr).toLocaleDateString('vi-VN', {weekday: 'long'}),
                   shiftText: shiftText || '--:--',
                   hours: h.toFixed(1),
                   taskStr: total > 0 ? `${done}/${total}` : '-',
                   rating,
                   ratingClass,
                   hasWork: h > 0 || total > 0
               };
           });
           // Chỉ hiện những ngày có dữ liệu hoặc user muốn xem full thì bỏ filter
           // Ở đây mình hiện full
           setDailyStats(details);
        }
        fetchDetail();
     // eslint-disable-next-line react-hooks/exhaustive-deps
     }, [user]);

     return (
        <div className="animate-in fade-in slide-in-from-right duration-300">
           <button onClick={() => setSelectedUser(null)} className="mb-4 flex items-center gap-2 text-slate-500 hover:text-blue-600 font-bold">
              <ChevronRight className="rotate-180" size={20}/> Quay lại danh sách
           </button>
           <div className="bg-white rounded-xl shadow border border-slate-200 overflow-hidden">
               <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                   <div className="flex items-center gap-3">
                       <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold">{user.name.charAt(0)}</div>
                       <div>
                           <h3 className="font-bold text-slate-800">{user.name}</h3>
                           <p className="text-xs text-slate-500">{user.role}</p>
                       </div>
                   </div>
                   <div className="text-right">
                       <div className="text-sm font-bold text-slate-700">Tổng: {user.totalHours}h</div>
                       <div className="text-xs text-slate-500">{user.workDays} ngày làm việc</div>
                       <div className="text-sm font-bold text-emerald-600">{user.wage ? `Lương: ${user.salary.toLocaleString('vi-VN')}đ (${user.wage.toLocaleString('vi-VN')}đ/giờ)` : 'Chưa nhập lương/giờ'}</div>
                   </div>
               </div>
               <div className="max-h-[500px] overflow-y-auto">
                   <table className="w-full text-sm text-left">
                       <thead className="bg-white text-slate-500 font-bold text-xs uppercase border-b sticky top-0 shadow-sm">
                           <tr>
                               <th className="p-3">Ngày</th>
                               <th className="p-3 text-center">Vào - Ra</th>
                               <th className="p-3 text-center">Giờ làm</th>
                               <th className="p-3 text-center">Việc</th>
                               <th className="p-3">Đánh giá</th>
                           </tr>
                       </thead>
                       <tbody className="divide-y divide-slate-50">
                           {dailyStats.map((day, idx) => (
                               <tr key={idx} className={`hover:bg-slate-50 ${!day.hasWork ? 'opacity-50' : ''}`}>
                                   <td className="p-3">
                                       <div className="font-bold text-slate-700">{day.date.split('-').reverse().join('/')}</div>
                                       <div className="text-[10px] text-slate-400 uppercase">{day.dayName}</div>
                                   </td>
                                   <td className="p-3 text-center font-mono text-slate-600">{day.shiftText}</td>
                                   <td className="p-3 text-center font-bold text-blue-600">{parseFloat(day.hours) > 0 ? day.hours : '-'}</td>
                                   <td className="p-3 text-center">{day.taskStr}</td>
                                   <td className="p-3"><span className={day.ratingClass}>{day.rating}</span></td>
                               </tr>
                           ))}
                       </tbody>
                   </table>
               </div>
           </div>
        </div>
     )
  }

  // --- MAIN RENDER ---
  if (selectedUser) return <UserDetailView user={selectedUser} />;

  // Tạo list năm (ví dụ 5 năm gần đây)
  const currentYear = new Date().getFullYear();
  const years = Array.from({length: 5}, (_, i) => currentYear - i);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* --- THANH CÔNG CỤ BỘ LỌC --- */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col gap-4">

          {/* Hàng 1: Loại thời gian & Giá trị thời gian */}
          <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                  <Filter size={18} className="text-blue-600"/>
                  <span className="font-bold text-slate-700">Xem theo:</span>
                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value)}
                    className="border rounded-lg px-3 py-2 text-sm font-bold text-slate-700 bg-slate-50 outline-none focus:ring-2 focus:ring-blue-500"
                  >
                      <option value="date">Một ngày</option>
                      <option value="range">Khoảng ngày</option>
                      <option value="month">Tháng</option>
                      <option value="year">Năm</option>
                  </select>
              </div>

              {/* Input thay đổi dựa trên filterType */}
              <div className="flex items-center gap-2 animate-in fade-in">
                  {filterType === 'date' && (
                      <VNDateInput type="date" value={selectedDate} onChange={e => setSelectedDate(e.target.value)} className="border rounded-lg px-3 py-2 text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"/>
                  )}
                  {filterType === 'range' && (
                      <div className="flex items-center gap-2">
                          <VNDateInput type="date" value={selectedRange.start} onChange={e => setSelectedRange({...selectedRange, start: e.target.value})} className="border rounded-lg px-3 py-2 text-sm font-bold text-slate-700"/>
                          <span className="text-slate-400">-</span>
                          <VNDateInput type="date" value={selectedRange.end} onChange={e => setSelectedRange({...selectedRange, end: e.target.value})} className="border rounded-lg px-3 py-2 text-sm font-bold text-slate-700"/>
                      </div>
                  )}
                  {filterType === 'month' && (
                      <VNDateInput type="month" value={selectedMonth} onChange={e => setSelectedMonth(e.target.value)} className="border rounded-lg px-3 py-2 text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500"/>
                  )}
                  {filterType === 'year' && (
                      <select value={selectedYear} onChange={e => setSelectedYear(e.target.value)} className="border rounded-lg px-3 py-2 text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500">
                          {years.map(y => <option key={y} value={y}>Năm {y}</option>)}
                      </select>
                  )}
              </div>
          </div>

          {/* Hàng 2: Lọc Nhân viên & Khu vực */}
          <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                  <Users size={18} className="text-slate-400"/>
                  <select
                    value={filterUserId}
                    onChange={(e) => setFilterUserId(e.target.value)}
                    className="border rounded-lg px-3 py-2 text-sm font-bold text-slate-700 min-w-[200px] outline-none focus:ring-2 focus:ring-blue-500"
                  >
                      <option value="">-- Tất cả nhân viên --</option>
                      {users.map(u => (
                          <option key={u.id} value={u.id}>{u.name} ({roleText(u.role, roles)})</option>
                      ))}
                  </select>
              </div>

              <div className="flex items-center gap-2">
                  <Briefcase size={18} className="text-slate-400"/>
                  <select
                    value={filterRole}
                    onChange={(e) => setFilterRole(e.target.value)}
                    className="border rounded-lg px-3 py-2 text-sm font-bold text-slate-700 min-w-[150px] outline-none focus:ring-2 focus:ring-blue-500"
                  >
                      <option value="">-- Tất cả khu vực --</option>
                      {roles.map(r => (
                          <option key={r.code} value={r.code}>{r.name}</option>
                      ))}
                  </select>
              </div>

              <div className="ml-auto">
                 {loading && <span className="flex items-center gap-2 text-blue-600 font-bold text-sm animate-pulse"><Loader2 className="animate-spin" size={16}/> Đang tính toán...</span>}
              </div>
          </div>
      </div>

      {/* --- DASHBOARD TỔNG QUAN (Chỉ hiện khi không chọn user cụ thể) --- */}
      {!filterUserId && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
             <div className="flex justify-between items-start mb-2">
                <div><p className="text-slate-400 text-xs font-bold uppercase">Tổng Giờ Làm</p><h3 className="text-2xl font-bold text-slate-800">{stats.reduce((acc, curr) => acc + curr.rawHours, 0).toFixed(1)}h</h3></div>
                <div className="p-2 bg-blue-50 text-blue-600 rounded-lg"><Clock size={20}/></div>
             </div>
          </div>
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
             <div className="flex justify-between items-start mb-2">
                <div><p className="text-slate-400 text-xs font-bold uppercase">Ước Tính Lương (Cơ bản)</p><h3 className="text-2xl font-bold text-slate-800">{stats.reduce((acc, curr) => acc + curr.salary, 0).toLocaleString('vi-VN')}đ</h3></div>
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg"><DollarSign size={20}/></div>
             </div>
             <p className="text-[10px] text-slate-400 mt-1">*Theo lương/giờ của từng người (Nhân Sự){stats.some(x => !x.wage && x.rawHours > 0) ? ' · có người chưa nhập lương' : ''}</p>
          </div>
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
             <div className="flex justify-between items-start mb-2">
                <div><p className="text-slate-400 text-xs font-bold uppercase">Hiệu Suất TB</p><h3 className="text-2xl font-bold text-slate-800">{stats.length > 0 ? Math.round(stats.reduce((acc, curr) => acc + curr.completionRate, 0) / stats.length) : 0}%</h3></div>
                <div className="p-2 bg-purple-50 text-purple-600 rounded-lg"><TrendingUp size={20}/></div>
             </div>
          </div>
        </div>
      )}

      {/* --- BẢNG DỮ LIỆU --- */}
      <div className="bg-white rounded-xl shadow border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center"><h3 className="font-bold text-slate-700">Kết quả thống kê</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-white text-slate-500 uppercase font-bold text-xs border-b">
              <tr>
                <th className="p-4">Nhân Viên</th>
                <th className="p-4">Khu Vực</th>
                <th className="p-4 text-center">Số Ngày</th>
                <th className="p-4 text-center">Tổng Giờ</th>
                <th className="p-4 text-right">Lương Tạm Tính</th>
                <th className="p-4">Mức Độ Hoàn Thành</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {stats.length === 0 ? (
                <tr><td colSpan="6" className="p-8 text-center text-slate-400">Không tìm thấy dữ liệu phù hợp</td></tr>
              ) : (
                stats.map(s => (
                  <tr key={s.id} onClick={() => setSelectedUser(s)} className="hover:bg-slate-50 cursor-pointer transition-colors group">
                    <td className="p-4 font-bold text-slate-700 flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full bg-slate-200 flex items-center justify-center text-slate-600 text-xs">{s.name.charAt(0)}</div>
                        <div>
                            <div>{s.name}</div>
                            <div className="text-[10px] text-slate-400 font-normal group-hover:text-blue-500">Bấm để xem chi tiết</div>
                        </div>
                    </td>
                    <td className="p-4"><span className="bg-slate-100 text-slate-600 px-2 py-1 rounded text-xs font-bold uppercase">{s.role}</span></td>
                    <td className="p-4 text-center font-bold text-slate-600">{s.workDays}</td>
                    <td className="p-4 text-center font-bold text-blue-600">{s.totalHours}h</td>
                    <td className="p-4 text-right font-mono font-bold text-emerald-600">
                      {s.wage ? `${s.salary.toLocaleString('vi-VN')}đ` : <span className="text-slate-300 font-normal text-xs font-sans">Chưa nhập lương/giờ</span>}
                      {s.wage ? <div className="text-[10px] font-normal text-slate-400">{s.wage.toLocaleString('vi-VN')}đ/giờ</div> : null}
                    </td>
                    <td className="p-4">
                       <div className="w-full bg-slate-100 rounded-full h-2.5 mb-1">
                          <div className={`h-2.5 rounded-full ${s.completionRate >= 80 ? 'bg-emerald-500' : (s.completionRate >= 50 ? 'bg-blue-500' : 'bg-orange-500')}`} style={{width: `${s.completionRate}%`}}></div>
                       </div>
                       <div className="text-xs text-slate-400 font-bold text-right">{s.completionRate}%</div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// GIÁM SÁT CHẤM CÔNG: mỗi nhân viên có thể làm nhiều ca / ngày.
// Admin thêm / sửa / xóa giờ vào - ra (bắt buộc ghi chú), lịch sử sửa hiện ngay dưới ca đó.
// ==========================================
const fmtHHMM = (iso) => (iso ? new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false }) : '');
const fmtDur = (min) => `${Math.floor(min / 60)}g${String(Math.round(min % 60)).padStart(2, '0')}p`;
// Ghép các lượt vào / ra theo thứ tự giờ thành từng ca
const pairShifts = (logs) => {
  const sorted = [...logs].sort((a, b) => new Date(a.log_time) - new Date(b.log_time));
  const shifts = [];
  let open = null;
  sorted.forEach((log) => {
    if (log.action_type === 'check_in') {
      if (open) shifts.push(open); // vào 2 lần liền: ca trước thiếu giờ ra
      open = { in: log, out: null };
    } else if (open) {
      open.out = log;
      shifts.push(open);
      open = null;
    } else {
      shifts.push({ in: null, out: log }); // ra mà không có giờ vào
    }
  });
  if (open) shifts.push(open);
  return shifts;
};
const shiftMinutes = (s) => (s.in && s.out ? Math.max(0, (new Date(s.out.log_time) - new Date(s.in.log_time)) / 60000) : 0);
// Nhận "8:05", "08:05", "8h05", "805" -> "08:05"
const parseHHMM = (t) => {
  const m = String(t || '').trim().match(/^(\d{1,2})\s*[:hH.]?\s*(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
};
const KIND_LABEL = { check_in: 'giờ vào', check_out: 'giờ ra' };

const EditLine = ({ e }) => {
  const what =
    e.action === 'add' ? `Thêm ${KIND_LABEL[e.kind]} ${fmtHHMM(e.new_time)}`
    : e.action === 'delete' ? `Xóa ${KIND_LABEL[e.kind]} ${fmtHHMM(e.old_time)}`
    : `Sửa ${KIND_LABEL[e.kind]} ${fmtHHMM(e.old_time)} → ${fmtHHMM(e.new_time)}`;
  return (
    <div className="text-xs bg-amber-50 border border-amber-200 rounded-lg px-2 py-1.5 leading-snug">
      <div className="text-amber-900"><span className="font-bold">✎ {what}</span> <span className="text-amber-700">· {e.admin_name || 'Admin'}, {fmtHHMM(e.at)} {new Date(e.at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}</span></div>
      <div className="text-amber-800 italic">“{e.note}”</div>
    </div>
  );
};

const ShiftEditor = ({ shift, staff, day, onClose, onSaved, setNotify }) => {
  const [tIn, setTIn] = useState(shift && shift.in ? fmtHHMM(shift.in.log_time) : '');
  const [tOut, setTOut] = useState(shift && shift.out ? fmtHHMM(shift.out.log_time) : '');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const isNew = !shift;
  const toIso = (t) => new Date(`${day}T${t}:00`).toISOString();

  const run = async (wantIn, wantOut) => {
    if (!note.trim()) return setNotify('Phải ghi chú lý do sửa', 'error');
    const me = getActor() || {};
    const edits = [];
    const apply = async (kind, oldLog, want) => {
      if (oldLog && !want) {
        const { error } = await supabase.from('time_logs').delete().eq('id', oldLog.id);
        if (error) throw error;
        edits.push({ log_id: String(oldLog.id), kind, action: 'delete', old_time: oldLog.log_time, new_time: null });
      } else if (oldLog && want && fmtHHMM(oldLog.log_time) !== want) {
        const { error } = await supabase.from('time_logs').update({ log_time: toIso(want) }).eq('id', oldLog.id);
        if (error) throw error;
        edits.push({ log_id: String(oldLog.id), kind, action: 'edit', old_time: oldLog.log_time, new_time: toIso(want) });
      } else if (!oldLog && want) {
        const { data, error } = await supabase.from('time_logs')
          .insert({ user_id: staff.id, action_type: kind, report_date: day, log_time: toIso(want) })
          .select('id').single();
        if (error) throw error;
        edits.push({ log_id: String(data.id), kind, action: 'add', old_time: null, new_time: toIso(want) });
      }
    };
    setSaving(true);
    try {
      await apply('check_in', shift && shift.in, wantIn);
      await apply('check_out', shift && shift.out, wantOut);
      if (!edits.length) { setNotify('Không có gì thay đổi', 'info'); setSaving(false); return; }
      const { error } = await supabase.from('time_log_edits').insert(edits.map((e) => ({
        ...e, staff_id: staff.id, report_date: day, note: note.trim(), admin_id: me.id || null, admin_name: me.name || 'Admin',
      })));
      if (error) throw error;
      setNotify('Đã lưu, có ghi lại lịch sử sửa');
      onSaved();
    } catch (err) {
      setNotify('Lỗi lưu: ' + (err.message || err), 'error');
      setSaving(false);
    }
  };

  const save = () => {
    const a = tIn.trim() ? parseHHMM(tIn) : '';
    const b = tOut.trim() ? parseHHMM(tOut) : '';
    if (a === null || b === null) return setNotify('Giờ không hợp lệ, nhập dạng 08:30', 'error');
    if (!a && !b) return setNotify('Nhập ít nhất giờ vào hoặc giờ ra', 'error');
    if (a && b && b <= a) return setNotify('Giờ ra phải sau giờ vào', 'error');
    run(a, b);
  };

  const removeShift = () => {
    if (!window.confirm('Xóa cả ca này? Lịch sử xóa vẫn được ghi lại.')) return;
    run('', '');
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/50 flex items-end sm:items-center justify-center sm:p-4" onMouseDown={onClose}>
      <div onMouseDown={(e) => e.stopPropagation()} className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-lg text-slate-800">{isNew ? 'Thêm ca' : 'Sửa ca'}: {staff.name}</h3>
          <button onClick={onClose} className="p-2 -mr-2 rounded-full text-slate-400 hover:bg-slate-100"><X size={20} /></button>
        </div>
        <p className="text-sm text-slate-500">Ngày {day.split('-').reverse().join('/')}. Để trống ô nào là xóa giờ đó.</p>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-bold text-slate-500">Giờ vào</span>
            <input value={tIn} onChange={(e) => setTIn(e.target.value)} inputMode="numeric" placeholder="08:00" className="w-full border rounded-lg p-2 font-mono text-lg" />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-500">Giờ ra</span>
            <input value={tOut} onChange={(e) => setTOut(e.target.value)} inputMode="numeric" placeholder="17:00" className="w-full border rounded-lg p-2 font-mono text-lg" />
          </label>
        </div>
        <label className="block">
          <span className="text-xs font-bold text-slate-500">Ghi chú lý do sửa (bắt buộc)</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="VD: Quên chấm ra, quản lý xác nhận về lúc 22:30" className="w-full border rounded-lg p-2 text-sm" />
        </label>
        <div className="flex items-center gap-2 justify-end">
          {!isNew && <button disabled={saving} onClick={removeShift} className="mr-auto px-3 py-2 text-rose-600 font-bold rounded-lg hover:bg-rose-50">Xóa ca</button>}
          <button onClick={onClose} className="px-4 py-2 text-slate-500 font-bold rounded-lg hover:bg-slate-100">Hủy</button>
          <button disabled={saving} onClick={save} className="px-5 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 disabled:opacity-50">{saving ? 'Đang lưu...' : 'Lưu'}</button>
        </div>
      </div>
    </div>
  );
};

const dayTitle = (day) => {
  const d = new Date(`${day}T00:00:00`);
  const wd = d.toLocaleDateString('vi-VN', { weekday: 'long' });
  const [, m, dd] = day.split('-');
  return `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${dd}/${m}`;
};
const lastDayOfMonth = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return `${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
};

// Một ô giờ vào / ra: giờ + nút xem bản đồ
const TimePart = ({ log, kind, live }) => {
  if (!log) {
    return <span className={`font-bold whitespace-nowrap ${live ? 'text-emerald-600' : 'text-rose-600'}`}>{live ? 'đang làm' : kind === 'check_in' ? 'thiếu vào' : 'thiếu ra'}</span>;
  }
  return (
    <span className="inline-flex items-center gap-0.5">
      <span className="font-mono font-bold text-slate-800">{fmtHHMM(log.log_time)}</span>
      {log.lat ? (
        <a href={`https://maps.google.com/?q=${log.lat},${log.lng}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="p-0.5 text-blue-500 hover:text-blue-700" title="Xem vị trí">
          <MapPin size={13} />
        </a>
      ) : (
        <span className="text-[10px] text-slate-400 ml-0.5" title="Không có GPS (admin nhập tay)">✎</span>
      )}
    </span>
  );
};

// Một nhân viên trong 1 ngày: các ca + lịch sử sửa ngay dưới
const StaffDayRow = ({ card, isToday, editMode, onEdit, onAdd }) => {
  const { staff, shifts, myEdits, orphan, total } = card;
  const hasMissing = shifts.some((s) => !s.in || (!s.out && !isToday));
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-2">
        <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-sm shrink-0">{(staff.name || '?').charAt(0).toUpperCase()}</div>
        <div className="font-bold text-slate-800 truncate">{staff.name}</div>
        {hasMissing && <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold uppercase">Thiếu giờ</span>}
        <div className="ml-auto text-right shrink-0">
          <span className="font-bold text-blue-600">{total > 0 ? fmtDur(total) : '—'}</span>
          <span className="text-xs text-slate-400"> · {shifts.length} ca</span>
        </div>
      </div>
      <div className="mt-2 grid gap-2 md:grid-cols-2 2xl:grid-cols-3 sm:pl-10">
        {shifts.map((s, i) => {
          const live = isToday && s.in && !s.out;
          const bad = !s.in || (!s.out && !isToday);
          const ids = new Set([s.in, s.out].filter(Boolean).map((x) => String(x.id)));
          const hist = myEdits.filter((e) => ids.has(String(e.log_id)));
          return (
            <div key={i} className={`rounded-xl border text-sm ${bad ? 'border-rose-200 bg-rose-50' : live ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-slate-50'}`}>
              <div className="flex items-center gap-2 px-3 py-2">
                <span className="text-[10px] font-bold uppercase text-slate-400 w-8 shrink-0">Ca {i + 1}</span>
                <TimePart log={s.in} kind="check_in" />
                <span className="text-slate-400">→</span>
                <TimePart log={s.out} kind="check_out" live={live} />
                {s.in && s.out && <span className="text-xs text-slate-500 ml-1">{fmtDur(shiftMinutes(s))}</span>}
                {editMode && (
                  <button onClick={() => onEdit(s)} className="ml-auto flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold text-blue-600 bg-white border border-blue-200 hover:bg-blue-50">
                    <Edit3 size={12} /> Sửa
                  </button>
                )}
              </div>
              {hist.length > 0 && <div className="px-2 pb-2 space-y-1">{hist.map((e) => <EditLine key={e.id} e={e} />)}</div>}
            </div>
          );
        })}
      </div>
      {orphan.length > 0 && (
        <div className="mt-2 sm:pl-10 space-y-1">
          <div className="text-[10px] font-bold uppercase text-slate-400">Giờ đã bị xóa</div>
          {orphan.map((e) => <EditLine key={e.id} e={e} />)}
        </div>
      )}
      {editMode && (
        <button onClick={onAdd} className="mt-2 sm:ml-10 flex items-center gap-1 px-3 py-1.5 rounded-lg border border-dashed border-blue-300 text-blue-600 text-xs font-bold hover:bg-blue-50">
          <Plus size={14} /> Thêm ca cho {staff.name}
        </button>
      )}
    </div>
  );
};

const AdminTimesheet = ({ users, canEdit = false, setNotify = () => {} }) => {
  const [mode, setMode] = useState('day'); // 'day' | 'month'
  const [viewDate, setViewDate] = useState(getTodayISO());
  const [viewMonth, setViewMonth] = useState(getTodayISO().slice(0, 7));
  const [staffFilter, setStaffFilter] = useState('');
  const [logs, setLogs] = useState([]);
  const [edits, setEdits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editing, setEditing] = useState(null); // { staff, shift|null, day }
  const [reload, setReload] = useState(0);

  const from = mode === 'day' ? viewDate : `${viewMonth}-01`;
  const to = mode === 'day' ? viewDate : lastDayOfMonth(viewMonth);

  useEffect(() => {
    let alive = true;
    const fetchLogs = async () => {
      setLoading(true);
      try {
        const [l, e] = await Promise.all([
          supabase.from('time_logs').select('*, app_users(name, role)').gte('report_date', from).lte('report_date', to).order('log_time', { ascending: true }).limit(5000),
          supabase.from('time_log_edits').select('*').gte('report_date', from).lte('report_date', to).order('at', { ascending: true }).limit(5000),
        ]);
        if (l.error) throw l.error;
        if (!alive) return;
        setLogs(l.data || []);
        setEdits(e.error ? [] : e.data || []);
      } catch (err) { console.error(err); } finally { if (alive) setLoading(false); }
    };
    fetchLogs();
    return () => { alive = false; };
  }, [from, to, reload]);

  const today = getTodayISO();
  const visibleIds = new Set(users.map((u) => u.id));
  const okStaff = (id) => visibleIds.has(id) && (!staffFilter || id === staffFilter);
  const addable = users.filter((u) => u.role !== 'admin' && !isServiceAppRole(u.role));

  // Gom theo ngày -> theo nhân viên
  const days = mode === 'day'
    ? [viewDate]
    : [...new Set([...logs.map((l) => l.report_date), ...edits.map((e) => e.report_date)])].sort().reverse();
  const groups = days.map((day) => {
    const dLogs = logs.filter((l) => l.report_date === day && okStaff(l.user_id));
    const dEdits = edits.filter((e) => e.report_date === day && okStaff(e.staff_id));
    const ids = [...new Set([...dLogs.map((l) => l.user_id), ...dEdits.map((e) => e.staff_id)])];
    const cards = ids.map((id) => {
      const staff = users.find((u) => u.id === id) || { id, name: (dLogs.find((l) => l.user_id === id) || {}).app_users?.name || 'Không rõ' };
      const shifts = pairShifts(dLogs.filter((l) => l.user_id === id));
      const myEdits = dEdits.filter((e) => e.staff_id === id);
      const used = new Set();
      shifts.forEach((s) => [s.in, s.out].forEach((x) => x && used.add(String(x.id))));
      return { staff, shifts, myEdits, orphan: myEdits.filter((e) => !used.has(String(e.log_id))), total: shifts.reduce((t, s) => t + shiftMinutes(s), 0) };
    }).sort((a, b) => a.staff.name.localeCompare(b.staff.name));
    return { day, cards, total: cards.reduce((t, c) => t + c.total, 0) };
  }).filter((g) => mode === 'day' || g.cards.length);

  const allCards = groups.flatMap((g) => g.cards.map((c) => ({ ...c, day: g.day })));
  const sumTotal = groups.reduce((t, g) => t + g.total, 0);
  const sumShifts = allCards.reduce((t, c) => t + c.shifts.length, 0);
  const sumMissing = allCards.reduce((t, c) => t + c.shifts.filter((s) => !s.in || (!s.out && c.day !== today)).length, 0);

  const seg = (v, label) => (
    <button onClick={() => setMode(v)} className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-sm font-bold transition-colors ${mode === v ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>{label}</button>
  );

  return (
    <div className="space-y-4">
      {/* Bộ lọc */}
      <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex w-full sm:w-auto bg-slate-100 p-1 rounded-xl">
            {seg('day', 'Theo ngày')}
            {seg('month', 'Theo tháng')}
          </div>
          {mode === 'day'
            ? <VNDateInput type="date" value={viewDate} onChange={(e) => e.target.value && setViewDate(e.target.value)} className="flex-1 sm:flex-none border rounded-xl px-3 py-2 text-sm font-bold text-slate-700 bg-white" />
            : <VNDateInput type="month" value={viewMonth} onChange={(e) => e.target.value && setViewMonth(e.target.value)} className="flex-1 sm:flex-none border rounded-xl px-3 py-2 text-sm font-bold text-slate-700 bg-white" />}
          <select value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)} className="flex-1 sm:flex-none min-w-0 border rounded-xl px-3 py-2 text-sm bg-white">
            <option value="">Tất cả nhân viên</option>
            {addable.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          {canEdit && (
            <button
              onClick={() => setEditMode((v) => !v)}
              className={`w-full sm:w-auto sm:ml-auto flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold transition-colors ${editMode ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-slate-800 text-white hover:bg-slate-900'}`}
            >
              {editMode ? <><CheckCircle2 size={16} /> Xong</> : <><Edit3 size={16} /> Chỉnh sửa</>}
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
          <span><b className="text-slate-800">{sumShifts}</b> ca</span>
          <span>Tổng <b className="text-blue-600">{fmtDur(sumTotal)}</b></span>
          {sumMissing > 0 && <span className="text-rose-600 font-bold">{sumMissing} ca thiếu giờ</span>}
          {loading && <span className="text-blue-600 text-xs font-bold animate-pulse">Đang tải...</span>}
        </div>
        {editMode && (
          <div className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-3 py-2">
            Đang chỉnh sửa: bấm <b>Sửa</b> ở từng ca, hoặc <b>Thêm ca</b> cho người quên chấm công. Mỗi lần sửa phải ghi chú và được lưu lịch sử ngay dưới ca.
          </div>
        )}
      </div>

      {groups.length === 0 && !loading && (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400">Không có ai chấm công trong tháng này.</div>
      )}

      {groups.map((g) => {
        const usedIds = new Set(g.cards.map((c) => c.staff.id));
        return (
          <div key={g.day} className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-slate-50 border-b">
              <div className="font-bold text-slate-700 flex items-center gap-2">
                <Calendar size={16} className="text-blue-500" /> {dayTitle(g.day)}
                {g.day === today && <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-bold uppercase">Hôm nay</span>}
              </div>
              <div className="text-xs text-slate-500 shrink-0">{g.cards.length} người · <b className="text-blue-600">{fmtDur(g.total)}</b></div>
            </div>
            {g.cards.length === 0 && <div className="px-4 py-6 text-center text-slate-400 text-sm">Không có ai chấm công ngày này.</div>}
            <div className="divide-y divide-slate-100">
              {g.cards.map((c) => (
                <StaffDayRow
                  key={c.staff.id}
                  card={c}
                  isToday={g.day === today}
                  editMode={editMode}
                  onEdit={(shift) => setEditing({ staff: c.staff, shift, day: g.day })}
                  onAdd={() => setEditing({ staff: c.staff, shift: null, day: g.day })}
                />
              ))}
            </div>
            {editMode && (
              <div className="px-4 py-2.5 border-t bg-slate-50/60">
                <select
                  value=""
                  onChange={(e) => { const u = users.find((x) => x.id === e.target.value); if (u) setEditing({ staff: u, shift: null, day: g.day }); }}
                  className="w-full sm:w-auto border border-dashed border-blue-300 rounded-lg px-3 py-1.5 text-sm text-blue-600 font-bold bg-white"
                >
                  <option value="">+ Thêm ca cho nhân viên quên chấm công...</option>
                  {addable.filter((u) => !usedIds.has(u.id)).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
            )}
          </div>
        );
      })}

      {editing && editing.staff && (
        <ShiftEditor
          shift={editing.shift}
          staff={editing.staff}
          day={editing.day}
          setNotify={setNotify}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); setReload((r) => r + 1); }}
        />
      )}
    </div>
  );
};

// --- UPDATE: ADMIN REPORTS WITH USER FILTER ---
// ==========================================
// COMPONENT: BÁO CÁO TIẾN ĐỘ (NÂNG CẤP LỌC KHU VỰC)
// ==========================================
const AdminReports = ({ allTasks, roles, users }) => {
  const [reportDate, setReportDate] = useState(getTodayISO());
  const [reportData, setReportData] = useState({});
  const [loading, setLoading] = useState(false);

  // --- BỘ LỌC ---
  const [filterUserId, setFilterUserId] = useState('');
  const [filterRole, setFilterRole] = useState(''); // <-- Mới thêm: Lọc theo Khu vực

  // Tải dữ liệu báo cáo theo ngày đã chọn
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const { data, error } = await supabase
          .from('checklist_logs')
          .select('role, data')
          .eq('report_date', reportDate);

        if (error) throw error;

        const map = {};
        if (data) {
           data.forEach(item => {
              map[item.role] = item.data || {};
           });
        }
        setReportData(map);
      } catch (err) {
        console.error("Fetch report error:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [reportDate]);

  // Logic quyết định hiển thị những Khu vực nào
  const getDisplayedRoles = () => {
     let list = roles;

     // 1. Lọc theo Khu vực (Nếu có chọn)
     if (filterRole) {
        list = list.filter(r => r.code === filterRole);
     }

     // 2. Lọc theo Nhân viên (Nếu có chọn -> chỉ hiện khu vực nhân viên đó làm)
     if (filterUserId) {
        const selectedUser = users.find(u => u.id === filterUserId);
        if (selectedUser) {
           const userRoles = selectedUser.role.split(',').map(r => r.trim());
           list = list.filter(r => userRoles.includes(r.code));
        }
     }

     // 3. Chỉ hiện những khu vực có công việc (Tasks) được cấu hình
     return list.filter(r => allTasks.some(t => t.role === r.code));
  };

  const displayedRoles = getDisplayedRoles();

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
       {/* --- THANH CÔNG CỤ BỘ LỌC --- */}
       <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between sticky top-0 z-10">
          <div className="flex flex-wrap items-center gap-4 w-full md:w-auto">
              {/* Chọn Ngày */}
              <div className="flex items-center gap-2 bg-slate-50 p-1 rounded-lg border border-slate-200">
                 <div className="p-2 text-blue-600"><Calendar size={20}/></div>
                 <VNDateInput
                    type="date"
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="bg-transparent border-none text-sm font-bold text-slate-700 outline-none focus:ring-0 w-[130px]"
                 />
              </div>

              <div className="h-8 w-px bg-slate-200 hidden md:block"></div>

              {/* Lọc Khu Vực (MỚI) */}
              <div className="flex items-center gap-2">
                 <Briefcase className="text-slate-400" size={18}/>
                 <select
                    value={filterRole}
                    onChange={(e) => setFilterRole(e.target.value)}
                    className="border rounded-lg px-3 py-2 text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm min-w-[160px]"
                 >
                    <option value="">-- Tất cả khu vực --</option>
                    {roles.map(r => (
                       <option key={r.code} value={r.code}>{r.name}</option>
                    ))}
                 </select>
              </div>

              {/* Lọc Nhân Viên */}
              <div className="flex items-center gap-2">
                 <Users className="text-slate-400" size={18}/>
                 <select
                    value={filterUserId}
                    onChange={(e) => setFilterUserId(e.target.value)}
                    className="border rounded-lg px-3 py-2 text-sm font-bold text-slate-700 outline-none focus:ring-2 focus:ring-blue-500 bg-white shadow-sm min-w-[180px]"
                 >
                    <option value="">-- Tất cả nhân viên --</option>
                    {users.map(u => (
                       <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                 </select>
              </div>
          </div>

          {loading && <div className="flex items-center gap-2 text-blue-600 font-bold text-sm animate-pulse"><Loader2 className="animate-spin" size={16}/> Đang tải...</div>}
       </div>

       {/* --- DANH SÁCH TIẾN ĐỘ --- */}
       <div className="grid grid-cols-1 gap-6">
          {displayedRoles.length === 0 ? (
             <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300">
                <p className="text-slate-400 italic">Không tìm thấy dữ liệu phù hợp với bộ lọc.</p>
             </div>
          ) : (
             displayedRoles.map(role => {
                const roleTasks = allTasks.filter(t => t.role === role.code);
                const roleData = reportData[role.code] || {};

                // Tính toán %
                const total = roleTasks.length;
                const done = roleTasks.filter(t => roleData[t.id]?.sent).length;
                const percent = total > 0 ? Math.round((done/total)*100) : 0;

                return (
                   <div key={role.code} className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                      {/* Header Khu vực */}
                      <div className="bg-slate-50 p-4 border-b border-slate-200 flex flex-wrap justify-between items-center gap-4">
                         <div className="flex items-center gap-3">
                            <div className="bg-white p-2 rounded-lg border border-slate-200 shadow-sm text-blue-600">
                               <Briefcase size={20} />
                            </div>
                            <div>
                               <h3 className="font-bold text-slate-800 text-lg">{role.name}</h3>
                               <p className="text-xs text-slate-500 font-semibold">{total} đầu việc cần làm</p>
                            </div>
                         </div>
                         <div className="flex items-center gap-4 min-w-[200px]">
                            <div className="w-full text-right">
                               <div className="flex justify-between text-xs font-bold mb-1">
                                  <span className="text-slate-500">Tiến độ</span>
                                  <span className={percent === 100 ? "text-emerald-600" : "text-blue-600"}>{percent}%</span>
                               </div>
                               <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
                                  <div className={`h-full rounded-full transition-all duration-700 ${percent===100?'bg-emerald-500':'bg-blue-600'}`} style={{width: `${percent}%`}}></div>
                               </div>
                            </div>
                         </div>
                      </div>

                      {/* Danh sách Task chi tiết */}
                      <div className="divide-y divide-slate-50 max-h-[400px] overflow-y-auto">
                         {roleTasks.map(task => {
                            const item = roleData[task.id] || {};
                            const isDone = item.sent;
                            return (
                               <div key={task.id} className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${isDone ? 'bg-emerald-50/30' : 'hover:bg-slate-50'}`}>
                                  <div className="flex items-start gap-3">
                                     <div className={`mt-1 flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center border transition-all ${isDone ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300 text-transparent'}`}>
                                        <CheckCircle2 size={14}/>
                                     </div>
                                     <div>
                                        <div className={`font-medium ${isDone ? 'text-slate-600 line-through decoration-slate-300' : 'text-slate-800'}`}>{task.title}</div>
                                        <div className="flex items-center gap-2 text-xs mt-1">
                                           <span className="bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded font-bold border border-slate-200">{task.time_label}</span>
                                           {item.time && <span className="text-blue-600 flex items-center gap-1 font-bold"><Clock size={12}/> {item.time}</span>}
                                        </div>
                                     </div>
                                  </div>

                                  <div className="flex items-center gap-3 pl-8 sm:pl-0 ml-auto sm:ml-0">
                                     {/* Dữ liệu nhập */}
                                     {task.require_input && (
                                        <div className="text-sm font-mono font-bold bg-white border px-2 py-1 rounded text-slate-700 shadow-sm min-w-[60px] text-center">
                                           {item.val || '-'}
                                        </div>
                                     )}

                                     {/* Badge trạng thái */}
                                     <div className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap border ${isDone ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-500 border-slate-200'}`}>
                                        {isDone ? 'Hoàn thành' : 'Đang chờ'}
                                     </div>
                                  </div>
                               </div>
                            )
                         })}
                      </div>
                   </div>
                )
             })
          )}
       </div>
    </div>
  );
};
// eslint-disable-next-line no-unused-vars
const AdminUserList = ({ users, roles, onRefresh, setNotify }) => {
  const [editingUser, setEditingUser] = useState(null);
  const [filterRole, setFilterRole] = useState(''); // State cho bộ lọc khu vực
  const [showPass, setShowPass] = useState(false);

  // State form
  const [formData, setFormData] = useState({
      name: '',
      username: '',
      password: '',
      role: ''
  });

  // Khi bấm sửa user, tự động điền dữ liệu vào form
  useEffect(() => {
    if (editingUser) {
      setFormData({
        name: editingUser.name,
        username: editingUser.username,
        password: editingUser.password,
        role: editingUser.role
      });
    } else {
      // Mặc định chọn role đầu tiên nếu thêm mới
      setFormData({
          name: '',
          username: '',
          password: '',
          role: roles.length > 0 ? roles[0].code : ''
      });
    }
  }, [editingUser, roles]);

  // Xử lý Lưu (Thêm mới hoặc Cập nhật)
  const handleSave = async () => {
    if (!formData.username || !formData.password || !formData.name) {
        return setNotify("Vui lòng nhập đủ thông tin", "error");
    }

    try {
        if (editingUser) {
            // Update
            const { error } = await supabase.from('app_users').update(formData).eq('id', editingUser.id);
            if (error) throw error;
            setNotify("Đã cập nhật nhân viên");
        } else {
            // Insert
            const { error } = await supabase.from('app_users').insert(formData);
            if (error) throw error;
            setNotify("Đã thêm nhân viên mới");
        }

        setEditingUser(null);
        onRefresh();
    } catch (err) {
        setNotify("Lỗi: " + err.message, "error");
    }
  };

  // Xử lý Xóa
  const handleDelete = async (id) => {
    if (window.confirm("Bạn có chắc muốn xóa nhân viên này? Dữ liệu lịch sử làm việc cũng sẽ bị xóa.")) {
        try {
            const { error } = await supabase.from('app_users').delete().eq('id', id);
            if (error) throw error;
            setNotify("Đã xóa nhân viên");
            onRefresh();
        } catch (err) {
            setNotify("Lỗi xóa: " + err.message, "error");
        }
    }
  };

  // Logic lọc danh sách hiển thị
  const filteredUsers = filterRole
    ? users.filter(u => u.role.includes(filterRole))
    : users;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* CỘT TRÁI: FORM NHẬP LIỆU */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 h-fit sticky top-4 shadow-sm">
        <div className="flex justify-between items-center mb-4">
            <h3 className="font-bold text-lg text-slate-800">
                {editingUser ? 'Sửa Thông Tin' : 'Thêm Nhân Sự'}
            </h3>
            {editingUser && (
                <button onClick={() => setEditingUser(null)} className="text-xs text-red-500 font-bold hover:underline">
                    Hủy sửa
                </button>
            )}
        </div>

        <div className="space-y-4">
            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Họ và tên</label>
                <input
                    className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="Ví dụ: Nguyễn Văn A"
                    value={formData.name}
                    onChange={e => setFormData({...formData, name: e.target.value})}
                />
            </div>

            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Khu vực / Chức vụ</label>
                <select
                    className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                    value={formData.role}
                    onChange={e => setFormData({...formData, role: e.target.value})}
                >
                    <option value="admin">Admin (Quản trị viên)</option>
                    {roles.map(r => (
                        <option key={r.code} value={r.code}>{r.name}</option>
                    ))}
                    {/* Thêm option Manager nếu cần quản lý vùng */}
                    {roles.map(r => (
                        <option key={`manager_${r.code}`} value={`manager,${r.code}`}>Quản lý - {r.name}</option>
                    ))}
                </select>
                <p className="text-[10px] text-slate-400 mt-1 italic">
                    * Chọn khu vực để phân quyền cho nhân viên đó.
                </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Tên đăng nhập</label>
                    <input
                        className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                        value={formData.username}
                        onChange={e => setFormData({...formData, username: e.target.value})}
                    />
                </div>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Mật khẩu</label>
                    <input
                        type="text"
                        className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                        value={formData.password}
                        onChange={e => setFormData({...formData, password: e.target.value})}
                    />
                </div>
            </div>

            <div className="pt-2">
                <button
                    onClick={handleSave}
                    className="w-full bg-blue-600 text-white py-3 rounded-xl font-bold shadow-lg shadow-blue-500/30 hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
                >
                    <Save size={18} />
                    {editingUser ? 'Cập Nhật Nhân Sự' : 'Thêm Nhân Sự Mới'}
                </button>
            </div>
        </div>
      </div>

      {/* CỘT PHẢI: DANH SÁCH NHÂN SỰ */}
      <div className="lg:col-span-2 space-y-4">
        {/* THANH CÔNG CỤ & BỘ LỌC */}
        <div className="bg-white p-3 rounded-xl border border-slate-200 flex justify-between items-center shadow-sm">
            <div className="flex items-center gap-3">
                <Filter size={18} className="text-slate-500"/>
                <span className="text-sm font-bold text-slate-600 hidden sm:inline">Lọc theo khu vực:</span>
                <select
                    className="border-none bg-transparent font-bold text-blue-600 focus:ring-0 cursor-pointer text-sm outline-none"
                    value={filterRole}
                    onChange={e => setFilterRole(e.target.value)}
                >
                    <option value="">-- Tất cả nhân viên --</option>
                    <option value="admin">Quản trị viên (Admin)</option>
                    {roles.map(r => <option key={r.code} value={r.code}>{r.name}</option>)}
                </select>
            </div>

            <button
                onClick={() => setShowPass(!showPass)}
                className="flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-blue-600 bg-slate-100 hover:bg-blue-50 px-3 py-1.5 rounded transition-colors"
            >
                {showPass ? <EyeOff size={14}/> : <Eye size={14}/>}
                {showPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            </button>
        </div>

        {/* BẢNG DANH SÁCH */}
        <div className="bg-white rounded-xl shadow border border-slate-200 overflow-hidden">
            <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-xs border-b border-slate-100">
                    <tr>
                        <th className="p-4">Nhân viên</th>
                        <th className="p-4">Khu vực / Vai trò</th>
                        <th className="p-4 hidden sm:table-cell">Tài khoản</th>
                        <th className="p-4 text-right">Thao tác</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                    {filteredUsers.length === 0 ? (
                        <tr><td colSpan="4" className="p-6 text-center text-slate-400">Không tìm thấy nhân viên nào.</td></tr>
                    ) : (
                        filteredUsers.map(u => (
                            <tr key={u.id} className="hover:bg-slate-50 transition-colors group">
                                <td className="p-4">
                                    <div className="font-bold text-slate-700 text-base">{u.name}</div>
                                    <div className="text-xs text-slate-400 font-mono sm:hidden mt-1">@{u.username}</div>
                                </td>
                                <td className="p-4">
                                    <div className="flex flex-wrap gap-1">
                                        {u.role.split(',').map(r => {
                                            const roleName = roles.find(item => item.code === r.trim())?.name || SERVICE_APP_ROLES[r.trim()] || r;
                                            const isAdmin = r.includes('admin');
                                            const isManager = r.includes('manager');

                                            return (
                                                <span key={r} className={`px-2.5 py-1 rounded-md text-xs font-bold border ${
                                                    isAdmin
                                                        ? 'bg-purple-50 text-purple-600 border-purple-100'
                                                        : (isManager
                                                            ? 'bg-orange-50 text-orange-600 border-orange-100'
                                                            : 'bg-blue-50 text-blue-600 border-blue-100')
                                                }`}>
                                                    {isAdmin ? 'Quản Trị Viên' : roleName}
                                                </span>
                                            );
                                        })}
                                    </div>
                                </td>
                                <td className="p-4 hidden sm:table-cell">
                                    <div className="flex flex-col">
                                        <span className="font-mono text-slate-600 font-bold">@{u.username}</span>
                                        <span className="text-xs text-slate-400 font-mono mt-0.5">
                                            {showPass ? u.password : '••••••'}
                                        </span>
                                    </div>
                                </td>
                                <td className="p-4 text-right">
                                    <div className="flex justify-end gap-2 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button
                                            onClick={() => setEditingUser(u)}
                                            className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                                            title="Sửa thông tin"
                                        >
                                            <Edit3 size={16}/>
                                        </button>
                                        <button
                                            onClick={() => handleDelete(u.id)}
                                            className="p-2 text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                                            title="Xóa nhân viên"
                                        >
                                            <Trash2 size={16}/>
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))
                    )}
                </tbody>
            </table>
        </div>
      </div>
    </div>
  );
};
const AdminTaskManager = ({ allTasks, roles, onRefresh, setNotify }) => {
  // State quản lý form thêm/sửa
  const [editing, setEditing] = useState({
      id: null,
      role: '',
      title: '',
      time_label: '',
      late_buffer: 15,
      require_input: false,
      require_image: false,
      repeat_type: 'daily', // daily, weekly, monthly
      repeat_on: ''         // lưu thứ (0-6) hoặc ngày (1-31)
  });

  // State bộ lọc khu vực bên phải (để dễ quản lý khi có nhiều khu vực)
  const [filterRole, setFilterRole] = useState('');

  // Tự động chọn khu vực đầu tiên khi mở form nếu chưa chọn
  useEffect(() => {
    if(roles.length > 0 && !editing.role && !editing.id) {
        setEditing(prev => ({...prev, role: roles[0].code}));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roles]);

  // Xử lý lưu công việc
  const handleSave = async () => {
    if(!editing.title) return setNotify("Chưa nhập tên việc", "error");

    // Chuẩn bị dữ liệu gửi đi
    const payload = {
        role: editing.role,
        title: editing.title,
        time_label: editing.time_label,
        late_buffer: editing.late_buffer,
        require_input: editing.require_input,
        require_image: false, // không còn chụp ảnh trong web (ảnh gửi qua Zalo)
        repeat_type: editing.repeat_type,
        // Nếu là daily thì repeat_on là null, ngược lại thì lấy giá trị số
        repeat_on: editing.repeat_type === 'daily' ? null : parseInt(editing.repeat_on || 0)
    };

    try {
        if (editing.id) {
            // Cập nhật
            const { error } = await supabase.from('task_definitions').update(payload).eq('id', editing.id);
            if (error) throw error;
            setNotify("Đã cập nhật công việc");
        } else {
            // Thêm mới
            const { error } = await supabase.from('task_definitions').insert(payload);
            if (error) throw error;
            setNotify("Đã thêm công việc mới");
        }

        onRefresh(); // Tải lại danh sách
        // Reset form về mặc định (giữ lại khu vực đang chọn để nhập tiếp cho nhanh)
        setEditing({
            ...editing,
            id: null,
            title: '',
            time_label: '',
            repeat_type: 'daily',
            repeat_on: ''
        });
    } catch (err) {
        setNotify("Lỗi lưu dữ liệu: " + err.message, "error");
    }
  };

  // Xử lý xóa công việc
  const handleDelete = async (id) => {
    if(window.confirm("Bạn chắc chắn muốn xóa công việc này?")) {
        const { error } = await supabase.from('task_definitions').delete().eq('id', id);
        if (error) setNotify("Lỗi xóa: " + error.message, "error");
        else {
            setNotify("Đã xóa công việc");
            onRefresh();
        }
    }
  };

  // Hàm hỗ trợ hiển thị tên ngày/thứ
  const getRepeatLabel = (type, val) => {
      if (type === 'daily') return '';
      if (type === 'weekly') {
          const days = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
          return <span className="text-purple-600 font-bold text-xs ml-2 bg-purple-50 px-2 py-0.5 rounded">Lặp: {days[val]}</span>;
      }
      if (type === 'monthly') {
          return <span className="text-orange-600 font-bold text-xs ml-2 bg-orange-50 px-2 py-0.5 rounded">Ngày {val} hàng tháng</span>;
      }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* CỘT TRÁI: FORM THÊM/SỬA */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 h-fit sticky top-4 shadow-sm">
        <div className="flex justify-between items-center mb-4">
             <h3 className="font-bold text-lg text-slate-800">{editing.id ? 'Sửa Công Việc' : 'Thêm Việc Mới'}</h3>
             {editing.id && <button onClick={() => setEditing({ ...editing, id: null, title: '' })} className="text-xs text-red-500 font-bold hover:underline">Hủy sửa</button>}
        </div>

        <div className="space-y-4">
            {/* Chọn Khu Vực */}
            <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Khu vực / Bộ phận</label>
                <select
                    className="w-full border border-slate-300 rounded-lg p-2.5 text-sm font-semibold focus:ring-2 focus:ring-blue-500 outline-none"
                    value={editing.role}
                    onChange={e => setEditing({...editing, role: e.target.value})}
                >
                    {roles.map(r => <option key={r.code} value={r.code}>{r.name}</option>)}
                </select>
            </div>

            {/* Tên việc & Giờ */}
            <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Tên công việc</label>
                    <input
                        className="w-full border border-slate-300 rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        placeholder="Ví dụ: Kiểm tra tủ lạnh..."
                        value={editing.title}
                        onChange={e => setEditing({...editing, title: e.target.value})}
                    />
                </div>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Giờ Deadline</label>
                    <input
                        type="time"
                        className="w-full border border-slate-300 rounded-lg p-2.5 text-sm font-bold text-slate-700 outline-none"
                        value={editing.time_label}
                        onChange={e => setEditing({...editing, time_label: e.target.value})}
                    />
                </div>
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Trễ cho phép (phút)</label>
                    <input
                        type="number"
                        className="w-full border border-slate-300 rounded-lg p-2.5 text-sm outline-none"
                        value={editing.late_buffer}
                        onChange={e => setEditing({...editing, late_buffer: e.target.value})}
                    />
                </div>
            </div>

            {/* CẤU HÌNH LẶP LẠI (MỚI) */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-100">
                <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Tần suất lặp lại</label>
                <div className="flex gap-2">
                    <select
                        className="flex-1 border rounded p-2 text-sm outline-none"
                        value={editing.repeat_type}
                        onChange={e => setEditing({...editing, repeat_type: e.target.value})}
                    >
                        <option value="daily">Hàng ngày</option>
                        <option value="weekly">Hàng tuần</option>
                        <option value="monthly">Hàng tháng</option>
                    </select>

                    {/* Chọn Thứ (Nếu là Weekly) */}
                    {editing.repeat_type === 'weekly' && (
                        <select
                            className="flex-1 border rounded p-2 text-sm outline-none font-bold text-purple-600"
                            value={editing.repeat_on || 1}
                            onChange={e => setEditing({...editing, repeat_on: e.target.value})}
                        >
                            <option value="1">Thứ 2</option>
                            <option value="2">Thứ 3</option>
                            <option value="3">Thứ 4</option>
                            <option value="4">Thứ 5</option>
                            <option value="5">Thứ 6</option>
                            <option value="6">Thứ 7</option>
                            <option value="0">Chủ nhật</option>
                        </select>
                    )}

                    {/* Chọn Ngày (Nếu là Monthly) */}
                    {editing.repeat_type === 'monthly' && (
                         <div className="flex items-center gap-1 w-24">
                            <span className="text-sm font-bold text-slate-500">Ngày</span>
                            <input
                                type="number" min="1" max="31"
                                className="w-full border rounded p-2 text-sm font-bold text-orange-600 outline-none"
                                value={editing.repeat_on || 1}
                                onChange={e => setEditing({...editing, repeat_on: e.target.value})}
                            />
                        </div>
                    )}
                </div>
            </div>

            {/* Tùy chọn yêu cầu */}
            <div className="flex gap-4 pt-2">
                <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input type="checkbox" className="w-4 h-4" checked={editing.require_input} onChange={e => setEditing({...editing, require_input: e.target.checked})}/>
                    <span className="text-sm font-medium text-slate-700">Yêu cầu nhập số</span>
                </label>
            </div>

            {/* Nút Action */}
            <div className="flex gap-2 mt-4 pt-4 border-t border-slate-100">
                 {editing.id && (
                     <button onClick={() => setEditing({ ...editing, id: null, title: '' })} className="flex-1 bg-slate-100 text-slate-600 py-3 rounded-xl font-bold hover:bg-slate-200 transition-colors">
                        Hủy Bỏ
                     </button>
                 )}
                 <button onClick={handleSave} className="flex-1 bg-blue-600 text-white py-3 rounded-xl font-bold shadow-lg shadow-blue-500/30 hover:bg-blue-700 transition-colors">
                    {editing.id ? 'Cập Nhật' : 'Thêm Mới'}
                 </button>
            </div>
        </div>
      </div>

      {/* CỘT PHẢI: DANH SÁCH CÔNG VIỆC */}
      <div className="lg:col-span-2 space-y-4">
         {/* Filter Khu Vực */}
         <div className="bg-white p-3 rounded-xl border border-slate-200 flex items-center gap-3 shadow-sm">
            <Filter size={18} className="text-slate-500"/>
            <span className="text-sm font-bold text-slate-600">Lọc theo khu vực:</span>
            <select
                value={filterRole}
                onChange={e => setFilterRole(e.target.value)}
                className="border-none bg-transparent font-bold text-blue-600 focus:ring-0 cursor-pointer text-sm outline-none"
            >
                <option value="">-- Hiển thị tất cả --</option>
                {roles.map(r => <option key={r.code} value={r.code}>{r.name}</option>)}
            </select>
         </div>

         {/* Danh sách */}
         <div className="space-y-6">
            {roles
                .filter(role => !filterRole || role.code === filterRole) // Logic lọc khu vực
                .map(role => {
                    // Lấy task của role này
                    const tasks = allTasks.filter(t => t.role === role.code);
                    if(tasks.length === 0 && filterRole) return <div key={role.id} className="text-center text-slate-400 py-4">Chưa có công việc nào.</div>;
                    if(tasks.length === 0) return null;

                    return (
                        <div key={role.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                            <div className="bg-slate-50 px-4 py-3 font-bold text-slate-700 flex justify-between items-center border-b border-slate-100">
                                <span className="flex items-center gap-2"><Briefcase size={16} className="text-slate-400"/> {role.name}</span>
                                <span className="text-xs font-normal bg-white px-2 py-1 rounded border text-slate-500">{tasks.length} đầu việc</span>
                            </div>
                            <div className="divide-y divide-slate-50">
                                {tasks.map(t => (
                                    <div key={t.id} className="p-4 flex justify-between items-center hover:bg-slate-50 group transition-colors">
                                        <div className="flex-1 pr-4">
                                            <div className="flex items-center gap-2 mb-1">
                                                <span className="font-bold text-slate-800 text-sm">{t.title}</span>
                                                {getRepeatLabel(t.repeat_type, t.repeat_on)}
                                            </div>
                                            <div className="flex gap-2 text-xs text-slate-500">
                                                <span className="bg-slate-100 px-1.5 py-0.5 rounded flex items-center gap-1"><Clock size={10}/> {t.time_label}</span>
                                                {t.require_input && <span className="text-emerald-500 flex items-center gap-1"><ListTodo size={10}/> Số liệu</span>}
                                            </div>
                                        </div>
                                        <div className="flex gap-1 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                                            <button onClick={() => setEditing(t)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Sửa">
                                                <Edit3 size={18}/>
                                            </button>
                                            <button onClick={() => handleDelete(t.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Xóa">
                                                <Trash2 size={18}/>
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )
            })}
         </div>
      </div>
    </div>
  );
};

const AdminRoleManager = ({ roles, onRefresh, setNotify }) => {
   const [newRole, setNewRole] = useState({ code: '', name: '' });
   const handleAdd = async () => {
      if(!newRole.code || !newRole.name) return setNotify("Nhập đủ mã và tên", "error");
      const { error } = await supabase.from('job_roles').insert(newRole);
      if(error) setNotify("Lỗi: " + error.message, "error");
      else { setNotify("Đã thêm khu vực"); onRefresh(); setNewRole({ code: '', name: '' }); }
   };
   return (
      <div className="bg-white p-4 rounded-xl border border-slate-200">
         <h3 className="font-bold text-slate-700 mb-4">Thêm Khu Vực Mới</h3>
         <div className="flex flex-col sm:flex-row gap-3 mb-6">
            <input className="border rounded p-2 flex-1 min-w-0" placeholder="Mã (vd: bep_chinh)" value={newRole.code} onChange={e => setNewRole({...newRole, code: e.target.value})}/>
            <input className="border rounded p-2 flex-1 min-w-0" placeholder="Tên hiển thị (vd: Bếp Chính)" value={newRole.name} onChange={e => setNewRole({...newRole, name: e.target.value})}/>
            <button onClick={handleAdd} className="bg-emerald-600 text-white px-4 py-2 rounded font-bold">Thêm</button>
         </div>
         <div className="space-y-2">
            {roles.map(r => (
               <div key={r.code} className="flex justify-between p-3 bg-slate-50 rounded border">{r.name} <span className="text-slate-400 text-sm font-mono">{r.code}</span></div>
            ))}
         </div>
      </div>
   )
};

const AdminUserManager = ({ users, roles, onRefresh, setNotify }) => {
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState({
    username: '',
    password: '',
    name: '',
    role: [],
    hourly_wage: '',
    managed_roles: [],  // ← THÊM
    managed_users: []   // ← THÊM
  });
  const [showPass, setShowPass] = useState(false);
  const [formOpen, setFormOpen] = useState(false); // khung Thêm / Sửa nhân viên
  const openForm = (u) => { setEditingUser(u); setFormOpen(true); };
  const closeForm = () => { setFormOpen(false); setEditingUser(null); };

  useEffect(() => {
     if (!formOpen) return;
     if(editingUser) {
        const roleArray = splitRoles(editingUser.role);
        const managedRoleArray = editingUser.managed_roles
          ? editingUser.managed_roles.split(',').map(r => r.trim()).filter(r => r)
          : [];
        const managedUserArray = editingUser.managed_users
          ? editingUser.managed_users.split(',').map(id => id.trim()).filter(id => id)
          : [];

        setFormData({
            username: editingUser.username,
            password: editingUser.password,
            name: editingUser.name,
            role: roleArray,
            hourly_wage: editingUser.hourly_wage ?? '',
            managed_roles: managedRoleArray,
            managed_users: managedUserArray
        });
     } else {
        setFormData({
          username: '',
          password: '',
          name: '',
          role: [],
          hourly_wage: '',
          managed_roles: [],
          managed_users: []
        });
     }
  }, [editingUser, formOpen]);

  // Esc để đóng khung
  useEffect(() => {
    if (!formOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') closeForm(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [formOpen]);

  const handleRoleChange = (roleCode) => {
      setFormData(prev => {
          if (prev.role.includes(roleCode)) {
              return { ...prev, role: prev.role.filter(r => r !== roleCode) };
          } else {
              return { ...prev, role: [...prev.role, roleCode] };
          }
      });
  };

  // ===== THÊM 2 HANDLER MỚI =====
  const handleManagedRoleChange = (roleCode) => {
      setFormData(prev => {
          if (prev.managed_roles.includes(roleCode)) {
              return { ...prev, managed_roles: prev.managed_roles.filter(r => r !== roleCode) };
          } else {
              return { ...prev, managed_roles: [...prev.managed_roles, roleCode] };
          }
      });
  };

  const handleManagedUserChange = (userId) => {
      setFormData(prev => {
          if (prev.managed_users.includes(userId)) {
              return { ...prev, managed_users: prev.managed_users.filter(id => id !== userId) };
          } else {
              return { ...prev, managed_users: [...prev.managed_users, userId] };
          }
      });
  };

  const handleSubmit = async () => {
    if(!formData.username || !formData.password || !formData.name)
      return setNotify("Thiếu thông tin!", "error");
    if(formData.role.length === 0)
      return setNotify("Chọn ít nhất 1 role", "error");

    const roleString = formData.role.join(',');
    const managedRolesString = formData.managed_roles.join(',');
    const managedUsersString = formData.managed_users.join(',');

    const wage = String(formData.hourly_wage).replace(/\D/g, '');
    const payload = {
      password: formData.password,
      name: formData.name,
      role: roleString,
      hourly_wage: wage ? parseInt(wage, 10) : null,
      managed_roles: managedRolesString,
      managed_users: managedUsersString
    };

    if (editingUser) {
        const { error } = await supabase.from('app_users').update(payload).eq('id', editingUser.id);
        if(error) setNotify("Lỗi cập nhật: " + error.message, "error");
        else { setNotify("Đã cập nhật nhân viên"); closeForm(); onRefresh(); }
    } else {
        const { error } = await supabase.from('app_users').insert({
          username: formData.username,
          ...payload
        });
        if(error) setNotify("Lỗi thêm: " + error.message, "error");
        else { setNotify("Đã thêm nhân viên"); closeForm(); onRefresh(); }
    }
  };

  const handleDelete = async (id) => {
    if(window.confirm("Xóa nhân viên này?")) {
        await supabase.from('app_users').delete().eq('id', id);
        onRefresh();
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
         <p className="text-sm text-slate-500">{users.length} tài khoản</p>
         <button onClick={() => openForm(null)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow">
             <Plus size={18}/> Thêm nhân viên
         </button>
      </div>

      {formOpen && (
      <div className="fixed inset-0 z-[100] bg-black/50 flex items-end sm:items-center justify-center sm:p-4" onMouseDown={closeForm}>
      <div onMouseDown={e => e.stopPropagation()} className={`w-full sm:max-w-3xl max-h-[92vh] overflow-y-auto p-5 rounded-t-2xl sm:rounded-2xl shadow-2xl ${editingUser ? 'bg-orange-50' : 'bg-white'}`}>
         <div className="flex items-center justify-between mb-4">
           <h3 className="font-bold text-lg text-slate-700">{editingUser ? `Sửa: ${editingUser.name}` : 'Thêm Nhân Viên Mới'}</h3>
           <button onClick={closeForm} className="p-2 -mr-2 rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-600" title="Đóng"><X size={20}/></button>
         </div>

         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
             {/* CỘT TRÁI: Username, Password, Name */}
             <div>
                 <input
                   className="w-full border rounded p-2 text-sm mb-3"
                   placeholder="Tên đăng nhập"
                   disabled={!!editingUser}
                   value={formData.username}
                   onChange={e => setFormData({...formData, username: e.target.value})}
                 />
                 <input
                   className="w-full border rounded p-2 text-sm mb-3"
                   placeholder="Mật khẩu"
                   value={formData.password}
                   onChange={e => setFormData({...formData, password: e.target.value})}
                 />
                 <input
                   className="w-full border rounded p-2 text-sm mb-3"
                   placeholder="Họ và Tên"
                   value={formData.name}
                   onChange={e => setFormData({...formData, name: e.target.value})}
                 />
                 <label className="block text-xs font-bold text-slate-500 mb-1">Lương / giờ (đồng)</label>
                 <div className="relative">
                   <input
                     className="w-full border rounded p-2 pr-14 text-sm"
                     inputMode="numeric"
                     placeholder="Ví dụ: 25.000"
                     value={formData.hourly_wage === '' || formData.hourly_wage === null ? '' : Number(String(formData.hourly_wage).replace(/\D/g, '') || 0).toLocaleString('vi-VN')}
                     onChange={e => setFormData({...formData, hourly_wage: e.target.value.replace(/\D/g, '')})}
                   />
                   <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">đ/giờ</span>
                 </div>
             </div>

             {/* CỘT PHẢI: Role selection */}
             <div className="border rounded p-3 bg-white h-40 overflow-y-auto">
                 <label className="text-xs font-bold text-slate-500 mb-2 block">Chọn Khu Vực / Chức Vụ (Đa chọn):</label>
                 <div className="space-y-2">
                     <label className="flex items-center gap-2 text-sm font-bold text-purple-600">
                         <input type="checkbox" checked={formData.role.includes('admin')} onChange={() => handleRoleChange('admin')}/> Admin
                     </label>
                     <label className="flex items-center gap-2 text-sm font-bold text-orange-600">
                         <input type="checkbox" checked={formData.role.includes('manager')} onChange={() => handleRoleChange('manager')}/> Manager
                     </label>
                     {Object.entries(SERVICE_APP_ROLES).map(([code, label]) => (
                         <label key={code} className="flex items-center gap-2 text-sm font-bold text-blue-600">
                             <input type="checkbox" checked={formData.role.includes(code)} onChange={() => handleRoleChange(code)}/> {label}
                             <span className="text-[10px] font-normal text-slate-400">(hiện tab app)</span>
                         </label>
                     ))}
                     <div className="border-t my-1"></div>
                     {roles.map(r => (
                         <label key={r.code} className="flex items-center gap-2 text-sm">
                             <input type="checkbox" checked={formData.role.includes(r.code)} onChange={() => handleRoleChange(r.code)}/> {r.name}
                         </label>
                     ))}
                 </div>
             </div>
         </div>

         {/* ===== PHẦN MỚI: HIỂN THỊ KHI CHỌN MANAGER ===== */}
         {formData.role.includes('manager') && (
           <div className="mt-4 p-4 bg-orange-50 rounded-lg border border-orange-200 animate-in fade-in slide-in-from-top duration-300">
             <h4 className="font-bold text-orange-700 mb-3 flex items-center gap-2">
               <UserCog size={18}/> Cấu hình quyền quản lý (Manager)
             </h4>

             <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
               {/* Chọn Khu vực được quản lý */}
               <div className="border rounded-lg p-3 bg-white max-h-48 overflow-y-auto">
                 <label className="text-xs font-bold text-slate-700 mb-2 block uppercase flex items-center gap-1">
                   <Briefcase size={14}/> Khu vực được quản lý:
                 </label>
                 {roles.length === 0 ? (
                   <p className="text-xs text-slate-400 italic">Chưa có khu vực nào</p>
                 ) : (
                   <div className="space-y-2">
                     {roles.map(r => (
                       <label key={r.code} className={`flex items-center gap-2 text-sm p-2 rounded transition-colors cursor-pointer ${formData.managed_roles.includes(r.code) ? 'bg-blue-50 border border-blue-200' : 'hover:bg-slate-50'}`}>
                         <input
                           type="checkbox"
                           className="w-4 h-4"
                           checked={formData.managed_roles.includes(r.code)}
                           onChange={() => handleManagedRoleChange(r.code)}
                         />
                         <span className={formData.managed_roles.includes(r.code) ? 'font-bold text-blue-700' : 'text-slate-700'}>{r.name}</span>
                       </label>
                     ))}
                   </div>
                 )}
               </div>

               {/* Chọn Nhân viên được quản lý */}
               <div className="border rounded-lg p-3 bg-white max-h-48 overflow-y-auto">
                 <label className="text-xs font-bold text-slate-700 mb-2 block uppercase flex items-center gap-1">
                   <Users size={14}/> Nhân viên được quản lý:
                 </label>
                 {users.filter(u => u.role !== 'admin' && !u.role.includes('manager') && !isServiceAppRole(u.role)).length === 0 ? (
                   <p className="text-xs text-slate-400 italic">Chưa có nhân viên nào</p>
                 ) : (
                   <div className="space-y-2">
                     {users
                       .filter(u => u.role !== 'admin' && !u.role.includes('manager') && !isServiceAppRole(u.role))
                       .map(u => (
                         <label key={u.id} className={`flex items-center gap-2 text-sm p-2 rounded transition-colors cursor-pointer ${formData.managed_users.includes(u.id) ? 'bg-emerald-50 border border-emerald-200' : 'hover:bg-slate-50'}`}>
                           <input
                             type="checkbox"
                             className="w-4 h-4"
                             checked={formData.managed_users.includes(u.id)}
                             onChange={() => handleManagedUserChange(u.id)}
                           />
                           <div>
                             <div className={formData.managed_users.includes(u.id) ? 'font-bold text-emerald-700' : 'text-slate-700'}>{u.name}</div>
                             <div className="text-[10px] text-slate-400">@{u.username} • {roleText(u.role, roles)}</div>
                           </div>
                         </label>
                     ))}
                   </div>
                 )}
               </div>
             </div>

             <div className="mt-3 p-3 bg-white rounded border border-orange-100">
               <p className="text-xs text-orange-700 flex items-start gap-2">
                 <AlertCircle size={14} className="mt-0.5 flex-shrink-0"/>
                 <span><strong>Lưu ý:</strong> Manager chỉ xem và chỉnh sửa được nhân viên/khu vực đã chọn ở đây. Nếu không chọn gì, Manager sẽ không thấy dữ liệu nào.</span>
               </p>
             </div>
           </div>
         )}

         {/* Buttons */}
         <div className="flex gap-3 mt-4 justify-end">
             <button onClick={closeForm} className="px-4 py-2 text-slate-500 font-bold hover:bg-slate-200 rounded">Hủy</button>
             <button onClick={handleSubmit} className={`px-6 py-2 text-white font-bold rounded shadow-lg ${editingUser ? 'bg-orange-600 hover:bg-orange-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
                 {editingUser ? 'Lưu Thay Đổi' : 'Thêm Mới'}
             </button>
         </div>
      </div>
      </div>
      )}

      {/* BẢNG HIỂN THỊ USERS (Giữ nguyên code cũ, chỉ thêm hiển thị managed info) */}
      <div className="bg-white rounded-xl shadow border border-slate-200 overflow-hidden">
         <div className="p-2 border-b flex justify-end">
             <button onClick={() => setShowPass(!showPass)} className="text-xs flex items-center gap-1 text-slate-500 hover:text-blue-600 font-bold px-3 py-1 rounded hover:bg-slate-100">
                {showPass ? <EyeOff size={14}/> : <Eye size={14}/>} {showPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
             </button>
         </div>
         <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-500 font-bold uppercase text-xs border-b">
               <tr>
                  <th className="p-4">Nhân viên</th>
                  <th className="p-4">Khu vực (Role)</th>
                  <th className="p-4">Username</th>
                  <th className="p-4 text-blue-600">Mật khẩu</th>
                  <th className="p-4 text-right">Lương/giờ</th>
                  <th className="p-4">Quyền quản lý</th>
                  <th className="p-4 text-right">Thao tác</th>
               </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
               {users.map(u => (
                  <tr key={u.id} className="hover:bg-slate-50">
                     <td className="p-4 font-bold text-slate-700">{u.name}</td>
                     <td className="p-4">
                         <div className="flex flex-wrap gap-1">
                             {splitRoles(u.role).map(r => (
                                <span key={r} className={`px-2 py-1 rounded text-xs font-bold ${isAppCode(r) ? 'bg-blue-100 text-blue-600' : 'uppercase ' + (r.includes('admin') ? 'bg-purple-100 text-purple-600' : (r.includes('manager') ? 'bg-orange-100 text-orange-600' : 'bg-slate-100 text-slate-500'))}`}>
                                    {SERVICE_APP_ROLES[r] || roles.find(x => x.code === r)?.name || r}
                                </span>
                             ))}
                         </div>
                     </td>
                     <td className="p-4 font-mono text-slate-500">{u.username}</td>
                     <td className="p-4 font-mono text-slate-600">{showPass ? u.password : '••••••'}</td>
                     <td className="p-4 text-right font-bold whitespace-nowrap">{u.hourly_wage ? `${u.hourly_wage.toLocaleString('vi-VN')}đ` : <span className="text-slate-300 font-normal text-xs">Chưa nhập</span>}</td>
                     <td className="p-4">
                        {u.role.includes('manager') && (
                          <div className="text-[10px] text-slate-500 space-y-1">
                            {u.managed_roles && (
                              <div className="flex items-start gap-1">
                                <Briefcase size={10} className="mt-0.5"/>
                                <span>{u.managed_roles.split(',').length} khu vực</span>
                              </div>
                            )}
                            {u.managed_users && (
                              <div className="flex items-start gap-1">
                                <Users size={10} className="mt-0.5"/>
                                <span>{u.managed_users.split(',').filter(id => id).length} nhân viên</span>
                              </div>
                            )}
                            {!u.managed_roles && !u.managed_users && (
                              <span className="text-orange-500 italic">Chưa cấu hình</span>
                            )}
                          </div>
                        )}
                     </td>
                     <td className="p-4 text-right flex justify-end gap-2">
                        <button onClick={() => openForm(u)} className="p-2 text-blue-600 hover:bg-blue-50 rounded"><Edit3 size={18}/></button>
                        <button onClick={() => handleDelete(u.id)} className="p-2 text-red-600 hover:bg-red-50 rounded"><Trash2 size={18}/></button>
                     </td>
                  </tr>
               ))}
            </tbody>
         </table>
      </div>
    </div>
  );
};