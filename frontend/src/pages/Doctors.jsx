import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import DoctorCard from '../components/DoctorCard';
import Loading from '../components/Loading';
import Icon from '../components/Icon';

const Doctors = () => {
  const [doctors, setDoctors] = useState([]);
  const [specialties, setSpecialties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState('ALL');

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [doctorsData, specialtiesData] = await Promise.all([
        api.getDoctors(),
        api.getSpecialties().catch(() => [])
      ]);
      setDoctors(doctorsData || []);
      setSpecialties(specialtiesData || []);
    } catch (err) {
      setError(err.message || 'Không thể tải danh sách bác sĩ. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  const filteredDoctors = doctors.filter((doc) => {
    const matchesSearch =
      doc.full_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      doc.specialty_name?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSpecialty =
      selectedSpecialty === 'ALL' ||
      String(doc.specialty_id) === String(selectedSpecialty) ||
      doc.specialty_name === selectedSpecialty;
    return matchesSearch && matchesSpecialty;
  });

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Đội ngũ bác sĩ</h1>
          <p>Chọn bác sĩ theo chuyên khoa rồi đặt lịch khám trực tuyến.</p>
        </div>
      </div>

      <div className="filter-bar">
        <label className="search-field" htmlFor="search">
          <Icon name="search" size={18} />
          <span className="sr-only">Tìm kiếm bác sĩ</span>
          <input
            id="search"
            type="search"
            placeholder="Tìm theo tên bác sĩ hoặc chuyên khoa"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </label>

        <div className="chip-row" role="group" aria-label="Lọc theo chuyên khoa">
          <button
            type="button"
            className={`chip ${selectedSpecialty === 'ALL' ? 'active' : ''}`}
            aria-pressed={selectedSpecialty === 'ALL'}
            onClick={() => setSelectedSpecialty('ALL')}
          >
            Tất cả
          </button>
          {specialties.map((spec) => (
            <button
              key={spec.id}
              type="button"
              className={`chip ${String(selectedSpecialty) === String(spec.id) ? 'active' : ''}`}
              aria-pressed={String(selectedSpecialty) === String(spec.id)}
              onClick={() => setSelectedSpecialty(spec.id)}
            >
              {spec.name}
            </button>
          ))}
        </div>
      </div>

      {loading && <Loading message="Đang tải danh sách bác sĩ..." />}

      {error && !loading && (
        <div className="alert alert-danger">
          <p>{error}</p>
          <button className="btn btn-outline btn-sm" onClick={loadData} style={{ marginTop: '0.5rem' }}>
            Thử lại
          </button>
        </div>
      )}

      {!loading && !error && filteredDoctors.length === 0 && (
        <div className="empty-state">
          <h3>Không có bác sĩ khớp với bộ lọc</h3>
          <p>Thử từ khoá khác hoặc chọn "Tất cả" chuyên khoa.</p>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => {
              setSearchTerm('');
              setSelectedSpecialty('ALL');
            }}
          >
            Xoá bộ lọc
          </button>
        </div>
      )}

      {!loading && !error && filteredDoctors.length > 0 && (
        <div className="doctors-grid">
          {filteredDoctors.map((doc) => (
            <DoctorCard key={doc.id} doctor={doc} />
          ))}
        </div>
      )}
    </div>
  );
};

export default Doctors;
