import { useState, useEffect } from 'react';
import { getDoctorAppointments } from '../../services/api';
import ChatRoom from '../../components/chat/ChatRoom';

const DoctorChat = () => {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getDoctorAppointments()
      .then((res) => {
        const seen = new Set();
        const unique = [];
        res.data.forEach((a) => {
          if (a.patientId && !seen.has(a.patientId)) {
            seen.add(a.patientId);
            unique.push({ id: a.patientId, name: `${a.patient?.firstName} ${a.patient?.lastName}` });
          }
        });
        setContacts(unique);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return <ChatRoom contacts={contacts} loading={loading} />;
};

export default DoctorChat;
