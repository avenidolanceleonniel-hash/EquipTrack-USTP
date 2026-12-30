const isLocal =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '172.22.64.1';

window.EQUIPTRACK_API_BASE = isLocal
    ? 'http://localhost:5000/api'
    : 'https://equiptrack-backend-t9rb.onrender.com/api';
