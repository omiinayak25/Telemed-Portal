import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getDoctor, bookAppointment } from '../services/api';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/layout/Navbar';
import LoadingSpinner from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import { FiBriefcase, FiDollarSign, FiCalendar, FiClock, FiAward } from 'react-icons/fi';

const DoctorDetail = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [doctor, setDoctor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [form, setForm] = useState({ date: '', time: '', notes: '' });

  useEffect(() => {
    getDoctor(id)
      .then((res) => setDoctor(res.data))
      .catch(() => toast.error('Doctor not found'))
      .finally(() => setLoading(false));
  }, [id]);

  const timeSlots = [
    '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
    '12:00', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
  ];

  const handleBook = async (e) => {
    e.preventDefault();
    if (!user) {
      toast.error('Please login to book an appointment');
      navigate('/login');
      return;
    }
    setBooking(true);
    try {
      await bookAppointment({
        doctorId: doctor.user.id,
        date: form.date,
        time: form.time,
        notes: form.notes,
      });
      toast.success('Appointment booked successfully!');
      navigate('/patient/appointments');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Booking failed');
    } finally {
      setBooking(false);
    }
  };

  if (loading) return <><Navbar /><LoadingSpinner /></>;
  if (!doctor) return <><Navbar /><div className="text-center py-20 text-gray-500">Doctor not found</div></>;

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-5xl mx-auto px-4 py-8">
        <div className="grid lg:grid-cols-3 gap-8">
          {/* Doctor Info */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center space-x-4 mb-6">
                <div className="w-20 h-20 bg-blue-100 rounded-full flex items-center justify-center">
                  <span className="text-blue-600 font-bold text-2xl">
                    {doctor.user.firstName[0]}{doctor.user.lastName[0]}
                  </span>
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-gray-800">
                    Dr. {doctor.user.firstName} {doctor.user.lastName}
                  </h1>
                  <p className="text-blue-600 font-medium">{doctor.specialization}</p>
                  <p className="text-sm text-gray-500">{doctor.qualification}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 mb-6">
                <div className="text-center p-3 bg-blue-50 rounded-lg">
                  <FiBriefcase className="mx-auto text-blue-600 mb-1" />
                  <p className="text-sm font-semibold text-gray-800">{doctor.experience} Years</p>
                  <p className="text-xs text-gray-500">Experience</p>
                </div>
                <div className="text-center p-3 bg-green-50 rounded-lg">
                  <FiDollarSign className="mx-auto text-green-600 mb-1" />
                  <p className="text-sm font-semibold text-gray-800">${doctor.fee}</p>
                  <p className="text-xs text-gray-500">Consultation</p>
                </div>
                <div className="text-center p-3 bg-purple-50 rounded-lg">
                  <FiAward className="mx-auto text-purple-600 mb-1" />
                  <p className="text-sm font-semibold text-gray-800">Verified</p>
                  <p className="text-xs text-gray-500">Approved</p>
                </div>
              </div>

              {doctor.bio && (
                <div className="mb-6">
                  <h3 className="font-semibold text-gray-800 mb-2">About</h3>
                  <p className="text-gray-600 text-sm">{doctor.bio}</p>
                </div>
              )}

              {doctor.availabilities?.length > 0 && (
                <div>
                  <h3 className="font-semibold text-gray-800 mb-3">Availability</h3>
                  <div className="flex flex-wrap gap-2">
                    {doctor.availabilities.map((a) => (
                      <span key={a.id} className="px-3 py-1.5 bg-gray-100 rounded-lg text-sm text-gray-600">
                        {a.day}: {a.startTime} - {a.endTime}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Booking Form */}
          <div>
            <div className="bg-white rounded-xl shadow-sm p-6 sticky top-20">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Book Appointment</h3>
              <form onSubmit={handleBook} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <FiCalendar className="inline mr-1" /> Date
                  </label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    min={new Date().toISOString().split('T')[0]}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2.5 focus:ring-2 focus:ring-blue-500 outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    <FiClock className="inline mr-1" /> Time
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {timeSlots.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setForm({ ...form, time: t })}
                        className={`py-2 text-sm rounded-lg border transition-colors ${
                          form.time === t
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'border-gray-300 hover:border-blue-400'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Notes (Optional)</label>
                  <textarea
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    rows={3}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                    placeholder="Describe your symptoms..."
                  />
                </div>

                <div className="bg-gray-50 rounded-lg p-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Consultation Fee</span>
                    <span className="font-semibold text-gray-800">${doctor.fee}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={booking || !form.date || !form.time}
                  className="w-full bg-blue-600 text-white py-3 rounded-lg hover:bg-blue-700 transition-colors font-medium disabled:opacity-50"
                >
                  {booking ? 'Booking...' : 'Confirm Booking'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DoctorDetail;
