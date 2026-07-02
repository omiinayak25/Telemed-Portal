import { useState, useEffect, useCallback } from 'react';
import { getDoctorAppointments, updateAppointmentStatus, createPrescription } from '../../services/api';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { FiCheck, FiX, FiVideo, FiFileText, FiPlus } from 'react-icons/fi';

const DoctorAppointments = () => {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');
  const [showPrescription, setShowPrescription] = useState(null);
  const [prescForm, setPrescForm] = useState({
    diagnosis: '',
    notes: '',
    medicines: [{ name: '', dosage: '', duration: '', instructions: '' }],
  });

  const fetchAppointments = useCallback(async () => {
    try {
      const { data } = await getDoctorAppointments();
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

  const handleStatusChange = async (id, status) => {
    try {
      await updateAppointmentStatus(id, status);
      toast.success(`Appointment ${status.toLowerCase()}`);
      fetchAppointments();
    } catch {
      toast.error('Failed to update status');
    }
  };

  const addMedicine = () => {
    setPrescForm({
      ...prescForm,
      medicines: [...prescForm.medicines, { name: '', dosage: '', duration: '', instructions: '' }],
    });
  };

  const updateMedicine = (index, field, value) => {
    const updated = [...prescForm.medicines];
    updated[index][field] = value;
    setPrescForm({ ...prescForm, medicines: updated });
  };

  const handlePrescription = async (appointmentId) => {
    try {
      await createPrescription({ appointmentId, ...prescForm });
      toast.success('Prescription created!');
      setShowPrescription(null);
      setPrescForm({ diagnosis: '', notes: '', medicines: [{ name: '', dosage: '', duration: '', instructions: '' }] });
      fetchAppointments();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create prescription');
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
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Appointments</h1>

      <div className="flex space-x-2 mb-6 overflow-x-auto">
        {['ALL', 'PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED'].map((s) => (
          <button
            key={s}
            onClick={() => setFilter(s)}
            className={`px-3 py-1.5 text-sm rounded-lg whitespace-nowrap ${
              filter === s ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {s === 'ALL' ? 'All' : s.replace('_', ' ')}
          </button>
        ))}
      </div>

      <div className="space-y-4">
        {filtered.map((appt) => (
          <div key={appt.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                  <span className="text-green-600 font-bold">
                    {appt.patient?.firstName?.[0]}{appt.patient?.lastName?.[0]}
                  </span>
                </div>
                <div>
                  <h3 className="font-semibold text-gray-800">
                    {appt.patient?.firstName} {appt.patient?.lastName}
                  </h3>
                  <p className="text-sm text-gray-500">
                    {format(new Date(appt.date), 'EEEE, MMM dd')} at {appt.time}
                  </p>
                  {appt.patient?.phone && (
                    <p className="text-xs text-gray-400">{appt.patient.phone}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <span className={`px-3 py-1 rounded-full text-xs font-medium ${statusColors[appt.status]}`}>
                  {appt.status}
                </span>

                {appt.status === 'PENDING' && (
                  <>
                    <button
                      onClick={() => handleStatusChange(appt.id, 'CONFIRMED')}
                      className="p-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-100"
                      title="Confirm"
                    >
                      <FiCheck />
                    </button>
                    <button
                      onClick={() => handleStatusChange(appt.id, 'CANCELLED')}
                      className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100"
                      title="Cancel"
                    >
                      <FiX />
                    </button>
                  </>
                )}

                {appt.status === 'CONFIRMED' && (
                  <button
                    onClick={() => handleStatusChange(appt.id, 'COMPLETED')}
                    className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
                  >
                    Complete
                  </button>
                )}

                {appt.status === 'COMPLETED' && !appt.prescription && (
                  <button
                    onClick={() => setShowPrescription(appt.id)}
                    className="flex items-center space-x-1 px-3 py-1.5 bg-purple-600 text-white rounded-lg text-sm hover:bg-purple-700"
                  >
                    <FiFileText size={14} />
                    <span>Prescribe</span>
                  </button>
                )}

                {appt.prescription && (
                  <span className="text-xs text-green-600 bg-green-50 px-2 py-1 rounded">
                    Prescribed
                  </span>
                )}
              </div>
            </div>

            {/* Prescription Form */}
            {showPrescription === appt.id && (
              <div className="mt-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
                <h4 className="font-semibold text-gray-700 mb-3">Write Prescription</h4>
                <div className="space-y-3">
                  <input
                    type="text"
                    placeholder="Diagnosis"
                    value={prescForm.diagnosis}
                    onChange={(e) => setPrescForm({ ...prescForm, diagnosis: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  />

                  {prescForm.medicines.map((med, i) => (
                    <div key={i} className="grid grid-cols-4 gap-2">
                      <input placeholder="Medicine" value={med.name} onChange={(e) => updateMedicine(i, 'name', e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none" />
                      <input placeholder="Dosage" value={med.dosage} onChange={(e) => updateMedicine(i, 'dosage', e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none" />
                      <input placeholder="Duration" value={med.duration} onChange={(e) => updateMedicine(i, 'duration', e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none" />
                      <input placeholder="Instructions" value={med.instructions} onChange={(e) => updateMedicine(i, 'instructions', e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none" />
                    </div>
                  ))}

                  <button onClick={addMedicine} className="text-sm text-blue-600 flex items-center space-x-1">
                    <FiPlus size={14} /> <span>Add Medicine</span>
                  </button>

                  <textarea
                    placeholder="Notes (optional)"
                    value={prescForm.notes}
                    onChange={(e) => setPrescForm({ ...prescForm, notes: e.target.value })}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none resize-none"
                    rows={2}
                  />

                  <div className="flex space-x-2">
                    <button
                      onClick={() => handlePrescription(appt.id)}
                      className="bg-purple-600 text-white px-4 py-2 rounded-lg text-sm hover:bg-purple-700"
                    >
                      Save Prescription
                    </button>
                    <button
                      onClick={() => setShowPrescription(null)}
                      className="bg-gray-200 text-gray-600 px-4 py-2 rounded-lg text-sm hover:bg-gray-300"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="text-center py-16 bg-white rounded-xl text-gray-400">
            No appointments found
          </div>
        )}
      </div>
    </div>
  );
};

export default DoctorAppointments;
