import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getPatientAppointments, getMyPrescriptions } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { FiCalendar, FiFileText, FiVideo, FiClock } from 'react-icons/fi';
import { format } from 'date-fns';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { STAT_COLORS, STATUS_BADGE } from '../../utils/uiClasses';

const PatientDashboard = () => {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getPatientAppointments(), getMyPrescriptions()])
      .then(([apptRes, prescRes]) => {
        setAppointments(apptRes.data);
        setPrescriptions(prescRes.data);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const upcomingAppointments = appointments.filter(
    (a) => a.status === 'PENDING' || a.status === 'CONFIRMED'
  );

  const stats = [
    { label: 'Total Appointments', value: appointments.length, icon: FiCalendar, color: 'blue' },
    { label: 'Upcoming', value: upcomingAppointments.length, icon: FiClock, color: 'green' },
    { label: 'Prescriptions', value: prescriptions.length, icon: FiFileText, color: 'purple' },
    { label: 'Completed', value: appointments.filter((a) => a.status === 'COMPLETED').length, icon: FiVideo, color: 'indigo' },
  ];

  const statusColors = STATUS_BADGE;

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-800">
          Welcome back, {user?.firstName}!
        </h1>
        <p className="text-gray-500 mt-1">Here's your health overview</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((s, i) => (
          <div key={i} className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
            <div className={`w-10 h-10 ${STAT_COLORS[s.color].bg} rounded-lg flex items-center justify-center mb-3`}>
              <s.icon className={STAT_COLORS[s.color].text} size={20} />
            </div>
            <p className="text-2xl font-bold text-gray-800">{s.value}</p>
            <p className="text-sm text-gray-500">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <div className="grid md:grid-cols-2 gap-4 mb-8">
        <Link
          to="/doctors"
          className="bg-blue-600 text-white rounded-xl p-6 hover:bg-blue-700 transition-colors"
        >
          <FiVideo size={24} className="mb-2" />
          <h3 className="font-semibold text-lg">Book Consultation</h3>
          <p className="text-blue-100 text-sm mt-1">Find a doctor and book an appointment</p>
        </Link>
        <Link
          to="/patient/prescriptions"
          className="bg-purple-600 text-white rounded-xl p-6 hover:bg-purple-700 transition-colors"
        >
          <FiFileText size={24} className="mb-2" />
          <h3 className="font-semibold text-lg">View Prescriptions</h3>
          <p className="text-purple-100 text-sm mt-1">Access your digital prescriptions</p>
        </Link>
      </div>

      {/* Recent Appointments */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100">
        <div className="p-5 border-b border-gray-100 flex justify-between items-center">
          <h2 className="text-lg font-semibold text-gray-800">Recent Appointments</h2>
          <Link to="/patient/appointments" className="text-sm text-blue-600 hover:underline">View All</Link>
        </div>
        <div className="divide-y divide-gray-100">
          {appointments.slice(0, 5).map((appt) => (
            <div key={appt.id} className="p-5 flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                  <span className="text-blue-600 font-semibold text-sm">
                    {appt.doctor?.firstName?.[0]}{appt.doctor?.lastName?.[0]}
                  </span>
                </div>
                <div>
                  <p className="font-medium text-gray-800">
                    Dr. {appt.doctor?.firstName} {appt.doctor?.lastName}
                  </p>
                  <p className="text-sm text-gray-500">
                    {format(new Date(appt.date), 'MMM dd, yyyy')} at {appt.time}
                  </p>
                </div>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${statusColors[appt.status]}`}>
                {appt.status}
              </span>
            </div>
          ))}
          {appointments.length === 0 && (
            <div className="p-8 text-center text-gray-400">No appointments yet</div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PatientDashboard;
