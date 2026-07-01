import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../context/AuthContext';
import { io } from 'socket.io-client';
import { FiSend, FiMessageSquare } from 'react-icons/fi';
import { format } from 'date-fns';
import { refreshTokens } from '../../services/api';

/**
 * Reusable real-time chat panel. Shared by patient and doctor views.
 *
 * Props:
 *   contacts: Array<{ id: string, name: string }>  — people the current user can message
 *   loading:  boolean                              — contacts still loading
 */
const ChatRoom = ({ contacts = [], loading = false }) => {
  const { user } = useAuth();
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const socketRef = useRef(null);
  const selectedRef = useRef(null);
  const messagesEndRef = useRef(null);
  const refreshingRef = useRef(false);

  // Keep a ref of the open conversation so the socket listener always sees the latest value.
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useEffect(() => {
    if (!user?.id) return;
    // Socket authenticates with the JWT. The auth callback re-reads the token
    // on every (re)connect, so a refreshed token is picked up automatically.
    const s = io('/chat', {
      auth: (cb) => cb({ token: localStorage.getItem('token') }),
    });
    socketRef.current = s;

    s.on('newMessage', (msg) => {
      const open = selectedRef.current;
      // Only append if the message belongs to the conversation currently open.
      if (open && (msg.senderId === open.id || msg.receiverId === open.id)) {
        setMessages((prev) => [...prev, msg]);
      }
    });

    // Expired access token => handshake fails; refresh once, then socket.io's
    // auto-reconnect re-reads the fresh token via the auth callback above.
    s.on('connect_error', () => {
      const rt = localStorage.getItem('refreshToken');
      if (!rt || refreshingRef.current) return;
      refreshingRef.current = true;
      refreshTokens(rt)
        .then(({ data }) => {
          localStorage.setItem('token', data.accessToken);
          localStorage.setItem('refreshToken', data.refreshToken);
        })
        .catch(() => {})
        .finally(() => {
          refreshingRef.current = false;
        });
    });

    return () => s.disconnect();
  }, [user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const selectContact = (contact) => {
    setSelected(contact);
    setMessages([]);
    socketRef.current?.emit(
      'getMessages',
      { otherUserId: contact.id },
      (msgs) => setMessages(Array.isArray(msgs) ? msgs : []),
    );
  };

  const sendMessage = () => {
    const text = newMessage.trim();
    if (!text || !selected) return;
    socketRef.current?.emit('sendMessage', {
      receiverId: selected.id,
      message: text,
    });
    // Optimistic local echo so the sender sees it immediately.
    setMessages((prev) => [
      ...prev,
      { senderId: user.id, receiverId: selected.id, message: text, createdAt: new Date().toISOString() },
    ]);
    setNewMessage('');
  };

  const initials = (name) =>
    name.replace(/^Dr\.?\s*/i, '').split(' ').map((n) => n[0]).slice(0, 2).join('');

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-800 mb-6">Messages</h1>
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 flex" style={{ height: '70vh' }}>
        {/* Contacts */}
        <div className="w-72 border-r border-gray-100 overflow-y-auto">
          <div className="p-4 border-b border-gray-100">
            <h3 className="font-semibold text-gray-700">Conversations</h3>
          </div>
          {loading ? (
            <p className="p-4 text-sm text-gray-400">Loading...</p>
          ) : contacts.length === 0 ? (
            <p className="p-4 text-sm text-gray-400">No conversations yet</p>
          ) : (
            contacts.map((c) => (
              <div
                key={c.id}
                onClick={() => selectContact(c)}
                className={`p-4 cursor-pointer hover:bg-gray-50 border-b border-gray-50 ${
                  selected?.id === c.id ? 'bg-blue-50' : ''
                }`}
              >
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                    <span className="text-blue-600 font-semibold text-sm">{initials(c.name)}</span>
                  </div>
                  <span className="text-sm font-medium text-gray-800">{c.name}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Chat area */}
        <div className="flex-1 flex flex-col">
          {!selected ? (
            <div className="flex-1 flex items-center justify-center text-gray-400">
              <div className="text-center">
                <FiMessageSquare size={48} className="mx-auto mb-3" />
                <p>Select a conversation to start chatting</p>
              </div>
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-gray-100 bg-gray-50">
                <h3 className="font-semibold text-gray-800">{selected.name}</h3>
              </div>
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.length === 0 ? (
                  <p className="text-center text-sm text-gray-400 mt-8">
                    No messages yet. Say hello!
                  </p>
                ) : (
                  messages.map((msg, i) => (
                    <div
                      key={msg.id || i}
                      className={`flex ${msg.senderId === user.id ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-xs px-4 py-2 rounded-2xl text-sm ${
                          msg.senderId === user.id
                            ? 'bg-blue-600 text-white rounded-br-md'
                            : 'bg-gray-100 text-gray-800 rounded-bl-md'
                        }`}
                      >
                        <p>{msg.message}</p>
                        <p
                          className={`text-xs mt-1 ${
                            msg.senderId === user.id ? 'text-blue-200' : 'text-gray-400'
                          }`}
                        >
                          {format(new Date(msg.createdAt), 'HH:mm')}
                        </p>
                      </div>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>
              <div className="p-4 border-t border-gray-100">
                <div className="flex space-x-2">
                  <input
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                    placeholder="Type a message..."
                    className="flex-1 border border-gray-300 rounded-lg px-4 py-2.5 focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                  <button
                    onClick={sendMessage}
                    className="bg-blue-600 text-white px-4 rounded-lg hover:bg-blue-700"
                  >
                    <FiSend />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatRoom;
