import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Loader2, X } from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';

const ExchangeRequestModal = ({
  isOpen,
  onClose,
  targetSkill,
  targetUser,
  onSuccess,
}) => {
  const { toast } = useToast();
  const [myOfferedSkills, setMyOfferedSkills] = useState([]);
  const [selectedOfferedId, setSelectedOfferedId] = useState('');
  const [message, setMessage] = useState('');
  const [loadingSkills, setLoadingSkills] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const fetchMySkills = async () => {
      try {
        setLoadingSkills(true);
        const res = await api.get('/skills/my');
        const list = res.data?.skills || res.data?.data?.skills || res.data?.data || res.data || [];
        const offered = Array.isArray(list) ? list.filter((s) => s.type === 'offer') : [];
        if (active) {
          setMyOfferedSkills(offered);
          if (offered.length > 0) setSelectedOfferedId(offered[0]._id);
        }
      } catch {
        // Non-blocking: user can still send request with a message even if offered skills fail to load
      } finally {
        if (active) setLoadingSkills(false);
      }
    };
    fetchMySkills();
    return () => {
      active = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const recipient = targetUser || (typeof targetSkill?.user === 'object' ? targetSkill.user : null);
  const recipientId = recipient?._id || recipient?.id || targetSkill?.user;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!recipientId) {
      toast.error('Cannot determine recipient for this exchange.');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        recipientId,
        recipient: recipientId,
        message: message.trim() || `Hi! I'd love to collaborate and exchange skills.`,
      };
      if (targetSkill?._id) {
        if (targetSkill.type === 'offer') {
          payload.requestedSkillId = targetSkill._id;
          payload.requestedSkill = targetSkill._id;
        } else {
          payload.offeredSkillId = targetSkill._id;
        }
      }
      if (selectedOfferedId) {
        payload.offeredSkillId = selectedOfferedId;
        payload.offeredSkill = selectedOfferedId;
      }

      await api.post('/exchanges', payload);
      toast.success('Exchange request sent!');
      setMessage('');
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to send exchange request'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Request Skill Exchange</h3>
              {recipient?.name && (
                <p className="text-xs text-slate-500">With {recipient.name}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {targetSkill && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">
                {targetSkill.type === 'offer' ? 'Skill Requested' : 'Skill They Want'}
              </p>
              <p className="text-sm font-bold text-slate-900">{targetSkill.title}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {targetSkill.category} • {targetSkill.proficiency}
              </p>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Skill You Offer in Return (optional)
            </label>
            {loadingSkills ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 py-2">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading your offered skills...
              </div>
            ) : myOfferedSkills.length > 0 ? (
              <select
                value={selectedOfferedId}
                onChange={(e) => setSelectedOfferedId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">-- Select a skill --</option>
                {myOfferedSkills.map((sk) => (
                  <option key={sk._id} value={sk._id}>
                    {sk.title} ({sk.proficiency})
                  </option>
                ))}
              </select>
            ) : (
              <p className="text-xs text-slate-500 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                You haven&apos;t added any offered skills yet. You can still send a request with a message!
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1.5">
              Introduction Message
            </label>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share what you'd like to learn or build together..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Send Request
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ExchangeRequestModal;
