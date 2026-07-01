import { useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { FiBriefcase, FiDollarSign, FiSearch } from 'react-icons/fi';
import { useDoctors, useSpecializations } from '../hooks/useDoctors';

const DoctorsList = () => {
  const [selectedSpec, setSelectedSpec] = useState('');
  // Server state via TanStack Query (cached, deduped, auto-refetched).
  const { data: doctors = [], isLoading: loading } = useDoctors(selectedSpec);
  const { data: specializations = [] } = useSpecializations();

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-800">Find a Doctor</h1>
            <p className="text-gray-500 mt-1">Book an appointment with our expert doctors</p>
          </div>
          <div className="mt-4 md:mt-0 flex items-center space-x-3">
            <select
              value={selectedSpec}
              onChange={(e) => setSelectedSpec(e.target.value)}
              className="border border-gray-300 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-blue-500 outline-none bg-white"
            >
              <option value="">All Specializations</option>
              {specializations.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <LoadingSpinner />
        ) : doctors.length === 0 ? (
          <div className="text-center py-16">
            <FiSearch size={48} className="mx-auto text-gray-300 mb-4" />
            <p className="text-gray-500 text-lg">No doctors found</p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {doctors.map((doc) => (
              <div key={doc.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 hover:shadow-md transition-shadow">
                <div className="flex items-center space-x-4 mb-4">
                  <div className="w-14 h-14 bg-blue-100 rounded-full flex items-center justify-center">
                    <span className="text-blue-600 font-bold text-lg">
                      {doc.user.firstName[0]}{doc.user.lastName[0]}
                    </span>
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-800">
                      Dr. {doc.user.firstName} {doc.user.lastName}
                    </h3>
                    <p className="text-sm text-blue-600">{doc.specialization}</p>
                  </div>
                </div>

                <p className="text-sm text-gray-500 mb-4 line-clamp-2">{doc.bio || 'No bio available'}</p>

                <div className="flex items-center justify-between text-sm text-gray-500 mb-4">
                  <span className="flex items-center space-x-1">
                    <FiBriefcase size={14} />
                    <span>{doc.experience} yrs exp</span>
                  </span>
                  <span className="flex items-center space-x-1">
                    <FiDollarSign size={14} />
                    <span>${doc.fee}</span>
                  </span>
                </div>

                <p className="text-xs text-gray-400 mb-4">{doc.qualification}</p>

                <Link
                  to={`/doctors/${doc.id}`}
                  className="block w-full text-center bg-blue-600 text-white py-2.5 rounded-lg hover:bg-blue-700 transition-colors font-medium"
                >
                  Book Appointment
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default DoctorsList;
