import React, { useState, useEffect, useContext } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import Loading from '../components/Loading';
import DoctorCard from '../components/DoctorCard';
import Icon from '../components/Icon';
import { AuthContext } from '../context/AuthContext';

const HERO_SLIDES = [
  {
    id: 1,
    specialty_id: 1,
    name: 'BS. CKII Nguyễn Nam Hải',
    specialty: 'Răng Hàm Mặt',
    title: 'Trưởng khoa Răng Hàm Mặt',
    experience: '12 năm kinh nghiệm',
    phone: '0901234567',
    desc: 'Chuyên sâu điều trị tuỷ, phục hình răng sứ và cấy ghép implant; tư vấn kế hoạch chăm sóc răng miệng lâu dài.',
    image: '/images/doctors/nguyen-van-an.png'
  },
  {
    id: 2,
    specialty_id: 1,
    name: 'ThS.BS Đặng Thị Mai',
    specialty: 'Răng Hàm Mặt',
    title: 'Bác sĩ Chỉnh nha',
    experience: '7 năm kinh nghiệm',
    phone: '0907654321',
    desc: 'Chỉnh nha mắc cài và khay trong suốt, nha khoa trẻ em; nhẹ nhàng, giúp bệnh nhân bớt lo lắng khi khám răng.',
    image: '/images/doctors/dang-thi-mai.jpg'
  },
  {
    id: 3,
    specialty_id: 2,
    name: 'ThS.BS Lê Minh Cường',
    specialty: 'Da liễu',
    title: 'Bác sĩ Chuyên khoa Da liễu',
    experience: '10 năm kinh nghiệm',
    phone: '0912345678',
    desc: 'Chuyên sâu điều trị mụn trứng cá chuẩn y khoa, phục hồi màng bảo vệ da và ứng dụng công nghệ thẩm mỹ da hiện đại.',
    image: '/images/doctors/le-minh-cuong.jpg'
  },
  {
    id: 4,
    specialty_id: 2,
    name: 'PGS.TS Phạm Thu Hà',
    specialty: 'Da liễu',
    title: 'Cố vấn Chuyên môn Da liễu',
    experience: '15 năm kinh nghiệm',
    phone: '0934567890',
    desc: 'Điều trị viêm da cơ địa, vảy nến, nấm da và các bệnh da mạn tính; tư vấn chăm sóc da cho da nhạy cảm.',
    image: '/images/doctors/pham-thu-ha.jpg'
  },
  {
    id: 5,
    specialty_id: 3,
    name: 'BS. CKI Hoàng Văn Đức',
    specialty: 'Tai Mũi Họng',
    title: 'Bác sĩ Chuyên khoa Tai Mũi Họng',
    experience: '9 năm kinh nghiệm',
    phone: '0945678901',
    desc: 'Nội soi kỹ thuật cao không đau, điều trị dứt điểm viêm xoang, viêm họng mãn tính, viêm amidan và các bệnh lý thanh quản.',
    image: '/images/doctors/hoang-van-duc.jpg'
  },
  {
    id: 6,
    specialty_id: 4,
    name: 'BS. CKI Vũ Thị Lan',
    specialty: 'Mắt',
    title: 'Bác sĩ Chuyên khoa Nhãn khoa',
    experience: '11 năm kinh nghiệm',
    phone: '0956789012',
    desc: 'Khám đo khúc xạ chuyên sâu, kiểm soát cận thị học đường, điều trị nhược thị và các bệnh lý giác mạc bảo vệ thị lực.',
    image: '/images/doctors/vu-thi-lan.png'
  }
];

const SPECIALTY_TABS = HERO_SLIDES.reduce((tabs,s,idx) => {
  if(!tabs.some((t) => t.specialty === s.specialty)) {
    tabs.push({specialty:s.specialty, firstIdx: idx });
  }
  return tabs;
}, []);

const ROTATE_MS = 5000;

