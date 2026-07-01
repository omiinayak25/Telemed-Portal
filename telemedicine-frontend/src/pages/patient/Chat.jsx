import { useState, useEffect } from 'react';
import { getPatientAppointments } from '../../services/api';
import ChatRoom from '../../components/chat/ChatRoom';

const PatientChat = () => {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getPatientAppointments()
      .then((res) => {
        const seen = new Set();
        const unique = [];
        res.data.forEach((a) => {
          if (a.doctorId && !seen.has(a.doctorId)) {
            seen.add(a.doctorId);
            unique.push({ id: a.doctorId, name: `Dr. ${a.doctor?.firstName} ${a.doctor?.lastName}` });
          }
        });
        setContacts(unique);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  return <ChatRoom contacts={contacts} loading={loading} />;
};

export default PatientChat;
