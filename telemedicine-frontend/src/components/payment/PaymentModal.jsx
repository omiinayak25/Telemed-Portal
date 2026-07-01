import { useState } from 'react';
import { createPaymentIntent, confirmPayment } from '../../services/api';
import toast from 'react-hot-toast';
import { FiX, FiCreditCard, FiLock } from 'react-icons/fi';

/**
 * Payment modal — collects card details and runs the full payment flow:
 *   create-intent  ->  confirm.
 * Works with real Stripe keys (backend) or in demo mode when none are configured.
 */
const PaymentModal = ({ appointment, amount, onClose, onSuccess }) => {
  const [processing, setProcessing] = useState(false);
  const [card, setCard] = useState({ number: '', expiry: '', cvc: '', name: '' });

  const formatNumber = (v) =>
    v.replace(/\D/g, '').slice(0, 16).replace(/(.{4})/g, '$1 ').trim();
  const formatExpiry = (v) => {
    const d = v.replace(/\D/g, '').slice(0, 4);
    return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  };

  const valid =
    card.number.replace(/\s/g, '').length === 16 &&
    /^\d{2}\/\d{2}$/.test(card.expiry) &&
    card.cvc.length >= 3 &&
    card.name.trim().length > 0;

  const handlePay = async (e) => {
    e.preventDefault();
    if (!valid) {
      toast.error('Please enter valid card details');
      return;
    }
    setProcessing(true);
    try {
      // 1. Create the payment intent on the backend
      const { data } = await createPaymentIntent({
        appointmentId: appointment.id,
        amount,
      });
      // 2. Confirm the payment (marks it COMPLETED)
      await confirmPayment(data.payment.transactionId);
      toast.success('Payment successful!');
      onSuccess();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Payment failed. Please try again.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <h2 className="text-lg font-bold text-gray-800 flex items-center gap-2">
            <FiCreditCard className="text-blue-600" /> Complete Payment
          </h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <FiX size={20} />
          </button>
        </div>

        {/* Summary */}
        <div className="p-5 bg-blue-50 m-5 rounded-xl">
          <p className="text-sm text-gray-600">
            Consultation with Dr. {appointment.doctor?.firstName} {appointment.doctor?.lastName}
          </p>
          <p className="text-3xl font-bold text-gray-800 mt-1">${amount}</p>
        </div>

        {/* Card form */}
        <form onSubmit={handlePay} className="px-5 pb-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Cardholder Name</label>
            <input
              type="text"
              value={card.name}
              onChange={(e) => setCard({ ...card, name: e.target.value })}
              placeholder="John Doe"
              className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Card Number</label>
            <input
              type="text"
              inputMode="numeric"
              value={card.number}
              onChange={(e) => setCard({ ...card, number: formatNumber(e.target.value) })}
              placeholder="4242 4242 4242 4242"
              className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
            />
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-600 mb-1">Expiry</label>
              <input
                type="text"
                inputMode="numeric"
                value={card.expiry}
                onChange={(e) => setCard({ ...card, expiry: formatExpiry(e.target.value) })}
                placeholder="MM/YY"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
              />
            </div>
            <div className="flex-1">
              <label className="block text-sm font-medium text-gray-600 mb-1">CVC</label>
              <input
                type="text"
                inputMode="numeric"
                value={card.cvc}
                onChange={(e) => setCard({ ...card, cvc: e.target.value.replace(/\D/g, '').slice(0, 4) })}
                placeholder="123"
                className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={processing}
            className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-60 flex items-center justify-center gap-2"
          >
            <FiLock size={16} />
            {processing ? 'Processing...' : `Pay $${amount}`}
          </button>
          <p className="text-xs text-gray-400 text-center flex items-center justify-center gap-1">
            <FiLock size={11} /> Secured payment. Test card: 4242 4242 4242 4242
          </p>
        </form>
      </div>
    </div>
  );
};

export default PaymentModal;
