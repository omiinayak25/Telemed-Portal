import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { FiLogOut, FiUser, FiBell, FiMenu, FiX } from 'react-icons/fi';
import { useState } from 'react';

const Navbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getDashboardLink = () => {
    if (!user) return '/';
    switch (user.role) {
      case 'ADMIN': return '/admin/dashboard';
      case 'DOCTOR': return '/doctor/dashboard';
      case 'PATIENT': return '/patient/dashboard';
      default: return '/';
    }
  };

  return (
    <nav className="bg-white shadow-md sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <Link to={getDashboardLink()} className="flex items-center space-x-2">
            <span className="text-2xl font-bold text-blue-600">Medi</span>
            <span className="text-2xl font-bold text-gray-800">Connect</span>
          </Link>

          {/* Desktop Nav */}
          <div className="hidden md:flex items-center space-x-6">
            {!user ? (
              <>
                <Link to="/doctors" className="text-gray-600 hover:text-blue-600">Find Doctors</Link>
                <Link to="/login" className="text-gray-600 hover:text-blue-600">Login</Link>
                <Link to="/register" className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700">
                  Register
                </Link>
              </>
            ) : (
              <>
                <Link to={getDashboardLink()} className="text-gray-600 hover:text-blue-600">Dashboard</Link>
                {user.role === 'PATIENT' && (
                  <>
                    <Link to="/doctors" className="text-gray-600 hover:text-blue-600">Find Doctors</Link>
                    <Link to="/patient/appointments" className="text-gray-600 hover:text-blue-600">Appointments</Link>
                  </>
                )}
                {user.role === 'DOCTOR' && (
                  <>
                    <Link to="/doctor/appointments" className="text-gray-600 hover:text-blue-600">Appointments</Link>
                    <Link to="/doctor/profile" className="text-gray-600 hover:text-blue-600">My Profile</Link>
                  </>
                )}
                <Link to="/notifications" className="text-gray-600 hover:text-blue-600 relative">
                  <FiBell size={20} />
                </Link>
                <div className="flex items-center space-x-3">
                  <span className="text-sm text-gray-600">
                    {user.firstName} {user.lastName}
                  </span>
                  <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
                    {user.role}
                  </span>
                  <button onClick={handleLogout} className="text-red-500 hover:text-red-700">
                    <FiLogOut size={20} />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Mobile menu button */}
          <button className="md:hidden" onClick={() => setMobileOpen(!mobileOpen)}>
            {mobileOpen ? <FiX size={24} /> : <FiMenu size={24} />}
          </button>
        </div>

        {/* Mobile Nav */}
        {mobileOpen && (
          <div className="md:hidden pb-4 space-y-2">
            {!user ? (
              <>
                <Link to="/doctors" className="block py-2 text-gray-600" onClick={() => setMobileOpen(false)}>Find Doctors</Link>
                <Link to="/login" className="block py-2 text-gray-600" onClick={() => setMobileOpen(false)}>Login</Link>
                <Link to="/register" className="block py-2 text-blue-600 font-semibold" onClick={() => setMobileOpen(false)}>Register</Link>
              </>
            ) : (
              <>
                <Link to={getDashboardLink()} className="block py-2 text-gray-600" onClick={() => setMobileOpen(false)}>Dashboard</Link>
                <button onClick={handleLogout} className="block py-2 text-red-500">Logout</button>
              </>
            )}
          </div>
        )}
      </div>
    </nav>
  );
};

export default Navbar;