const STEPS = [
  { title: 'Chọn bác sĩ', text: 'Lọc theo chuyên khoa hoặc tìm theo tên bác sĩ phụ trách.' },
  { title: 'Chọn ngày và giờ', text: 'Khung giờ sáng 08:00–10:30, chiều 14:00–16:30. Giờ đã có người đặt sẽ bị khoá.' },
  { title: 'Đặt cọc 50.000đ', text: 'Quét mã QR bằng app ngân hàng. Lịch được xác nhận ngay khi nhận tiền.' },
  { title: 'Đến khám đúng giờ', text: 'Có mặt trước 10–15 phút, đọc mã lịch hẹn ở quầy tiếp đón.' }
];

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const Home = () => {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useContext(AuthContext);

  // Tự chuyển phiếu khám theo từng chuyên khoa (dừng khi rê chuột / giảm chuyển động)
  useEffect(() => {
    if (paused || prefersReducedMotion()) return undefined;
    const timer = setInterval(() => setCurrent((prev) => (prev + 1) % HERO_SLIDES.length), ROTATE_MS);
    return () => clearInterval(timer);
  }, [paused]);

  useEffect(() => {
    api
      .getDoctors()
      .then((data) => setDoctors(data || []))
      .catch(() => setDoctors([]))
      .finally(() => setLoading(false));
  }, []);

  const slide = HERO_SLIDES[current];
  const years = parseInt(slide.experience, 10) || 0;
  const showMarketing = user?.role !== 'PATIENT';

  return (
    <div className="home">
      <section className="home-hero">
        <div className="page-container hero-grid">
          <div className="hero-copy">
            <h1 className="hero-title">Đặt khám trước, đến nơi là vào khám.</h1>
            <p className="hero-lead">
              Chọn bác sĩ trong 4 chuyên khoa, giữ giờ khám bằng khoản đặt cọc 50.000đ
              và nhận xác nhận ngay trên điện thoại.
            </p>
            <div className="hero-actions">
              <Link to="/doctors" className="btn btn-primary btn-lg">
                Chọn bác sĩ
              </Link>
              {user?.role === 'PATIENT' ? (
                <Link to="/my-appointments" className="btn btn-outline btn-lg">
                  Xem lịch hẹn của tôi
                </Link>
              ) : (
                !user && (
                  <Link to="/register" className="btn btn-outline btn-lg">
                    Tạo tài khoản
                  </Link>
                )
              )}
            </div>

            <dl className="hero-facts">
              <div>
                <dt>Thứ Hai – Thứ Sáu</dt>
                <dd>07:30 – 20:00</dd>
              </div>
              <div>
                <dt>Thứ Bảy, Chủ Nhật</dt>
                <dd>08:00 – 17:30</dd>
              </div>
              <div>
                <dt>Địa chỉ</dt>
                <dd>868 Đường Láng, Đống Đa, Hà Nội</dd>
              </div>
            </dl>
          </div>

          <div
            className="hero-ticket-area"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
          >
            <div className="specialty-switch" role="tablist" aria-label="Chọn chuyên khoa">
              {SPECIALTY_TABS.map((tab) => {
                const active = slide.specialty === tab.specialty;
                return (
                  <button
                    key={tab.specialty}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`specialty-chip ${active ? 'active' : ''}`}
                    onClick={() => setCurrent(tab.firstIdx)}
                >
                  {tab.specialty}
                </button>
                );
              })}
            </div>

            <article className="ticket ticket-hero" key={slide.id} aria-live="polite">
              <div className="ticket-main">
                <div className="ticket-brand">
                  <img src="/images/logo.webp" alt="" />
                  <span>Phiếu khám khoa {slide.specialty}</span>
                </div>
                <div className="ticket-doctor">
                  <img src={slide.image} alt={slide.name} className="ticket-doctor-photo" />
                  <div>
                    <h2 className="ticket-doctor-name">{slide.name}</h2>
                    <p className="ticket-doctor-role">{slide.title}</p>
                  </div>
                </div>
                <p className="ticket-desc">{slide.desc}</p>
                <div className="ticket-actions">
                  <Link to={`/book/${slide.id}`} className="btn btn-primary">
                    Đặt lịch với bác sĩ
                  </Link>
                  <Link to={`/doctors/${slide.id}`} className="btn btn-ghost">
                    Hồ sơ bác sĩ
                  </Link>
                </div>
              </div>
              <aside className="ticket-stub">
                <span className="ticket-stub-label">Kinh nghiệm</span>
                <span className="ticket-stub-big">{years}</span>
                <span className="ticket-stub-unit">năm</span>
                <span className="ticket-stub-foot">
                  <Icon name="phone" size={14} /> {slide.phone}
                </span>
              </aside>
            </article>
          </div>
        </div>
      </section>

      <section className="home-section">
        <div className="page-container">
          <h2 className="section-title">Bốn bước để có một lịch khám</h2>
          <ol className="steps">
            {STEPS.map((step, idx) => (
              <li key={step.title} className="step">
                <span className="step-num">{idx + 1}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {showMarketing && (
        <section className="home-section home-section-alt">
          <div className="page-container">
            <div className="section-head">
              <h2 className="section-title">Bác sĩ phụ trách từng chuyên khoa</h2>
              <Link to="/doctors" className="btn btn-ghost">
                Xem tất cả bác sĩ
              </Link>
            </div>
            {loading ? (
              <Loading message="Đang tải danh sách bác sĩ..." />
            ) : doctors.length === 0 ? (
              <p className="muted">Chưa tải được danh sách bác sĩ. Hãy thử tải lại trang.</p>
            ) : (
              <div className="doctors-grid">
                {doctors.map((doc) => (
                  <DoctorCard key={doc.id} doctor={doc} />
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {!user && (
        <section className="home-section">
          <div className="page-container">
            <div className="cta-band">
              <div>
                <h2>Lần đầu đặt khám tại Tình Dũng?</h2>
                <p>Tạo tài khoản bệnh nhân bằng email, mất chưa tới một phút.</p>
              </div>
              <div className="cta-band-actions">
                <Link to="/register" className="btn btn-light btn-lg">
                  Tạo tài khoản bệnh nhân
                </Link>
                <Link to="/login" className="btn btn-on-dark btn-lg">
                  Đăng nhập
                </Link>
              </div>
            </div>
          </div>
        </section>
      )}

      <footer className="site-footer">
        <div className="page-container footer-grid">
          <div className="footer-brand">
            <img src="/images/logo.webp" alt="" />
            <div>
              <strong>Phòng Khám Đa Khoa Tình Dũng</strong>
              <p>Đặt lịch khám trực tuyến với bác sĩ chuyên khoa.</p>
            </div>
          </div>
          <div>
            <h4>Liên kết</h4>
            <ul>
              <li><Link to="/doctors">Đội ngũ bác sĩ</Link></li>
              <li><Link to="/login">Đăng nhập</Link></li>
              <li><Link to="/register">Đăng ký bệnh nhân</Link></li>
            </ul>
          </div>
          <div>
            <h4>Giờ làm việc</h4>
            <ul>
              <li>Thứ Hai – Thứ Sáu: 07:30 – 20:00</li>
              <li>Thứ Bảy, Chủ Nhật: 08:00 – 17:30</li>
            </ul>
          </div>
          <div>
            <h4>Địa chỉ</h4>
            <ul>
              <li>868 Đường Láng, Đống Đa, Hà Nội</li>
            </ul>
          </div>
        </div>
        <div className="page-container footer-bottom">© 2026 Phòng Khám Đa Khoa Tình Dũng</div>
      </footer>
    </div>
  );
};

export default Home;
