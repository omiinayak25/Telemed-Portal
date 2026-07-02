import { useState, useEffect, useCallback } from 'react';
import { getPendingDoctors, approveDoctor, rejectDoctor } from '../../services/api';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import { FiCheck, FiX, FiUser } from 'react-icons/fi';
import { format } from 'date-fns';

const DoctorApprovals = () => {
  const [doctors, setDoctors] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchDoctors = useCallback(async () => {
    try {
      const { data } = await getPendingDoctors();
      setDoctors(data);
    } catch {
      toast.error('Failed to load pending doctors');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Intentional on-mount load; the fetch setStates asynchronously (after await).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchDoctors();
  }, [fetchDoctors]);

  const handleApprove = async (id) => {
    try {
      await approveDoctor(id);
      toast.success('Doctor approved!');
      fetchDoctors();
    } catch {
      toast.error('Failed to approve');
    }
  };

  const handleReject = async (id) => {
    if (!confirm('Reject this doctor?')) return;
    try {
      await rejectDoctor(id);
      toast.success('Doctor rejected');
      fetchDoctors();
    } catch {
      toast.error('Failed to reject');
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Doctor Approvals</h1>

      {doctors.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl">
          <FiCheck size={48} className="mx-auto text-green-400 mb-4" />
          <p className="text-gray-500 text-lg">No pending approvals</p>
        </div>
      ) : (
        <div className="space-y-4">
          {doctors.map((doc) => (
            <div key={doc.id} className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <div className="flex items-start justify-between">
                <div className="flex items-start space-x-4">
                  <div className="w-14 h-14 bg-blue-100 rounded-full flex items-center justify-center">
                    <FiUser className="text-blue-600" size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-800">
                      Dr. {doc.user?.firstName} {doc.user?.lastName}
                    </h3>
                    <p className="text-sm text-gray-500">{doc.user?.email}</p>
                    <div className="mt-3 grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
                      <div>
                        <span className="text-gray-400">Specialization: </span>
                        <span className="text-gray-700 font-medium">{doc.specialization}</span>
                      </div>
                      <div>
                        <span className="text-gray-400">Experience: </span>
                        <span className="text-gray-700 font-medium">{doc.experience} years</span>
                      </div>
                      <div>
                        <span className="text-gray-400">Qualification: </span>
                        <span className="text-gray-700 font-medium">{doc.qualification}</span>
                      </div>
                      <div>
                        <span className="text-gray-400">Fee: </span>
                        <span className="text-gray-700 font-medium">${doc.fee}</span>
                      </div>
                    </div>
                    {doc.bio && (
                      <p className="mt-2 text-sm text-gray-500">{doc.bio}</p>
                    )}
                    <p className="mt-2 text-xs text-gray-400">
                      Applied: {format(new Date(doc.user?.createdAt), 'MMM dd, yyyy')}
                    </p>
                  </div>
                </div>

                <div className="flex space-x-2">
                  <button
                    onClick={() => handleApprove(doc.id)}
                    className="flex items-center space-x-1 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700"
                  >
                    <FiCheck /> <span>Approve</span>
                  </button>
                  <button
                    onClick={() => handleReject(doc.id)}
                    className="flex items-center space-x-1 bg-red-50 text-red-600 px-4 py-2 rounded-lg hover:bg-red-100"
                  >
                    <FiX /> <span>Reject</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default DoctorApprovals;
