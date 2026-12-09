import React, { useState } from 'react';
import { Calendar } from 'lucide-react';

// Ô chọn ngày / tháng luôn hiện kiểu Việt Nam (dd/mm/yyyy, mm/yyyy),
// không phụ thuộc ngôn ngữ của trình duyệt (trình duyệt tiếng Anh hiện mm/dd/yyyy).
// Ô chọn ngày thật của trình duyệt nằm trong suốt đè lên trên để bấm vẫn mở lịch.
export default function VNDateInput({ type = 'date', value, defaultValue, onChange, className = '', ...rest }) {
  const [inner, setInner] = useState(defaultValue || '');
  const v = value !== undefined && value !== null ? value : inner;
  const text = !v
    ? (type === 'month' ? 'mm/yyyy' : 'dd/mm/yyyy')
    : type === 'month'
      ? `${v.slice(5, 7)}/${v.slice(0, 4)}`
      : `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}`;
  return (
    <label className={`relative inline-flex items-center justify-between gap-2 cursor-pointer ${className}`}>
      <span className={`whitespace-nowrap ${v ? '' : 'text-slate-400'}`}>{text}</span>
      <Calendar size={16} className="shrink-0 text-slate-400" />
      <input
        type={type}
        value={v}
        onChange={(e) => { if (value === undefined) setInner(e.target.value); if (onChange) onChange(e); }}
        onClick={(e) => { try { e.currentTarget.showPicker(); } catch (err) { /* trình duyệt cũ: tự mở khi chạm */ } }}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        {...rest}
      />
    </label>
  );
}
