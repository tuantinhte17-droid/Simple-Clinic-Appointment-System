import React, { useEffect, useState } from 'react';
import { api } from '../services/api';
import { formatDateVN, formatVND } from '../utils/datetime';

/**
 * Modal đặt cọc bằng chuyển khoản qua mã QR SePay.
 *
 * Luồng:
 *  1. Mở modal -> GET /api/payment/sepay/qr/:id trả về thông tin tài khoản + ảnh QR.
 *  2. Bệnh nhân quét QR bằng app ngân hàng (nội dung "CLINIC <id>", số tiền cố định).
 *  3. SePay gọi webhook backend -> backend ghi giao dịch, chuyển lịch sang CONFIRMED,
 *     bắn socket "payment_success" tới đúng bệnh nhân.
 *  4. MyAppointments nhận socket, cập nhật status -> modal tự chuyển sang màn hình thành công.
 */
const PaymentModal = ({ appointment, onClose, onRefresh }) => {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState('');

  const isPaid = appointment?.status === 'CONFIRMED' || appointment?.status === 'COMPLETED';
  const isClosedState = appointment?.status === 'CANCELLED';
  const needsPayment = appointment && !isPaid && !isClosedState;

  // Đóng bằng phím Esc
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Lấy thông tin QR khi mở modal cho lịch đang chờ thanh toán
  useEffect(() => {
    if (!needsPayment) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    api
      .getSepayQr(appointment.id)
      .then((data) => {
        if (!cancelled) setInfo(data);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err.code === 'invalid_state') {
          // Lịch không còn PENDING (có thể vừa thanh toán xong) -> làm mới danh sách
          onRefresh?.();
        }
        setError(err.message || 'Không thể tạo mã thanh toán. Vui lòng thử lại.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointment?.id, needsPayment]);

  const copy = async (key, value) => {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(key);
      setTimeout(() => setCopied((k) => (k === key ? '' : k)), 1500);
    } catch {
      /* clipboard không khả dụng -> bỏ qua */
    }
  };

  if (!appointment) return null;

  const rows = info
    ? [
        { key: 'bank', label: 'Ngân hàng', value: info.bank_brand },
        { key: 'acc', label: 'Số tài khoản', value: info.account_no, copy: true, mono: true },
        info.account_name && { key: 'name', label: 'Chủ tài khoản', value: info.account_name },
        { key: 'amount', label: 'Số tiền', value: formatVND(info.amount), copyValue: info.amount, copy: true },
        { key: 'content', label: 'Nội dung CK', value: info.transfer_content, copy: true, mono: true, highlight: true }
      ].filter(Boolean)
    : [];

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card payment-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-modal-title"
      >
        <div className="modal-header">
          <h3 id="payment-modal-title">Đặt cọc lịch hẹn #{appointment.id}</h3>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Đóng">
            ✕
          </button>
        </div>

        <div className="modal-body">
          <div className="payment-appt-summary">
            <div>
              <span className="payment-label">Bác sĩ</span>
              <strong>{appointment.doctor_name || `#${appointment.doctor_id}`}</strong>
            </div>
            <div>
              <span className="payment-label">Thời gian</span>
              <strong>
                {appointment.time}, {formatDateVN(appointment.date)}
              </strong>
            </div>
          </div>

          {isPaid ? (
            <div className="payment-success">
              <div className="payment-success-icon" aria-hidden="true">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
              </div>
              <h4>Đã nhận tiền đặt cọc</h4>
              <p>Lịch hẹn của bạn đã được xác nhận. Vui lòng đến trước giờ hẹn 10–15 phút.</p>
              <button type="button" className="btn btn-primary" onClick={onClose}>
                Hoàn tất
              </button>
            </div>
          ) : isClosedState ? (
            <div className="alert alert-danger">Lịch hẹn này đã bị hủy, không cần đặt cọc.</div>
          ) : loading ? (
            <div className="payment-loading">
              <div className="spinner" aria-hidden="true" />
              <span>Đang tạo mã QR...</span>
            </div>
          ) : error ? (
            <div className="alert alert-danger">{error}</div>
          ) : info ? (
            <>
              <div className="payment-qr-wrap">
                <img
                  className="payment-qr-img"
                  src={info.qr_image_url}
                  alt={`Mã QR chuyển khoản ${formatVND(info.amount)} cho lịch hẹn #${appointment.id}`}
                />
                <span className="payment-amount">{formatVND(info.amount)}</span>
                <span className="payment-hint">Quét mã bằng ứng dụng ngân hàng để chuyển khoản</span>
              </div>

              <div className="payment-info-list">
                {rows.map((r) => (
                  <div key={r.key} className={`payment-row${r.highlight ? ' payment-row-highlight' : ''}`}>
                    <span className="payment-label">{r.label}</span>
                    <span className={`payment-value${r.mono ? ' payment-mono' : ''}`}>{r.value}</span>
                    {r.copy ? (
                      <button
                        type="button"
                        className="payment-copy-btn"
                        onClick={() => copy(r.key, r.copyValue ?? r.value)}
                      >
                        {copied === r.key ? 'Đã chép' : 'Sao chép'}
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                ))}
              </div>

              <div className="alert alert-warning payment-warning">
                Vui lòng giữ nguyên nội dung <code>{info.transfer_content}</code> để hệ thống tự động xác nhận.
              </div>

              <div className="payment-waiting">
                <span className="payment-pulse" aria-hidden="true" />
                Đang chờ xác nhận thanh toán...
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export default PaymentModal;
