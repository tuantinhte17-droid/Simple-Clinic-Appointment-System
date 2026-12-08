import React from 'react';
import { Link } from 'react-router-dom';
import { getDoctorImage } from '../utils/doctorImages';

const DoctorCard = ({ doctor }) => {
  const photo = getDoctorImage(doctor.id);
  const unavailable = doctor.available === 0 || doctor.available === false;

  return (
    <article className="doctor-card">
      <div className="doctor-card-photo">
        {photo ? (
          <img src={photo} alt={doctor.full_name} loading="lazy" />
        ) : (
          <span className="doctor-card-initial" aria-hidden="true">
            {doctor.full_name?.trim()?.split(' ').pop()?.charAt(0) || 'B'}
          </span>
        )}
        {unavailable && <span className="doctor-card-flag">Tạm ngưng nhận lịch</span>}
      </div>

      <div className="doctor-card-body">
        <span className="badge badge-specialty">{doctor.specialty_name || 'Chuyên khoa'}</span>
        <h3 className="doctor-card-name">
          <Link to={`/doctors/${doctor.id}`}>{doctor.full_name}</Link>
        </h3>
        <p className="doctor-card-exp">{doctor.experience || 0} năm kinh nghiệm</p>
        <p className="doctor-card-desc">
          {doctor.description || 'Bác sĩ chuyên khoa, nhận khám theo lịch hẹn trước.'}
        </p>
      </div>

      <div className="doctor-card-actions">
        <Link to={`/book/${doctor.id}`} className={`btn btn-primary btn-sm ${unavailable ? 'is-disabled' : ''}`} aria-disabled={unavailable}>
          Đặt lịch
        </Link>
        <Link to={`/doctors/${doctor.id}`} className="btn btn-ghost btn-sm">
          Xem hồ sơ
        </Link>
      </div>
    </article>
  );
};

export default DoctorCard;
