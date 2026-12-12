import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import api, { extractErrorMessage } from '../services/api';

const ChatBox = ({ workspaceId, initialMessages = [] }) => {
  const { user } = useAuth();
  const { socket, connected } = useSocket();
  const { toast } = useToast();
  const [messages, setMessages] = useState(initialMessages);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    setMessages(Array.isArray(initialMessages) ? initialMessages : []);
  }, [initialMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (!socket || !workspaceId) return;

    const handleReceiveMessage = (incoming) => {
      const msg = incoming?.message && typeof incoming.message === 'object' ? incoming.message : incoming;
      if (!msg) return;
      const msgWorkspace = msg.workspace?._id || msg.workspace || incoming?.workspaceId;
      if (msgWorkspace && String(msgWorkspace) !== String(workspaceId)) return;

      setMessages((prev) => {
        if (msg._id && prev.some((m) => m._id === msg._id)) {
          return prev;
        }
        return [...prev, msg];
      });
    };

    socket.on('receive_message', handleReceiveMessage);
    return () => {
      socket.off('receive_message', handleReceiveMessage);
    };
  }, [socket, workspaceId]);

  const handleSend = async (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !workspaceId) return;

    setText('');

    if (socket && connected) {
      socket.emit('send_message', { workspaceId, text: trimmed });
      return;
    }

    // Fallback to REST API if socket is temporarily disconnected
    try {
      setSending(true);
      const res = await api.post(`/workspaces/${workspaceId}/messages`, { text: trimmed });
      const created = res.data?.message || res.data?.data?.message || res.data?.data || res.data;
      if (created && (created.text || created._id)) {
        setMessages((prev) => {
          if (created._id && prev.some((m) => m._id === created._id)) return prev;
          return [...prev, created];
        });
      }
    } catch (err) {
      setText(trimmed);
      toast.error(extractErrorMessage(err, 'Failed to send message'));
    } finally {
      setSending(false);
    }
  };

  const currentUserId = user?._id || user?.id;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 flex flex-col h-[520px] lg:h-[600px] overflow-hidden shadow-sm">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900">Workspace Chat</h3>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full ${
            connected ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
          }`}
        >
          {connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
          {connected ? 'Live' : 'Offline'}
        </span>
      </div>

      {/* Messages list */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar bg-slate-50/40">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4">
            <MessageSquare className="w-8 h-8 text-slate-300 mb-2" />
            <p className="text-sm font-medium text-slate-500">No messages yet</p>
            <p className="text-xs text-slate-400 mt-1">
              Start collaborating by saying hello to your peers.
            </p>
          </div>
        ) : (
          messages.map((msg, idx) => {
            const senderObj = typeof msg.sender === 'object' ? msg.sender : null;
            const senderId = senderObj?._id || senderObj?.id || msg.sender;
            const isOwn = currentUserId && String(senderId) === String(currentUserId);
            const senderName = senderObj?.name || msg.senderName || 'Collaborator';
            const timeStr = msg.createdAt
              ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : '';

            return (
              <div
                key={msg._id || `${idx}-${msg.createdAt}`}
                className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
              >
                <div className="flex items-center gap-1.5 mb-1 px-1">
                  <span className="text-[11px] font-semibold text-slate-600">
                    {isOwn ? 'You' : senderName}
                  </span>
                  {timeStr && <span className="text-[10px] text-slate-400">{timeStr}</span>}
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed break-words shadow-sm ${
                    isOwn
                      ? 'bg-indigo-600 text-white rounded-br-sm'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input form */}
      <form onSubmit={handleSend} className="p-3 border-t border-slate-200 bg-white flex gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a message..."
          className="flex-1 px-3.5 py-2 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
          maxLength={2000}
        />
        <button
          type="submit"
          disabled={sending || !text.trim()}
          className="inline-flex items-center justify-center px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};

export default ChatBox;
