import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getDoctorAppointments } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { FiCalendar, FiClock, FiCheckCircle, FiUsers } from 'react-icons/fi';
import { format } from 'date-fns';
import LoadingSpinner from '../../components/common/LoadingSpinner';

const DoctorDashboard = () => {
  const { user } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDoctorAppointments()
      .then((res) => setAppointments(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const today = new Date().toDateString();
  const todayAppts = appointments.filter((a) => new Date(a.date).toDateString() === today);
  const pending = appointments.filter((a) => a.status === 'PENDING');
  const completed = appointments.filter((a) => a.status === 'COMPLETED');

  const stats = [
    { label: 'Today\'s Appointments', value: todayAppts.length, icon: FiClock, bg: 'bg-blue-50', color: 'text-blue-600' },
    { label: 'Pending', value: pending.length, icon: FiCalendar, bg: 'bg-yellow-50', color: 'text-yellow-600' },
    { label: 'Completed', value: completed.length, icon: FiCheckCircle, bg: 'bg-green-50', color: 'text-green-600' },
    { label: 'Total Patients', value: new Set(appointments.map((a) => a.patientId)).size, icon: FiUsers, bg: 'bg-purple-50', color: 'text-purple-600' },
  ];

  const statusColors = {
    PENDING: 'bg-yellow-100 text-yellow-800',
    CONFIRMED: 'bg-green-100 text-green-800',
    IN_PROGRESS: 'bg-blue-100 text-blue-800',
    COMPLETED: 'bg-gray-100 text-gray-800',
    CANCELLED: 'bg-red-100 text-red-800',
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-800">
          Welcome, Dr. {user?.firstName}!
        </h1>
        <p className="text-gray-500 mt-1">Here's your practice overview</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {stats.map((s, i) => (
          <div key={i} className="bg-white rounded-xl p-5 shadow-sm border border-gray-100">
            <div className={`w-10 h-10 ${s.bg} rounded-lg flex items-center justify-center mb-3`}>
              <s.icon className={s.color} size={20} />
            </div>
            <p className="text-2xl font-bold text-gray-800">{s.value}</p>
            <p className="text-sm text-gray-500">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Today's Appointments */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100">
        <div className="p-5 border-b border-gray-100 flex justify-between items-center">
          <h2 className="text-lg font-semibold text-gray-800">Today's Appointments</h2>
          <Link to="/doctor/appointments" className="text-sm text-blue-600 hover:underline">View All</Link>
        </div>
        <div className="divide-y divide-gray-100">
          {todayAppts.length === 0 ? (
            <div className="p-8 text-center text-gray-400">No appointments today</div>
          ) : (
            todayAppts.map((appt) => (
              <div key={appt.id} className="p-5 flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                    <span className="text-green-600 font-semibold text-sm">
                      {appt.patient?.firstName?.[0]}{appt.patient?.lastName?.[0]}
                    </span>
                  </div>
                  <div>
                    <p className="font-medium text-gray-800">
                      {appt.patient?.firstName} {appt.patient?.lastName}
                    </p>
                    <p className="text-sm text-gray-500">
                      {appt.time} - {format(new Date(appt.date), 'MMM dd, yyyy')}
                    </p>
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-medium ${statusColors[appt.status]}`}>
                  {appt.status}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default DoctorDashboard;
