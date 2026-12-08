import React, { useContext, useEffect, useState } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import Icon from './Icon';

const ROLE_LABEL = { PATIENT: 'Bệnh nhân', DOCTOR: 'Bác sĩ', ADMIN: 'Quản trị viên' };

const Navbar = () => {
  const { user, isAuthenticated, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  // Đóng menu mobile khi chuyển trang
  useEffect(() => setMenuOpen(false), [location.pathname]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const role = user?.role;
  const brandLink = role === 'DOCTOR' ? '/doctor/dashboard' : role === 'ADMIN' ? '/admin/dashboard' : '/';

  const links = [];
  if (role !== 'DOCTOR' && role !== 'ADMIN') {
    links.push({ to: '/', label: 'Trang chủ', end: true });
    links.push({ to: '/doctors', label: 'Bác sĩ' });
  }
  if (isAuthenticated && role === 'PATIENT') links.push({ to: '/my-appointments', label: 'Lịch hẹn của tôi' });
  if (isAuthenticated && role === 'DOCTOR') links.push({ to: '/doctor/dashboard', label: 'Lịch khám phụ trách' });
  if (isAuthenticated && role === 'ADMIN') links.push({ to: '/admin/dashboard', label: 'Quản trị' });

  const initial = user?.full_name?.trim()?.split(' ').pop()?.charAt(0)?.toUpperCase() || '?';

  return (
    <header className="navbar">
      <div className="navbar-container">
        <Link to={brandLink} className="navbar-brand">
          <img src="/images/logo.webp" alt="" className="brand-logo-img" />
          <span className="brand-text">
            <strong>Tình Dũng</strong>
            <span>Phòng Khám Đa Khoa</span>
          </span>
        </Link>

        <button
          type="button"
          className="navbar-toggle"
          aria-expanded={menuOpen}
          aria-controls="main-menu"
          onClick={() => setMenuOpen((v) => !v)}
        >
          <span className="sr-only">Mở menu</span>
          <span className="navbar-toggle-bar" />
          <span className="navbar-toggle-bar" />
        </button>

        <div id="main-menu" className={`navbar-collapse ${menuOpen ? 'open' : ''}`}>
          <nav className="navbar-menu" aria-label="Điều hướng chính">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                {l.label}
              </NavLink>
            ))}
          </nav>

          <div className="navbar-auth">
            {isAuthenticated ? (
              <div className="user-profile">
                <span className="user-avatar" aria-hidden="true">{initial}</span>
                <span className="user-meta">
                  <strong>{user?.full_name}</strong>
                  <span>{ROLE_LABEL[role] || role}</span>
                </span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>
                  <Icon name="logout" size={16} /> Đăng xuất
                </button>
              </div>
            ) : (
              <div className="auth-buttons">
                <Link to="/login" className="btn btn-ghost btn-sm">
                  Đăng nhập
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  Đăng ký
                </Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
