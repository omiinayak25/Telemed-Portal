import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { verifyEmail } from '../../services/api';

const VerifyEmail = () => {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  // Initial status derived from token presence (avoids sync setState in effect).
  const [status, setStatus] = useState(token ? 'verifying' : 'error');

  useEffect(() => {
    if (!token) return;
    verifyEmail(token)
      .then(() => setStatus('success'))
      .catch(() => setStatus('error'));
  }, [token]);

  const messages = {
    verifying: 'Verifying your email…',
    success: 'Your email has been verified. You can now use all features.',
    error: 'This verification link is invalid or has expired.',
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8 text-center">
        <h1 className="text-2xl font-bold text-gray-800 mb-3">Email Verification</h1>
        <p className="text-gray-600 mb-6">{messages[status]}</p>
        <Link
          to="/login"
          className="inline-block bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700"
        >
          Go to Login
        </Link>
      </div>
    </div>
  );
};

export default VerifyEmail;
