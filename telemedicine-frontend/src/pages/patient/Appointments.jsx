import { useState, useEffect, useCallback } from 'react';
import { getPatientAppointments, updateAppointmentStatus } from '../../services/api';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import PaymentModal from '../../components/payment/PaymentModal';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { FiCalendar, FiX, FiVideo, FiCreditCard, FiCheckCircle } from 'react-icons/fi';

const PatientAppointments = () => {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');
  const [payingAppt, setPayingAppt] = useState(null);

  const fetchAppointments = useCallback(async () => {
    try {
      const { data } = await getPatientAppointments();
      setAppointments(data);
    } catch {
      toast.error('Failed to load appointments');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Intentional on-mount load; the fetch setStates asynchronously (after await).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchAppointments();
  }, [fetchAppointments]);

  const handleCancel = async (id) => {
    if (!confirm('Cancel this appointment?')) return;
    try {
      await updateAppointmentStatus(id, 'CANCELLED');
      toast.success('Appointment cancelled');
      fetchAppointments();
    } catch {
      toast.error('Failed to cancel');
    }
  };

  const filtered = filter === 'ALL' ? appointments : appointments.filter((a) => a.status === filter);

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">My Appointments</h1>
        <div className="flex space-x-2 mt-3 sm:mt-0">
          {['ALL', 'PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED'].map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1.5 text-sm rounded-lg transition-colors ${
                filter === s ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {s === 'ALL' ? 'All' : s.charAt(0) + s.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl">
          <FiCalendar size={48} className="mx-auto text-gray-300 mb-4" />
          <p className="text-gray-500">No appointments found</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((appt) => (
            <div key={appt.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                    <span className="text-blue-600 font-bold">
                      {appt.doctor?.firstName?.[0]}{appt.doctor?.lastName?.[0]}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-800">
                      Dr. {appt.doctor?.firstName} {appt.doctor?.lastName}
                    </h3>
                    <p className="text-sm text-gray-500">
                      {appt.doctor?.doctorProfile?.specialization}
                    </p>
                    <p className="text-sm text-gray-400 mt-1">
                      {format(new Date(appt.date), 'EEEE, MMM dd, yyyy')} at {appt.time}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-3">
                  <span className={`px-3 py-1 rounded-full text-xs font-medium ${statusColors[appt.status]}`}>
                    {appt.status}
                  </span>
                  {appt.status !== 'CANCELLED' &&
                    (appt.payment?.status === 'COMPLETED' ? (
                      <span className="flex items-center space-x-1 bg-green-50 text-green-700 px-3 py-2 rounded-lg text-sm">
                        <FiCheckCircle size={14} />
                        <span>Paid</span>
                      </span>
                    ) : (
                      <button
                        onClick={() => setPayingAppt(appt)}
                        className="flex items-center space-x-1 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-blue-700"
                      >
                        <FiCreditCard size={14} />
                        <span>Pay ${appt.doctor?.doctorProfile?.fee ?? ''}</span>
                      </button>
                    ))}
                  {(appt.status === 'CONFIRMED' || appt.status === 'IN_PROGRESS') && (
                    <button className="flex items-center space-x-1 bg-green-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-green-700">
                      <FiVideo size={14} />
                      <span>Join Call</span>
                    </button>
                  )}
                  {appt.status === 'PENDING' && (
                    <button
                      onClick={() => handleCancel(appt.id)}
                      className="flex items-center space-x-1 bg-red-50 text-red-600 px-3 py-2 rounded-lg text-sm hover:bg-red-100"
                    >
                      <FiX size={14} />
                      <span>Cancel</span>
                    </button>
                  )}
                </div>
              </div>

              {appt.notes && (
                <div className="mt-3 pl-16 text-sm text-gray-500">
                  <span className="font-medium">Notes:</span> {appt.notes}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {payingAppt && (
        <PaymentModal
          appointment={payingAppt}
          amount={payingAppt.doctor?.doctorProfile?.fee ?? 0}
          onClose={() => setPayingAppt(null)}
          onSuccess={() => {
            setPayingAppt(null);
            fetchAppointments();
          }}
        />
      )}
    </div>
  );
};

export default PatientAppointments;
