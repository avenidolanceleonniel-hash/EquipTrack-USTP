const isLocal =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

window.EQUIPTRACK_API_BASE = isLocal
    ? 'http://localhost:5000/api'
    : 'https://YOUR-BACKEND-NAME.onrender.com/api';
