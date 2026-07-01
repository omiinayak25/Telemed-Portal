import { Link } from 'react-router-dom';
import Navbar from '../components/layout/Navbar';
import { FiVideo, FiFileText, FiShield, FiClock, FiUsers, FiHeart } from 'react-icons/fi';

const features = [
  { icon: FiVideo, title: 'Video Consultations', desc: 'Connect with doctors from the comfort of your home via secure video calls.' },
  { icon: FiFileText, title: 'E-Prescriptions', desc: 'Receive digital prescriptions and download them as PDF anytime.' },
  { icon: FiShield, title: 'Secure & Private', desc: 'Your medical data is encrypted and protected with industry standards.' },
  { icon: FiClock, title: 'Easy Scheduling', desc: 'Book appointments with available doctors in just a few clicks.' },
  { icon: FiUsers, title: 'Expert Doctors', desc: 'Access verified and experienced doctors across multiple specializations.' },
  { icon: FiHeart, title: 'Health Records', desc: 'Store and access your medical records, reports, and history online.' },
];

const Landing = () => {
  return (
    <div className="min-h-screen bg-white">
      <Navbar />

      {/* Hero Section */}
      <section className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white">
        <div className="max-w-7xl mx-auto px-4 py-20 sm:py-28">
          <div className="max-w-3xl">
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold leading-tight">
              Your Health, <br />
              <span className="text-blue-200">Just a Click Away</span>
            </h1>
            <p className="mt-6 text-lg text-blue-100 max-w-xl">
              Connect with experienced doctors, book appointments, get prescriptions,
              and manage your health — all from one platform.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Link
                to="/register"
                className="bg-white text-blue-600 px-8 py-3 rounded-lg font-semibold hover:bg-blue-50 transition-colors"
              >
                Get Started Free
              </Link>
              <Link
                to="/doctors"
                className="border-2 border-white text-white px-8 py-3 rounded-lg font-semibold hover:bg-white/10 transition-colors"
              >
                Find a Doctor
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="py-12 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
          <div>
            <p className="text-3xl font-bold text-blue-600">50+</p>
            <p className="text-gray-500 mt-1">Expert Doctors</p>
          </div>
          <div>
            <p className="text-3xl font-bold text-blue-600">10K+</p>
            <p className="text-gray-500 mt-1">Patients Served</p>
          </div>
          <div>
            <p className="text-3xl font-bold text-blue-600">15+</p>
            <p className="text-gray-500 mt-1">Specializations</p>
          </div>
          <div>
            <p className="text-3xl font-bold text-blue-600">4.9</p>
            <p className="text-gray-500 mt-1">User Rating</p>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="py-20">
        <div className="max-w-7xl mx-auto px-4">
          <div className="text-center mb-14">
            <h2 className="text-3xl font-bold text-gray-800">Why Choose MediConnect?</h2>
            <p className="text-gray-500 mt-3 max-w-2xl mx-auto">
              Everything you need for quality healthcare, accessible from anywhere.
            </p>
          </div>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((f, i) => (
              <div key={i} className="p-6 bg-white rounded-xl border border-gray-100 hover:shadow-lg transition-shadow">
                <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                  <f.icon className="text-blue-600" size={24} />
                </div>
                <h3 className="text-lg font-semibold text-gray-800 mb-2">{f.title}</h3>
                <p className="text-gray-500 text-sm">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-16 bg-blue-600">
        <div className="max-w-4xl mx-auto text-center px-4">
          <h2 className="text-3xl font-bold text-white mb-4">Ready to Get Started?</h2>
          <p className="text-blue-100 mb-8">
            Join thousands of patients and doctors on MediConnect.
          </p>
          <Link
            to="/register"
            className="inline-block bg-white text-blue-600 px-10 py-4 rounded-lg font-semibold hover:bg-blue-50 transition-colors"
          >
            Create Free Account
          </Link>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 py-10">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p className="text-xl font-bold text-white mb-2">
            <span className="text-blue-400">Medi</span>Connect
          </p>
          <p className="text-sm">Telemedicine Platform - MCA Final Year Project</p>
          <p className="text-xs mt-4">&copy; 2026 MediConnect. All rights reserved.</p>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
