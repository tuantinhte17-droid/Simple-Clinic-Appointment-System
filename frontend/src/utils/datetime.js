// Tiện ích ngày giờ dùng chung (theo giờ địa phương của trình duyệt)

export const MORNING_SLOTS = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30'];
export const AFTERNOON_SLOTS = ['14:00', '14:30', '15:00', '15:30', '16:00', '16:30'];
export const ALL_SLOTS = [...MORNING_SLOTS, ...AFTERNOON_SLOTS];

const pad = (n) => String(n).padStart(2, '0');

/** Ngày hôm nay dạng YYYY-MM-DD theo giờ địa phương (toISOString() trả về UTC nên sai trước 7h sáng ở VN). */
export const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Ngày đầu tiên (hôm nay hoặc ngày mai) còn khung giờ trong tương lai. */
export const firstBookableDate = () => {
  const today = localToday();
  if (ALL_SLOTS.some((s) => !isSlotPast(today, s))) return today;
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Ghép "YYYY-MM-DD" + "HH:MM" thành Date theo giờ địa phương. */
export const toLocalDateTime = (dateStr, timeStr) => {
  if (!dateStr || !timeStr) return null;
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [h, mi] = timeStr.split(':').map(Number);
  if ([y, mo, d, h, mi].some(Number.isNaN)) return null;
  return new Date(y, mo - 1, d, h, mi, 0, 0);
};

/** true nếu khung giờ đã qua so với hiện tại. */
export const isSlotPast = (dateStr, timeStr) => {
  const dt = toLocalDateTime(dateStr, timeStr);
  return !dt || dt <= new Date();
};

/** Khung giờ tương lai đầu tiên trong ngày, nếu không có thì trả về khung đầu tiên. */
export const getDefaultTime = (dateStr) => ALL_SLOTS.find((s) => !isSlotPast(dateStr, s)) || ALL_SLOTS[0];

export const formatDateVN = (dateStr) => {
  if (!dateStr) return '';
  const parts = String(dateStr).split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : dateStr;
};

export const formatVND = (amount) =>
  `${Number(amount || 0).toLocaleString('vi-VN')} đ`;
