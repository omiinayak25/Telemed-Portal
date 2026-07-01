import axios from 'axios';

const API_BASE = '/api/v1';

const API = axios.create({ baseURL: API_BASE });

// --- Attach access token to every request ---
API.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// --- Unwrap the standard response envelope + transparent token refresh ---
let refreshPromise = null;

function clearSessionAndRedirect() {
  localStorage.removeItem('token');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
  if (window.location.pathname !== '/login') window.location.href = '/login';
}

API.interceptors.response.use(
  (response) => {
    // Envelope: { success, data, meta?, ... } -> expose payload on response.data.
    const body = response.data;
    if (body && typeof body === 'object' && body.success === true && 'data' in body) {
      response.meta = body.meta;
      response.data = body.data;
    }
    return response;
  },
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const refreshToken = localStorage.getItem('refreshToken');

    // Try a one-shot refresh on 401. Only skip the auth endpoints that must
    // NOT recurse (login/register/refresh/logout/reset) — /auth/profile IS
    // eligible so an expired access token is refreshed rather than logged out.
    const noRefresh = /\/auth\/(login|register|refresh|logout|reset-password|request-password-reset|verify-email)/;
    if (
      status === 401 &&
      refreshToken &&
      original &&
      !original._retry &&
      !noRefresh.test(original.url || '')
    ) {
      original._retry = true;
      try {
        refreshPromise =
          refreshPromise ||
          axios.post(`${API_BASE}/auth/refresh`, { refreshToken });
        const resp = await refreshPromise;
        refreshPromise = null;
        const payload = resp.data?.data ?? resp.data;
        localStorage.setItem('token', payload.accessToken);
        localStorage.setItem('refreshToken', payload.refreshToken);
        original.headers.Authorization = `Bearer ${payload.accessToken}`;
        return API(original);
      } catch (e) {
        refreshPromise = null;
        clearSessionAndRedirect();
        return Promise.reject(e);
      }
    }

    if (status === 401) clearSessionAndRedirect();
    return Promise.reject(error);
  },
);

// Auth
export const register = (data) => API.post('/auth/register', data);
export const login = (data) => API.post('/auth/login', data);
export const refreshTokens = (refreshToken) =>
  API.post('/auth/refresh', { refreshToken });
export const logout = (refreshToken) => API.post('/auth/logout', { refreshToken });
export const getProfile = () => API.get('/auth/profile');
export const verifyEmail = (token) => API.post('/auth/verify-email', { token });
export const requestPasswordReset = (email) =>
  API.post('/auth/request-password-reset', { email });
export const resetPassword = (token, password) =>
  API.post('/auth/reset-password', { token, password });

// Users
export const updateProfile = (data) => API.patch('/users/me', data);
export const getMyDetails = () => API.get('/users/me');

// Doctors
export const getDoctors = (specialization) =>
  API.get('/doctors', { params: { specialization, limit: 100 } });
export const getDoctor = (id) => API.get(`/doctors/${id}`);
export const getSpecializations = () => API.get('/doctors/specializations');
export const createDoctorProfile = (data) => API.post('/doctors/profile', data);
export const setAvailability = (data) => API.post('/doctors/availability', data);
export const getMyAvailability = () => API.get('/doctors/my/availability');

// Appointments
export const bookAppointment = (data) => API.post('/appointments', data);
export const getPatientAppointments = () =>
  API.get('/appointments/my/patient', { params: { limit: 100 } });
export const getDoctorAppointments = () =>
  API.get('/appointments/my/doctor', { params: { limit: 100 } });
export const getAppointment = (id) => API.get(`/appointments/${id}`);
export const updateAppointmentStatus = (id, status) =>
  API.patch(`/appointments/${id}/status`, { status });

// Prescriptions
export const createPrescription = (data) => API.post('/prescriptions', data);
export const getPrescriptionByAppointment = (appointmentId) =>
  API.get(`/prescriptions/appointment/${appointmentId}`);
export const getMyPrescriptions = () => API.get('/prescriptions/my');
export const downloadPrescriptionPdf = (id) =>
  API.get(`/prescriptions/${id}/pdf`, { responseType: 'blob' });

// Payments
export const createPaymentIntent = (data) => API.post('/payments/create-intent', data);
export const confirmPayment = (transactionId) =>
  API.post(`/payments/confirm/${transactionId}`);
export const getMyPayments = () => API.get('/payments/my');
export const refundPayment = (id) => API.post(`/payments/${id}/refund`);

// Notifications
export const getNotifications = () => API.get('/notifications');
export const getUnreadCount = () => API.get('/notifications/unread-count');
export const markAsRead = (id) => API.patch(`/notifications/${id}/read`);
export const markAllAsRead = () => API.patch('/notifications/read-all');

// Admin
export const getAdminDashboard = () => API.get('/admin/dashboard');
export const getPendingDoctors = () => API.get('/admin/doctors/pending');
export const approveDoctor = (id) => API.patch(`/admin/doctors/${id}/approve`);
export const rejectDoctor = (id) => API.delete(`/admin/doctors/${id}/reject`);
export const getAllUsers = (role) =>
  API.get('/admin/users', { params: { role, limit: 100 } });
export const toggleUserStatus = (id) => API.patch(`/admin/users/${id}/toggle-status`);
export const getAllPayments = () => API.get('/admin/payments', { params: { limit: 100 } });

export default API;
