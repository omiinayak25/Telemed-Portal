import { useState, useEffect } from 'react';
import { getMyPrescriptions, downloadPrescriptionPdf } from '../../services/api';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { FiFileText, FiChevronDown, FiChevronUp, FiDownload } from 'react-icons/fi';

const PatientPrescriptions = () => {
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  useEffect(() => {
    getMyPrescriptions()
      .then((res) => setPrescriptions(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleDownload = async (presc) => {
    setDownloadingId(presc.id);
    try {
      const res = await downloadPrescriptionPdf(presc.id);
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `prescription-${presc.diagnosis.replace(/\s+/g, '-')}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Could not download prescription');
    } finally {
      setDownloadingId(null);
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-6">My Prescriptions</h1>

      {prescriptions.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl">
          <FiFileText size={48} className="mx-auto text-gray-300 mb-4" />
          <p className="text-gray-500">No prescriptions yet</p>
        </div>
      ) : (
        <div className="space-y-4">
          {prescriptions.map((presc) => (
            <div key={presc.id} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
              <div
                className="p-5 flex items-center justify-between cursor-pointer hover:bg-gray-50"
                onClick={() => setExpandedId(expandedId === presc.id ? null : presc.id)}
              >
                <div className="flex items-center space-x-4">
                  <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center">
                    <FiFileText className="text-purple-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-800">{presc.diagnosis}</h3>
                    <p className="text-sm text-gray-500">
                      Dr. {presc.appointment?.doctor?.firstName} {presc.appointment?.doctor?.lastName}
                      {' - '}
                      {format(new Date(presc.createdAt), 'MMM dd, yyyy')}
                    </p>
                  </div>
                </div>
                {expandedId === presc.id ? <FiChevronUp /> : <FiChevronDown />}
              </div>

              {expandedId === presc.id && (
                <div className="px-5 pb-5 border-t border-gray-100 pt-4">
                  <h4 className="font-medium text-gray-700 mb-3">Medicines</h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-gray-50">
                          <th className="text-left py-2 px-3 font-medium text-gray-600">Medicine</th>
                          <th className="text-left py-2 px-3 font-medium text-gray-600">Dosage</th>
                          <th className="text-left py-2 px-3 font-medium text-gray-600">Duration</th>
                          <th className="text-left py-2 px-3 font-medium text-gray-600">Instructions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(presc.medicines || []).map((med, i) => (
                          <tr key={i} className="border-t border-gray-100">
                            <td className="py-2 px-3 text-gray-800">{med.name}</td>
                            <td className="py-2 px-3 text-gray-600">{med.dosage}</td>
                            <td className="py-2 px-3 text-gray-600">{med.duration}</td>
                            <td className="py-2 px-3 text-gray-500">{med.instructions}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {presc.notes && (
                    <div className="mt-4 p-3 bg-yellow-50 rounded-lg">
                      <p className="text-sm text-yellow-800">
                        <span className="font-medium">Doctor's Notes:</span> {presc.notes}
                      </p>
                    </div>
                  )}
                  <div className="mt-4 flex justify-end">
                    <button
                      onClick={() => handleDownload(presc)}
                      disabled={downloadingId === presc.id}
                      className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-60"
                    >
                      <FiDownload />
                      {downloadingId === presc.id ? 'Generating...' : 'Download PDF'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default PatientPrescriptions;
