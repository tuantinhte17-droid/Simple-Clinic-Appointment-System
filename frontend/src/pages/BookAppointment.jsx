import React, { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { api } from '../services/api';
import { AuthContext } from '../context/AuthContext';
import Loading from '../components/Loading';
import Icon from '../components/Icon';
import { getDoctorImage } from '../utils/doctorImages';

import {
  MORNING_SLOTS,
  AFTERNOON_SLOTS,
  isSlotPast,
  getDefaultTime,
  localToday,
  firstBookableDate,
  formatDateVN
} from '../utils/datetime';

const BookAppointment = () => {
  const { doctorId } = useParams();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);

  const [doctor, setDoctor] = useState(null);
  const [loadingDoctor, setLoadingDoctor] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Form states
  const today = localToday();
  const [date, setDate] = useState(firstBookableDate);
  const [time, setTime] = useState(() => getDefaultTime(firstBookableDate()));
  const [reason, setReason] = useState('');

  useEffect(() => {
    loadDoctor();
  }, [doctorId]);

  const loadDoctor = async () => {
    setLoadingDoctor(true);
    setError('');
    try {
      const data = await api.getDoctor(doctorId);
      setDoctor(data);
    } catch (err) {
      setError(err.message || 'Không tìm thấy thông tin bác sĩ.');
    } finally {
      setLoadingDoctor(false);
    }
  };

  // When date changes, reset time to first available future slot
  const handleDateChange = (newDate) => {
    setDate(newDate);
    const currentSlotPast = isSlotPast(newDate, time);
    if (currentSlotPast) {
      setTime(getDefaultTime(newDate));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!date || !time) {
      setError('Vui lòng chọn ngày và khung giờ khám.');
      return;
    }

    // Client-side past check before sending to server
    if (isSlotPast(date, time)) {
      setError('Khung giờ đã chọn đã qua. Vui lòng chọn ngày hoặc giờ trong tương lai.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccess('');

    try {
      const res = await api.bookAppointment({
        doctor_id: parseInt(doctorId, 10),
        date,
        time,
        reason: reason.trim()
      });

      // Chuyển sang "Lịch hẹn của tôi" và tự mở QR đặt cọc 50.000đ cho lịch vừa tạo
      navigate('/my-appointments', {
        state: {
          payAppointmentId: res?.appointment?.id,
          toast: {
            type: 'success',
            text: 'Đặt lịch thành công! Vui lòng đặt cọc 50.000đ để xác nhận lịch hẹn.'
          }
        }
      });
    } catch (err) {
      if (err.code === 'slot_blocked') {
        setError('Khung giờ này đang có người khác đặt. Vui lòng thử lại sau vài giây hoặc chọn giờ khác.');
      } else if (err.status === 409 || err.code === 'appointment_conflict') {
        setError('Bác sĩ đã có lịch hẹn khám vào khung giờ này. Vui lòng chọn khung giờ hoặc ngày khám khác.');
      } else if (err.code === 'doctor_unavailable') {
        setError('Bác sĩ hiện đang tạm ngừng nhận lịch hẹn.');
      } else if (err.details?.datetime) {
        setError(`${err.details.datetime}`);
      } else {
        setError(err.message || 'Đặt lịch thất bại. Vui lòng kiểm tra lại thông tin.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingDoctor) {
    return <Loading message="Đang chuẩn bị thông tin đặt lịch..." />;
  }

  const photo = doctor ? getDoctorImage(doctor.id) : null;

  const renderSlots = (slots, title) => (
    <div className="slot-section">
      <span className="slot-period-title">{title}</span>
      <div className="slots-grid">
        {slots.map((slot) => {
          const past = isSlotPast(date, slot);
          return (
            <button
              key={slot}
              type="button"
              className={`slot-chip ${time === slot ? 'active' : ''}`}
              aria-pressed={time === slot}
              onClick={() => !past && setTime(slot)}
              disabled={submitting || past}
              title={past ? 'Khung giờ này đã qua' : undefined}
            >
              {slot}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="page-container">
      <Link to={`/doctors/${doctorId}`} className="back-link">
        <Icon name="arrowLeft" size={16} /> Hồ sơ bác sĩ
      </Link>

      <div className="page-header">
        <div>
          <h1>Đặt lịch khám</h1>
          <p>Chọn ngày, khung giờ và mô tả ngắn tình trạng sức khoẻ.</p>
        </div>
      </div>

      <div className="booking-layout">
        <form onSubmit={handleSubmit} className="panel booking-form">
          {error && <div className="alert alert-danger">{error}</div>}
          {success && <div className="alert alert-success">{success}</div>}

          <fieldset className="form-step">
            <legend>
              <span className="form-step-num">1</span> Ngày khám
            </legend>
            <input
              id="date"
              type="date"
              className="form-control date-picker-input"
              min={today}
              value={date}
              onChange={(e) => handleDateChange(e.target.value)}
              required
              disabled={submitting}
              aria-label="Ngày khám"
            />
          </fieldset>

          <fieldset className="form-step">
            <legend>
              <span className="form-step-num">2</span> Khung giờ
            </legend>
            {renderSlots(MORNING_SLOTS, 'Buổi sáng')}
            {renderSlots(AFTERNOON_SLOTS, 'Buổi chiều')}
          </fieldset>

          <fieldset className="form-step">
            <legend>
              <span className="form-step-num">3</span> Lý do khám
            </legend>
            <textarea
              id="reason"
              rows="3"
              className="form-control"
              placeholder="Ví dụ: ho kéo dài 1 tuần, sốt nhẹ về chiều"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={submitting}
              aria-label="Lý do khám"
            />
          </fieldset>

          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={submitting || !doctor}>
            {submitting ? 'Đang đặt lịch...' : 'Đặt lịch và đặt cọc'}
          </button>
          <p className="form-hint">
            Sau khi đặt, bạn quét mã QR để đặt cọc 50.000đ. Lịch được xác nhận ngay khi hệ thống nhận tiền.
          </p>
        </form>

        <aside className="booking-aside">
          <article className="ticket ticket-summary">
            <div className="ticket-main">
              <div className="ticket-brand">
                <img src="/images/logo.webp" alt="" />
                <span>Phiếu khám dự kiến</span>
              </div>
              {doctor && (
                <div className="ticket-doctor">
                  {photo ? (
                    <img src={photo} alt="" className="ticket-doctor-photo" />
                  ) : (
                    <span className="ticket-doctor-photo doctor-card-initial" aria-hidden="true">
                      {doctor.full_name?.trim()?.split(' ').pop()?.charAt(0) || 'B'}
                    </span>
                  )}
                  <div>
                    <h2 className="ticket-doctor-name">{doctor.full_name}</h2>
                    <p className="ticket-doctor-role">
                      {doctor.specialty_name}, {doctor.experience || 0} năm kinh nghiệm
                    </p>
                  </div>
                </div>
              )}
              <dl className="meta-list compact">
                <div>
                  <dt>Bệnh nhân</dt>
                  <dd>{user?.full_name || 'Bệnh nhân'}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{user?.email}</dd>
                </div>
                <div>
                  <dt>Đặt cọc</dt>
                  <dd>50.000đ</dd>
                </div>
              </dl>
            </div>
            <aside className="ticket-stub">
              <span className="ticket-stub-label">Giờ khám</span>
              <span className="ticket-stub-big">{time}</span>
              <span className="ticket-stub-unit">{formatDateVN(date)}</span>
            </aside>
          </article>
        </aside>
      </div>
    </div>
  );
};

export default BookAppointment;
