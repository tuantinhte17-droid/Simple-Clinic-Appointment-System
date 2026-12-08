import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import Loading from '../components/Loading';
import { getDoctorImage } from '../utils/doctorImages';
import Icon from '../components/Icon';

const DoctorDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();

  const [doctor, setDoctor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadDoctor();
  }, [id]);

  const loadDoctor = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.getDoctor(id);
      setDoctor(data);
    } catch (err) {
      if (err.status === 404 || err.code === 'not_found') {
        setError('Không tìm thấy thông tin bác sĩ yêu cầu.');
      } else {
        setError(err.message || 'Không thể tải thông tin chi tiết bác sĩ.');
      }
    } finally {
      setLoading(false);
    }
  };

  const photo = doctor ? getDoctorImage(doctor.id) : null;
  const unavailable = doctor && !doctor.available;

  return (
    <div className="page-container">
      <Link to="/doctors" className="back-link">
        <Icon name="arrowLeft" size={16} /> Danh sách bác sĩ
      </Link>

      {loading && <Loading message="Đang tải hồ sơ bác sĩ..." />}

      {error && !loading && (
        <div className="alert alert-danger">
          <p>{error}</p>
          <button className="btn btn-outline btn-sm" onClick={() => navigate('/doctors')}>
            Xem bác sĩ khác
          </button>
        </div>
      )}

      {!loading && !error && doctor && (
        <div className="profile">
          <section className="profile-hero">
            <div className="profile-photo">
              {photo ? (
                <img src={photo} alt={doctor.full_name} />
              ) : (
                <span className="doctor-card-initial" aria-hidden="true">
                  {doctor.full_name?.trim()?.split(' ').pop()?.charAt(0) || 'B'}
                </span>
              )}
            </div>
            <div className="profile-intro">
              <span className="badge badge-specialty">{doctor.specialty_name}</span>
              <h1 className="profile-name">{doctor.full_name}</h1>
              <p className={`availability ${unavailable ? 'off' : 'on'}`}>
                <span className="availability-dot" aria-hidden="true" />
                {unavailable ? 'Tạm ngưng nhận lịch' : 'Đang nhận lịch khám'}
              </p>
              <ul className="contact-list">
                <li>
                  <Icon name="mail" size={16} /> {doctor.email}
                </li>
                {doctor.phone && (
                  <li>
                    <Icon name="phone" size={16} /> {doctor.phone}
                  </li>
                )}
              </ul>
              {!unavailable && (
                <Link to={`/book/${doctor.id}`} className="btn btn-primary btn-lg">
                  Đặt lịch với bác sĩ
                </Link>
              )}
            </div>
          </section>

          <div className="profile-body">
            <section className="panel">
              <h2 className="panel-title">Giới thiệu</h2>
              <p className="prose">
                {doctor.description || 'Bác sĩ chuyên khoa, nhận khám theo lịch hẹn trước.'}
              </p>
              {doctor.specialty_description && (
                <>
                  <h3 className="panel-subtitle">Về khoa {doctor.specialty_name}</h3>
                  <p className="prose">{doctor.specialty_description}</p>
                </>
              )}
            </section>

            <aside className="panel">
              <h2 className="panel-title">Thông tin khám</h2>
              <dl className="meta-list">
                <div>
                  <dt>Chuyên khoa</dt>
                  <dd>{doctor.specialty_name}</dd>
                </div>
                <div>
                  <dt>Kinh nghiệm</dt>
                  <dd>{doctor.experience || 0} năm</dd>
                </div>
                <div>
                  <dt>Giờ nhận khám</dt>
                  <dd>Thứ Hai – Thứ Bảy, 08:00 – 17:00</dd>
                </div>
                <div>
                  <dt>Đặt cọc giữ chỗ</dt>
                  <dd>50.000đ qua mã QR</dd>
                </div>
                <div>
                  <dt>Nơi khám</dt>
                  <dd>Phòng Khám Đa Khoa - Tình Dũng</dd>
                </div>
              </dl>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
};

export default DoctorDetail;
