import { Link } from 'react-router-dom';
import { getDoctorImage } from '../utils/doctorImages';
import { formatDateVN, toLocalDateTime } from '../utils/datetime';
import Icon from './Icon';

const STATUS = {
  PENDING: {
    label: 'Chờ xác nhận',
    note: 'Đặt cọc 50.000đ để lịch được xác nhận ngay, hoặc chờ bác sĩ duyệt.'
  },
  CONFIRMED: {
    label: 'Đã xác nhận',
    note: 'Vui lòng có mặt trước giờ hẹn 10–15 phút và đọc mã lịch hẹn ở quầy tiếp đón.'
  },
  COMPLETED: {
    label: 'Đã khám',
    note: 'Buổi khám đã hoàn tất. Kết quả và lời dặn của bác sĩ nằm bên dưới.'
  },
  CANCELLED: {
    label: 'Đã hủy',
    note: 'Lịch hẹn đã hủy. Bạn có thể đặt lại với cùng bác sĩ.'
  }
};

const WEEKDAYS = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

const AppointmentCard = ({ appointment, onCancel, onEdit, onPay, isCancelling = false }) => {
  const status = appointment.status || 'PENDING';
  const info = STATUS[status] || { label: status, note: '' };
  const photo = getDoctorImage(appointment.doctor_id);
  const dt = toLocalDateTime(appointment.date, appointment.time);
  const weekday = dt ? WEEKDAYS[dt.getDay()] : '';
  const isPending = status === 'PENDING';

  return (
    <article className={`ticket appt-ticket status-${status.toLowerCase()}`}>
      <div className="ticket-main">
        <header className="appt-head">
          {photo ? (
            <img src={photo} alt="" className="appt-avatar" />
          ) : (
            <span className="appt-avatar appt-avatar-fallback" aria-hidden="true">
              {appointment.doctor_name?.trim()?.split(' ').pop()?.charAt(0) || 'B'}
            </span>
          )}
          <div className="appt-head-text">
            <h3 className="appt-doctor">{appointment.doctor_name || `Bác sĩ #${appointment.doctor_id}`}</h3>
            <p className="appt-sub">
              <span className="badge badge-specialty">{appointment.specialty_name || 'Chuyên khoa'}</span>
              <span className="appt-code">Mã lịch hẹn #{appointment.id}</span>
            </p>
          </div>
        </header>

        {appointment.reason && (
          <div className="appt-reason">
            <span className="appt-reason-label">Lý do khám</span>
            <p>{appointment.reason}</p>
          </div>
        )}

        {status === 'COMPLETED' && appointment.diagnosis && (
          <div className="medical-result">
            <h4>Kết quả khám</h4>
            <p>
              <strong>Chẩn đoán:</strong> {appointment.diagnosis}
            </p>
            {appointment.prescription && (
              <p>
                <strong>Đơn thuốc, lời dặn:</strong> {appointment.prescription}
              </p>
            )}
          </div>
        )}

        <p className="appt-note">{info.note}</p>

        <div className="appt-actions">
          {onPay && isPending && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => onPay(appointment)}>
              <Icon name="card" size={16} /> Đặt cọc 50.000đ
            </button>
          )}
          {onEdit && isPending && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => onEdit(appointment)}>
              <Icon name="edit" size={16} /> Đổi lịch
            </button>
          )}
          {status === 'CANCELLED' && appointment.doctor_id && (
            <Link to={`/book/${appointment.doctor_id}`} className="btn btn-outline btn-sm">
              Đặt lại lịch
            </Link>
          )}
          {appointment.doctor_id && (
            <Link to={`/doctors/${appointment.doctor_id}`} className="btn btn-ghost btn-sm">
              Hồ sơ bác sĩ
            </Link>
          )}
          {/* Backend chỉ cho phép huỷ lịch đang PENDING */}
          {onCancel && isPending && (
            <button
              type="button"
              className="btn btn-danger-ghost btn-sm"
              onClick={() => onCancel(appointment.id)}
              disabled={isCancelling}
            >
              {isCancelling ? 'Đang hủy...' : 'Hủy lịch'}
            </button>
          )}
        </div>
      </div>

      <aside className="ticket-stub">
        <span className="ticket-stub-label">Giờ khám</span>
        <span className="ticket-stub-big">{appointment.time}</span>
        <span className="ticket-stub-unit">
          <span>{weekday}</span> <span>{formatDateVN(appointment.date)}</span>
        </span>
        <span className={`stamp stamp-${status.toLowerCase()}`}>{info.label}</span>
      </aside>
    </article>
  );
};

export default AppointmentCard;
