import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  FiHome, FiCalendar, FiFileText, FiCreditCard, FiUser,
  FiUsers, FiCheckCircle, FiSettings, FiMessageSquare, FiClock,
  FiBarChart2
} from 'react-icons/fi';

const Sidebar = () => {
  const { user } = useAuth();
  const location = useLocation();

  const patientLinks = [
    { to: '/patient/dashboard', label: 'Dashboard', icon: FiHome },
    { to: '/doctors', label: 'Find Doctors', icon: FiUsers },
    { to: '/patient/appointments', label: 'Appointments', icon: FiCalendar },
    { to: '/patient/prescriptions', label: 'Prescriptions', icon: FiFileText },
    { to: '/patient/payments', label: 'Payments', icon: FiCreditCard },
    { to: '/patient/chat', label: 'Messages', icon: FiMessageSquare },
  ];

  const doctorLinks = [
    { to: '/doctor/dashboard', label: 'Dashboard', icon: FiHome },
    { to: '/doctor/appointments', label: 'Appointments', icon: FiCalendar },
    { to: '/doctor/availability', label: 'Availability', icon: FiClock },
    { to: '/doctor/chat', label: 'Messages', icon: FiMessageSquare },
    { to: '/doctor/profile', label: 'My Profile', icon: FiUser },
  ];

  const adminLinks = [
    { to: '/admin/dashboard', label: 'Dashboard', icon: FiHome },
    { to: '/admin/doctors', label: 'Doctor Approvals', icon: FiCheckCircle },
    { to: '/admin/users', label: 'Manage Users', icon: FiUsers },
    { to: '/admin/payments', label: 'Payments', icon: FiCreditCard },
  ];

  const links = user?.role === 'ADMIN' ? adminLinks :
    user?.role === 'DOCTOR' ? doctorLinks : patientLinks;

  return (
    <aside className="w-64 bg-white shadow-lg min-h-[calc(100vh-64px)] hidden lg:block">
      <div className="p-4">
        <div className="mb-6 p-4 bg-blue-50 rounded-lg">
          <p className="text-sm text-gray-500">Welcome,</p>
          <p className="font-semibold text-gray-800">{user?.firstName} {user?.lastName}</p>
          <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full mt-1 inline-block">
            {user?.role}
          </span>
        </div>

        <nav className="space-y-1">
          {links.map((link) => {
            const isActive = location.pathname === link.to;
            return (
              <Link
                key={link.to}
                to={link.to}
                className={`flex items-center space-x-3 px-4 py-3 rounded-lg transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                <link.icon size={18} />
                <span className="text-sm font-medium">{link.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
};

export default Sidebar;
