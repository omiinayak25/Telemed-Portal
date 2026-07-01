// Static, fully-spelled Tailwind class strings so the compiler can see them.
// (Dynamic `bg-${color}-100` names are NOT detected by Tailwind and render blank.)

export const STAT_COLORS = {
  blue: { bg: 'bg-blue-100', text: 'text-blue-600' },
  green: { bg: 'bg-green-100', text: 'text-green-600' },
  purple: { bg: 'bg-purple-100', text: 'text-purple-600' },
  indigo: { bg: 'bg-indigo-100', text: 'text-indigo-600' },
  yellow: { bg: 'bg-yellow-100', text: 'text-yellow-600' },
};

export const STATUS_BADGE = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  CONFIRMED: 'bg-green-100 text-green-800',
  IN_PROGRESS: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-gray-100 text-gray-800',
  CANCELLED: 'bg-red-100 text-red-800',
};

export const PAYMENT_BADGE = {
  PENDING: 'bg-yellow-100 text-yellow-800',
  COMPLETED: 'bg-green-100 text-green-800',
  FAILED: 'bg-red-100 text-red-800',
  REFUNDED: 'bg-gray-100 text-gray-800',
};

export const ROLE_BADGE = {
  PATIENT: 'bg-blue-100 text-blue-800',
  DOCTOR: 'bg-green-100 text-green-800',
  ADMIN: 'bg-purple-100 text-purple-800',
};
