import React, { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { createSocket } from '../services/socket';
import AppointmentCard from '../components/AppointmentCard';
import PaymentModal from '../components/PaymentModal';
import Loading from '../components/Loading';
import {
  MORNING_SLOTS,
  AFTERNOON_SLOTS,
  ALL_SLOTS,
  isSlotPast,
  localToday,
  formatDateVN,
  formatVND
} from '../utils/datetime';

const MyAppointments = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cancellingId, setCancellingId] = useState(null);
  const [actionMessage, setActionMessage] = useState({ type: '', text: '' });
  const [activeTab, setActiveTab] = useState('ALL');

  // --- Edit modal state ---
  const [editingAppt, setEditingAppt] = useState(null); // appointment object being edited
  const [doctors, setDoctors] = useState([]);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editDoctorId, setEditDoctorId] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState('');
  const [toast, setToast] = useState(
    () => location.state?.toast || null
  );

  // --- Đặt cọc (SePay QR) ---
  // Lưu id thay vì object để modal luôn đọc status mới nhất từ danh sách
  const [payingId, setPayingId] = useState(location.state?.payAppointmentId || null);
  const payingAppt = payingId ? appointments.find((a) => a.id === payingId) : null;

  // Xoá state điều hướng (toast / payAppointmentId) để F5 không hiện lại
  useEffect(() => {
    if (location.state) {
      navigate(location.pathname, { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadAppointments = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    if (!silent) setError('');
    try {
      const data = await api.getMyAppointments();
      setAppointments(data || []);
    } catch (err) {
      if (!silent) setError(err.message || 'Không thể tải danh sách lịch hẹn của bạn.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  const refreshSilently = useCallback(() => loadAppointments(true), [loadAppointments]);

  useEffect(() => {
    loadAppointments();

    const socket = createSocket();
    if (!socket) return undefined;

    // Bác sĩ xác nhận / huỷ / hoàn thành ca khám
    socket.on('appointment_updated', (data) => {
      setAppointments((prevList) =>
        prevList.map((item) =>
          item.id === data.appointment_id
            ? {
                ...item,
                status: data.status,
                diagnosis: data.diagnosis ?? item.diagnosis,
                prescription: data.prescription ?? item.prescription
              }
            : item
        )
      );
    });

    // Webhook SePay báo đã nhận tiền đặt cọc -> lịch chuyển sang CONFIRMED
    socket.on('payment_success', (data) => {
      setAppointments((prevList) =>
        prevList.map((item) =>
          item.id === data.appointment_id ? { ...item, status: data.status || 'CONFIRMED' } : item
        )
      );
      setToast({
        type: 'success',
        text: `Đã nhận ${formatVND(data.amount)} đặt cọc cho lịch hẹn #${data.appointment_id}. Lịch hẹn đã được xác nhận!`
      });
    });

    // Socket lỗi/kết nối lại -> đồng bộ lại để không bỏ lỡ event
    socket.on('connect', refreshSilently);

    return () => {
      socket.disconnect();
    };
  }, [loadAppointments, refreshSilently]);

  // --- Cancel (soft) ---
  const handleCancelAppointment = async (id) => {
    const confirmCancel = window.confirm('Bạn có chắc chắn muốn hủy lịch hẹn khám này không?');
    if (!confirmCancel) return;

    setCancellingId(id);
    setActionMessage({ type: '', text: '' });

    try {
      // Backend trả 204 No Content (huỷ mềm — bản ghi vẫn giữ với status CANCELLED)
      await api.cancelAppointment(id);
      setActionMessage({ type: 'success', text: 'Đã hủy lịch hẹn.' });
      setAppointments((prev) => prev.map((a) => (a.id === id ? { ...a, status: 'CANCELLED' } : a)));
    } catch (err) {
      setActionMessage({
        type: 'danger',
        text: err.message || 'Hủy lịch hẹn không thành công.'
      });
    } finally {
      setCancellingId(null);
    }
  };

  // --- Open edit modal ---
  const handleOpenEdit = async (appt) => {
    setEditingAppt(appt);
    setEditDate(appt.date);
    setEditTime(appt.time);
    setEditDoctorId(String(appt.doctor_id));
    setEditReason(appt.reason || '');
    setEditError('');

    if (doctors.length === 0) {
      try {
        const list = await api.getDoctors();
        setDoctors(list || []);
      } catch {
        // ignore — doctor select will be empty
      }
    }
  };

  const handleCloseEdit = () => {
    setEditingAppt(null);
    setEditError('');
  };

  // When the date changes inside the modal, keep time only if it's still in the future
  const handleEditDateChange = (newDate) => {
    setEditDate(newDate);
    if (isSlotPast(newDate, editTime)) {
      const firstFuture = ALL_SLOTS.find((s) => !isSlotPast(newDate, s));
      if (firstFuture) setEditTime(firstFuture);
    }
  };

  // --- Submit edit ---
  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editDate || !editTime) {
      setEditError('Vui lòng chọn ngày và giờ khám.');
      return;
    }

    // Client-side past guard
    if (isSlotPast(editDate, editTime)) {
      setEditError('Khung giờ đã chọn đã qua. Vui lòng chọn ngày hoặc giờ trong tương lai.');
      return;
    }

    setEditSubmitting(true);
    setEditError('');

    try {
      const res = await api.updateAppointment(editingAppt.id, {
        doctor_id: parseInt(editDoctorId, 10),
        date: editDate,
        time: editTime,
        reason: editReason.trim()
      });

      const updated = res?.appointment;
      // Giữ lại các field backend không trả trong response PATCH (diagnosis, prescription)
      setAppointments((prev) =>
        prev.map((a) => (a.id === editingAppt.id ? { ...a, ...(updated || {}) } : a))
      );
      setActionMessage({ type: 'success', text: 'Đã đổi lịch hẹn.' });
      handleCloseEdit();
    } catch (err) {
      if (err.code === 'slot_blocked') {
        setEditError('Khung giờ này đang có người khác thao tác. Vui lòng thử lại sau vài giây.');
      } else if (err.status === 409 || err.code === 'appointment_conflict') {
        setEditError('Bác sĩ đã có lịch khám vào khung giờ này. Vui lòng chọn giờ hoặc ngày khác.');
      } else if (err.details?.datetime) {
        setEditError(`${err.details.datetime}`);
      } else {
        setEditError(err.message || 'Cập nhật lịch hẹn thất bại.');
      }
    } finally {
      setEditSubmitting(false);
    }
  };

  // --- Tabs ---
  const counts = {
    ALL: appointments.length,
    PENDING: appointments.filter((a) => a.status === 'PENDING').length,
    CONFIRMED: appointments.filter((a) => a.status === 'CONFIRMED').length,
    COMPLETED: appointments.filter((a) => a.status === 'COMPLETED').length,
    CANCELLED: appointments.filter((a) => a.status === 'CANCELLED').length
  };

  const filteredAppointments = activeTab === 'ALL'
    ? appointments
    : appointments.filter((a) => a.status === activeTab);

  const today = localToday();

  return (
    <div className="page-container">
    {toast && (
        <div className={`toast toast-${toast.type}`}>
          <span>{toast.text}</span>
          <button
            className= "toast-close"
            onClick={() => setToast(null)}
            title="Đóng"
          >
            ✕
          </button>
        </div>
      )}
      <div className="page-header flex-between">
        <div>
          <h1>Lịch hẹn của tôi</h1>
          <p>Theo dõi trạng thái, đặt cọc và đổi lịch khám.</p>
        </div>
        <Link to="/doctors" className="btn btn-primary">
          Đặt lịch mới
        </Link>
      </div>

      {actionMessage.text && (
        <div className={`alert alert-${actionMessage.type}`}>
          {actionMessage.text}
        </div>
      )}

      {loading && <Loading message="Đang tải danh sách lịch hẹn..." />}

      {error && !loading && (
        <div className="alert alert-danger">
          <p>{error}</p>
          <button className="btn btn-outline btn-sm" onClick={() => loadAppointments()} style={{ marginTop: '0.5rem' }}>
            Thử lại
          </button>
        </div>
      )}

      {!loading && !error && appointments.length === 0 && (
        <div className="empty-state">
          <h3>Chưa có lịch hẹn nào</h3>
          <p>Chọn một bác sĩ và khung giờ phù hợp để tạo phiếu khám đầu tiên.</p>
          <Link to="/doctors" className="btn btn-primary">
            Chọn bác sĩ
          </Link>
        </div>
      )}

      {!loading && !error && appointments.length > 0 && (
        <>
          {/* Bộ lọc trạng thái */}
          <div className="appointment-filter-tabs">
            <button
              type="button"
              className={`appointment-tab-btn ${activeTab === 'ALL' ? 'active' : ''}`}
              onClick={() => setActiveTab('ALL')}
            >
              Tất cả <span className="appointment-tab-count">{counts.ALL}</span>
            </button>
            <button
              type="button"
              className={`appointment-tab-btn ${activeTab === 'PENDING' ? 'active' : ''}`}
              onClick={() => setActiveTab('PENDING')}
            >
              Chờ xác nhận <span className="appointment-tab-count">{counts.PENDING}</span>
            </button>
            <button
              type="button"
              className={`appointment-tab-btn ${activeTab === 'CONFIRMED' ? 'active' : ''}`}
              onClick={() => setActiveTab('CONFIRMED')}
            >
              Đã xác nhận <span className="appointment-tab-count">{counts.CONFIRMED}</span>
            </button>
            <button
              type="button"
              className={`appointment-tab-btn ${activeTab === 'COMPLETED' ? 'active' : ''}`}
              onClick={() => setActiveTab('COMPLETED')}
            >
              Đã khám <span className="appointment-tab-count">{counts.COMPLETED}</span>
            </button>
            <button
              type="button"
              className={`appointment-tab-btn ${activeTab === 'CANCELLED' ? 'active' : ''}`}
              onClick={() => setActiveTab('CANCELLED')}
            >
              Đã hủy <span className="appointment-tab-count">{counts.CANCELLED}</span>
            </button>
          </div>

          {filteredAppointments.length === 0 ? (
            <div className="empty-state">
              <h3>Không có lịch hẹn ở trạng thái này</h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setActiveTab('ALL')}
              >
                Xem tất cả lịch hẹn ({counts.ALL})
              </button>
            </div>
          ) : (
            <div className="appointments-list">
              {filteredAppointments.map((appt) => (
                <AppointmentCard
                  key={appt.id}
                  appointment={appt}
                  onCancel={handleCancelAppointment}
                  onEdit={handleOpenEdit}
                  onPay={(a) => setPayingId(a.id)}
                  isCancelling={cancellingId === appt.id}
                />
              ))}
            </div>
          )}
        </>
      )}

      {/* ── Edit Modal ── */}
      {editingAppt && (
        <div className="modal-overlay" onClick={handleCloseEdit}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Đổi lịch hẹn #{editingAppt.id}</h3>
              <button type="button" className="modal-close-btn" onClick={handleCloseEdit} aria-label="Đóng">✕</button>
            </div>

            {editError && <div className="alert alert-danger modal-alert">{editError}</div>}

            <form onSubmit={handleEditSubmit} className="modal-body">
              {/* Doctor select */}
              <div className="form-group">
                <label htmlFor="edit-doctor">Bác sĩ</label>
                <select
                  id="edit-doctor"
                  className="form-control"
                  value={editDoctorId}
                  onChange={(e) => setEditDoctorId(e.target.value)}
                  disabled={editSubmitting || doctors.length === 0}
                >
                  {doctors.length === 0 ? (
                    <option value={editingAppt.doctor_id}>{editingAppt.doctor_name}</option>
                  ) : (
                    doctors.map((d) => (
                      <option key={d.id} value={String(d.id)}>
                        {d.full_name} — {d.specialty_name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              {/* Date */}
              <div className="form-group">
                <label htmlFor="edit-date">Ngày khám</label>
                <input
                  id="edit-date"
                  type="date"
                  className="form-control date-picker-input"
                  min={today}
                  value={editDate}
                  onChange={(e) => handleEditDateChange(e.target.value)}
                  required
                  disabled={editSubmitting}
                />
              </div>

              {/* Time slots */}
              <div className="form-group">
                <label>Khung giờ</label>
                <div className="slot-section">
                  <span className="slot-period-title">Buổi sáng</span>
                  <div className="slots-grid">
                    {MORNING_SLOTS.map((slot) => {
                      const past = isSlotPast(editDate, slot);
                      return (
                        <button
                          key={slot}
                          type="button"
                          className={`slot-chip ${editTime === slot ? 'active' : ''}`}
                          onClick={() => !past && setEditTime(slot)}
                          disabled={editSubmitting || past}
                          title={past ? 'Khung giờ này đã qua' : ''}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="slot-section">
                  <span className="slot-period-title">Buổi chiều</span>
                  <div className="slots-grid">
                    {AFTERNOON_SLOTS.map((slot) => {
                      const past = isSlotPast(editDate, slot);
                      return (
                        <button
                          key={slot}
                          type="button"
                          className={`slot-chip ${editTime === slot ? 'active' : ''}`}
                          onClick={() => !past && setEditTime(slot)}
                          disabled={editSubmitting || past}
                          title={past ? 'Khung giờ này đã qua' : ''}
                        >
                          {slot}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="selected-slot-preview">
                  Lịch mới: <strong>{editTime}</strong>, ngày <strong>{formatDateVN(editDate)}</strong>
                </div>
              </div>

              {/* Reason */}
              <div className="form-group">
                <label htmlFor="edit-reason">Lý do khám</label>
                <textarea
                  id="edit-reason"
                  rows="3"
                  className="form-control"
                  placeholder="Mô tả tình trạng sức khỏe, triệu chứng..."
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  disabled={editSubmitting}
                />
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={handleCloseEdit}
                  disabled={editSubmitting}
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={editSubmitting}
                >
                  {editSubmitting ? 'Đang đổi lịch...' : 'Đổi lịch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal đặt cọc SePay QR ── */}
      {payingAppt && (
        <PaymentModal
          appointment={payingAppt}
          onClose={() => setPayingId(null)}
          onRefresh={refreshSilently}
        />
      )}
    </div>
  );
};

export default MyAppointments;
