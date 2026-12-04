// API Configuration
// Update this URL after deploying to Railway
const API_URL = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
  ? 'http://localhost:3000'
  : 'https://qapartments-backend-production.up.railway.app'; // Replace with your Railway backend URL

console.log('API URL:', API_URL);
