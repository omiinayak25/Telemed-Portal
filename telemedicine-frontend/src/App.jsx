import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import DashboardLayout from './components/layout/DashboardLayout';
import ProtectedRoute from './components/common/ProtectedRoute';
import LoadingSpinner from './components/common/LoadingSpinner';

// Lazy-loaded routes -> code splitting (smaller initial bundle).
const Landing = lazy(() => import('./pages/Landing'));
const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const ResetPassword = lazy(() => import('./pages/auth/ResetPassword'));
const VerifyEmail = lazy(() => import('./pages/auth/VerifyEmail'));
const DoctorsList = lazy(() => import('./pages/DoctorsList'));
const DoctorDetail = lazy(() => import('./pages/DoctorDetail'));
const Notifications = lazy(() => import('./pages/Notifications'));

const PatientDashboard = lazy(() => import('./pages/patient/Dashboard'));
const PatientAppointments = lazy(() => import('./pages/patient/Appointments'));
const PatientPrescriptions = lazy(() => import('./pages/patient/Prescriptions'));
const PatientPayments = lazy(() => import('./pages/patient/Payments'));
const PatientChat = lazy(() => import('./pages/patient/Chat'));

const DoctorDashboard = lazy(() => import('./pages/doctor/Dashboard'));
const DoctorAppointments = lazy(() => import('./pages/doctor/Appointments'));
const DoctorProfile = lazy(() => import('./pages/doctor/Profile'));
const DoctorAvailability = lazy(() => import('./pages/doctor/Availability'));
const DoctorChat = lazy(() => import('./pages/doctor/Chat'));

const AdminDashboard = lazy(() => import('./pages/admin/Dashboard'));
const DoctorApprovals = lazy(() => import('./pages/admin/DoctorApprovals'));
const AdminUsers = lazy(() => import('./pages/admin/Users'));
const AdminPayments = lazy(() => import('./pages/admin/Payments'));

const HomeRedirect = () => {
  const { user } = useAuth();
  if (!user) return <Landing />;
  if (user.role === 'ADMIN') return <Navigate to="/admin/dashboard" />;
  if (user.role === 'DOCTOR') return <Navigate to="/doctor/dashboard" />;
  return <Navigate to="/patient/dashboard" />;
};

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Toaster position="top-right" toastOptions={{ duration: 3000 }} />
        <Suspense fallback={<LoadingSpinner size="lg" />}>
          <Routes>
            {/* Public */}
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/doctors" element={<DoctorsList />} />
            <Route path="/doctors/:id" element={<DoctorDetail />} />

            {/* Patient Routes */}
            <Route
              element={
                <ProtectedRoute roles={['PATIENT']}>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/patient/dashboard" element={<PatientDashboard />} />
              <Route path="/patient/appointments" element={<PatientAppointments />} />
              <Route path="/patient/prescriptions" element={<PatientPrescriptions />} />
              <Route path="/patient/payments" element={<PatientPayments />} />
              <Route path="/patient/chat" element={<PatientChat />} />
            </Route>

            {/* Doctor Routes */}
            <Route
              element={
                <ProtectedRoute roles={['DOCTOR']}>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/doctor/dashboard" element={<DoctorDashboard />} />
              <Route path="/doctor/appointments" element={<DoctorAppointments />} />
              <Route path="/doctor/profile" element={<DoctorProfile />} />
              <Route path="/doctor/availability" element={<DoctorAvailability />} />
              <Route path="/doctor/chat" element={<DoctorChat />} />
            </Route>

            {/* Admin Routes */}
            <Route
              element={
                <ProtectedRoute roles={['ADMIN']}>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/admin/dashboard" element={<AdminDashboard />} />
              <Route path="/admin/doctors" element={<DoctorApprovals />} />
              <Route path="/admin/users" element={<AdminUsers />} />
              <Route path="/admin/payments" element={<AdminPayments />} />
            </Route>

            {/* Notifications (all roles) */}
            <Route
              element={
                <ProtectedRoute roles={['PATIENT', 'DOCTOR', 'ADMIN']}>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/notifications" element={<Notifications />} />
            </Route>

            {/* 404 */}
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
