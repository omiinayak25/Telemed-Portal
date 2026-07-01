import { useState, useEffect } from 'react';
import { setAvailability, getMyAvailability } from '../../services/api';
import toast from 'react-hot-toast';
import { FiClock, FiPlus } from 'react-icons/fi';

const days = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

const DoctorAvailability = () => {
  const [slots, setSlots] = useState([]);
  const [form, setForm] = useState({ day: 'MONDAY', startTime: '09:00', endTime: '17:00' });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getMyAvailability()
      .then((res) => setSlots(res.data))
      .catch(console.error);
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await setAvailability(form);
      toast.success('Availability updated!');
      const { data } = await getMyAvailability();
      setSlots(data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to set availability');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Manage Availability</h1>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Add Slot */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 className="font-semibold text-gray-800 mb-4">Set Availability</h3>
          <form onSubmit={handleAdd} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Day</label>
              <select
                value={form.day}
                onChange={(e) => setForm({ ...form, day: e.target.value })}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 outline-none focus:ring-2 focus:ring-blue-500"
              >
                {days.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Start Time</label>
                <input
                  type="time"
                  value={form.startTime}
                  onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">End Time</label>
                <input
                  type="time"
                  value={form.endTime}
                  onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2.5 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center space-x-2 bg-blue-600 text-white px-4 py-2.5 rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              <FiPlus /> <span>{loading ? 'Saving...' : 'Set Availability'}</span>
            </button>
          </form>
        </div>

        {/* Current Slots */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
          <h3 className="font-semibold text-gray-800 mb-4">Current Schedule</h3>
          {slots.length === 0 ? (
            <div className="text-center py-8 text-gray-400">
              <FiClock size={32} className="mx-auto mb-2" />
              <p>No availability set</p>
            </div>
          ) : (
            <div className="space-y-3">
              {days.map((day) => {
                const daySlots = slots.filter((s) => s.day === day);
                if (daySlots.length === 0) return null;
                return (
                  <div key={day} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                    <span className="font-medium text-gray-700 text-sm w-24">{day}</span>
                    <div className="flex flex-wrap gap-2">
                      {daySlots.map((s) => (
                        <span key={s.id} className="text-sm bg-blue-100 text-blue-700 px-3 py-1 rounded-full">
                          {s.startTime} - {s.endTime}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DoctorAvailability;
