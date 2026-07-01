import { useState, useEffect } from 'react';
import { getAllPayments } from '../../services/api';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import { format } from 'date-fns';

const AdminPayments = () => {
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getAllPayments()
      .then((res) => setPayments(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const totalRevenue = payments
    .filter((p) => p.status === 'COMPLETED')
    .reduce((sum, p) => sum + p.amount, 0);

  const statusColors = {
    PENDING: 'bg-yellow-100 text-yellow-800',
    COMPLETED: 'bg-green-100 text-green-800',
    FAILED: 'bg-red-100 text-red-800',
    REFUNDED: 'bg-gray-100 text-gray-800',
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Payment Management</h1>
        <div className="bg-green-50 border border-green-200 px-4 py-2 rounded-lg">
          <span className="text-sm text-green-600">Total Revenue: </span>
          <span className="font-bold text-green-700">${totalRevenue.toFixed(2)}</span>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-100">
              <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Date</th>
              <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Patient</th>
              <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Doctor</th>
              <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Amount</th>
              <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Status</th>
              <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Transaction</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((pay) => (
              <tr key={pay.id} className="border-t border-gray-100 hover:bg-gray-50">
                <td className="py-3 px-5 text-sm text-gray-600">
                  {format(new Date(pay.createdAt), 'MMM dd, yyyy')}
                </td>
                <td className="py-3 px-5 text-sm text-gray-800">
                  {pay.user?.firstName} {pay.user?.lastName}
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
                <td className="py-3 px-5 text-xs text-gray-400 font-mono">
                  {pay.transactionId?.slice(0, 20)}...
                </td>
              </tr>
            ))}
            {payments.length === 0 && (
              <tr>
                <td colSpan="6" className="py-8 text-center text-gray-400">No payments yet</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminPayments;
