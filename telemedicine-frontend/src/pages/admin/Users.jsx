import { useState, useEffect, useCallback } from 'react';
import { getAllUsers, toggleUserStatus } from '../../services/api';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import { format } from 'date-fns';

const AdminUsers = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('');

  const fetchUsers = useCallback(async () => {
    try {
      const { data } = await getAllUsers(roleFilter || undefined);
      setUsers(data);
    } catch {
      toast.error('Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [roleFilter]);

  useEffect(() => {
    // Intentional on-mount / filter-change load; setStates asynchronously.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchUsers();
  }, [fetchUsers]);

  const handleToggle = async (id) => {
    try {
      await toggleUserStatus(id);
      toast.success('Status updated');
      fetchUsers();
    } catch {
      toast.error('Failed to update status');
    }
  };

  const roleColors = {
    PATIENT: 'bg-blue-100 text-blue-800',
    DOCTOR: 'bg-green-100 text-green-800',
    ADMIN: 'bg-purple-100 text-purple-800',
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-800">Manage Users</h1>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="border border-gray-300 rounded-lg px-4 py-2 outline-none focus:ring-2 focus:ring-blue-500"
        >
          <option value="">All Roles</option>
          <option value="PATIENT">Patients</option>
          <option value="DOCTOR">Doctors</option>
          <option value="ADMIN">Admins</option>
        </select>
      </div>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="bg-gray-50 border-b border-gray-100">
              <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Name</th>
              <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Email</th>
              <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Role</th>
              <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Joined</th>
              <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Status</th>
              <th className="text-left py-3 px-5 text-sm font-medium text-gray-600">Action</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-gray-100 hover:bg-gray-50">
                <td className="py-3 px-5 text-sm font-medium text-gray-800">
                  {u.firstName} {u.lastName}
                </td>
                <td className="py-3 px-5 text-sm text-gray-600">{u.email}</td>
                <td className="py-3 px-5">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${roleColors[u.role]}`}>
                    {u.role}
                  </span>
                </td>
                <td className="py-3 px-5 text-sm text-gray-500">
                  {format(new Date(u.createdAt), 'MMM dd, yyyy')}
                </td>
                <td className="py-3 px-5">
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${u.isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                    {u.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="py-3 px-5">
                  <button
                    onClick={() => handleToggle(u.id)}
                    className={`text-sm px-3 py-1 rounded-lg ${u.isActive ? 'bg-red-50 text-red-600 hover:bg-red-100' : 'bg-green-50 text-green-600 hover:bg-green-100'}`}
                  >
                    {u.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default AdminUsers;
