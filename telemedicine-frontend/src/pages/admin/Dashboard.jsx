import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getAdminDashboard } from '../../services/api';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { FiUsers, FiCalendar, FiDollarSign, FiAlertCircle } from 'react-icons/fi';
import { format } from 'date-fns';

const AdminDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAdminDashboard()
      .then((res) => setData(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner />;

  const stats = [
    { label: 'Total Patients', value: data?.totalPatients || 0, icon: FiUsers, bg: 'bg-blue-50', color: 'text-blue-600' },
    { label: 'Total Doctors', value: data?.totalDoctors || 0, icon: FiUsers, bg: 'bg-green-50', color: 'text-green-600' },
    { label: 'Appointments', value: data?.totalAppointments || 0, icon: FiCalendar, bg: 'bg-purple-50', color: 'text-purple-600' },
    { label: 'Revenue', value: `$${data?.totalRevenue || 0}`, icon: FiDollarSign, bg: 'bg-yellow-50', color: 'text-yellow-600' },
  ];

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-800">Admin Dashboard</h1>
        <p className="text-gray-500 mt-1">Platform overview and management</p>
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

      {/* Pending Approvals Alert */}
      {data?.pendingDoctors > 0 && (
        <div className="mb-6 p-4 bg-orange-50 border border-orange-200 rounded-xl flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <FiAlertCircle className="text-orange-600" size={20} />
            <span className="text-orange-800 font-medium">
              {data.pendingDoctors} doctor(s) pending approval
            </span>
          </div>
          <Link to="/admin/doctors" className="text-sm text-orange-600 hover:underline font-medium">
            Review Now
          </Link>
        </div>
      )}

      {/* Recent Appointments */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-100">
        <div className="p-5 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-gray-800">Recent Appointments</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50">
                <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Patient</th>
                <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Doctor</th>
                <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Date</th>
                <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Status</th>
              </tr>
            </thead>
            <tbody>
              {data?.recentAppointments?.map((appt) => (
                <tr key={appt.id} className="border-t border-gray-100">
                  <td className="py-3 px-5 text-sm text-gray-800">
                    {appt.patient?.firstName} {appt.patient?.lastName}
                  </td>
                  <td className="py-3 px-5 text-sm text-gray-800">
                    Dr. {appt.doctor?.firstName} {appt.doctor?.lastName}
                  </td>
                  <td className="py-3 px-5 text-sm text-gray-500">
                    {format(new Date(appt.date), 'MMM dd, yyyy')}
                  </td>
                  <td className="py-3 px-5">
                    <span className="text-xs font-medium px-2 py-1 rounded-full bg-blue-100 text-blue-800">
                      {appt.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
