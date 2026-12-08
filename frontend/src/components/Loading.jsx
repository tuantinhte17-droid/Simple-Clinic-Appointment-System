import React from 'react';

const Loading = ({ message = 'Đang tải dữ liệu...' }) => (
  <div className="loading-container" role="status" aria-live="polite">
    <div className="spinner" aria-hidden="true" />
    <p className="loading-text">{message}</p>
  </div>
);

export default Loading;
