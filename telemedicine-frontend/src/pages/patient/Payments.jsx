import { useState, useEffect } from 'react';
import { getMyPayments } from '../../services/api';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { format } from 'date-fns';
import { FiCreditCard } from 'react-icons/fi';

const PatientPayments = () => {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getMyPayments()
      .then((res) => setPayments(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const statusColors = {
    PENDING: 'bg-yellow-100 text-yellow-800',
    COMPLETED: 'bg-green-100 text-green-800',
    FAILED: 'bg-red-100 text-red-800',
    REFUNDED: 'bg-gray-100 text-gray-800',
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Payment History</h1>

      {payments.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl">
          <FiCreditCard size={48} className="mx-auto text-gray-300 mb-4" />
          <p className="text-gray-500">No payments yet</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-sm overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Date</th>
                <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Doctor</th>
                <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Amount</th>
                <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Status</th>
                <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Transaction ID</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((pay) => (
                <tr key={pay.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="py-3 px-5 text-sm text-gray-600">
                    {format(new Date(pay.createdAt), 'MMM dd, yyyy')}
                  </td>
                  <td className="py-3 px-5 text-sm text-gray-800">
                    Dr. {pay.appointment?.doctor?.firstName} {pay.appointment?.doctor?.lastName}
                  </td>
                  <td className="py-3 px-5 text-sm font-semibold text-gray-800">${pay.amount}</td>
                  <td className="py-3 px-5">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColors[pay.status]}`}>
                      {pay.status}
                    </span>
                  </td>
                  <td className="py-3 px-5 text-sm text-gray-400 font-mono">
                    {pay.transactionId?.slice(0, 16)}...
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default PatientPayments;
