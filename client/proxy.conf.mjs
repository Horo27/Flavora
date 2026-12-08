// Proxy pentru `ng serve`: /api ajunge la serverul Express, deci cookie-urile sunt same-origin.
// În Docker, API_TARGET=http://server:3000.
const target = process.env.API_TARGET ?? 'http://localhost:3000';

export default {
  '/api': { target, secure: false, changeOrigin: true },
  '/uploads': { target, secure: false, changeOrigin: true },
};
