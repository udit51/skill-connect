import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  Award,
  CheckCircle2,
  Loader2,
  Sparkles,
  Users,
} from 'lucide-react';
import { useToast } from '../context/ToastContext';
import api, { extractErrorMessage } from '../services/api';

const Matches = () => {
  const { toast } = useToast();
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState(null);
  const [sentIds, setSentIds] = useState({});

  const fetchMatches = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get('/exchanges/matches');
      const list =
        res.data?.matches || res.data?.data?.matches || res.data?.data || res.data || [];
      setMatches(Array.isArray(list) ? list : []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load skill matches'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchMatches();
  }, [fetchMatches]);

  const handleOneClickRequest = async (match) => {
    const matchUser = match.user || match;
    const recipientId = matchUser?._id || matchUser?.id;
    if (!recipientId) return;

    const offeredList =
      match.matchedOfferedSkills || match.matchingOfferedSkills || match.offeredSkills || match.theyOffer || [];
    const myOfferedList = match.myOfferedSkillsMatched || [];

    const requestedSkill = offeredList[0]?._id || offeredList[0];
    const offeredSkill = myOfferedList[0]?._id || myOfferedList[0];

    try {
      setSendingId(recipientId);
      const payload = {
        recipientId,
        recipient: recipientId,
        message: `Hi ${matchUser.name || ''}! We have a great skill match. Let's collaborate in a workspace!`,
      };
      if (requestedSkill) {
        payload.requestedSkillId = requestedSkill;
        payload.requestedSkill = requestedSkill;
      }
      if (offeredSkill) {
        payload.offeredSkillId = offeredSkill;
        payload.offeredSkill = offeredSkill;
      }

      await api.post('/exchanges', payload);
      setSentIds((prev) => ({ ...prev, [recipientId]: true }));
      toast.success(`Exchange request sent to ${matchUser.name || 'user'}!`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to send exchange request'));
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            Automated Skill Matching
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Your Best Skill Matches
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Peers whose offered skills match what you want to learn — including mutual matches.
          </p>
        </div>
        <Link
          to="/profile"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 self-start"
        >
          Update My Skills
        </Link>
      </div>

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 text-indigo-600 animate-spin" />
          <p className="text-sm text-slate-500">Finding your top skill matches...</p>
        </div>
      ) : matches.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center max-w-2xl mx-auto">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">No automated matches found yet</h3>
          <p className="text-sm text-slate-500 mt-1">
            Add more skills you offer and skills you want to learn on your Profile to unlock instant matches.
          </p>
          <div className="mt-5 flex items-center justify-center gap-3">
            <Link
              to="/profile"
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
            >
              Add Skills to Profile
            </Link>
            <Link
              to="/explore"
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold hover:bg-slate-200"
            >
              Browse All Skills
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {matches.map((match, idx) => {
            const matchUser = match.user || match;
            const uid = matchUser?._id || matchUser?.id || idx;
            const offeredSkills =
              match.matchedOfferedSkills || match.matchingOfferedSkills || match.offeredSkills || match.theyOffer || [];
            const wantedSkills =
              match.matchedWantedSkills || match.matchingWantedSkills || match.wantedSkills || match.theyWant || [];
            const isMutual = Boolean(match.isMutual || match.mutual || (offeredSkills.length && wantedSkills.length));
            const alreadySent = Boolean(sentIds[uid]);

            return (
              <div
                key={uid}
                className={`bg-white rounded-2xl border p-5 flex flex-col justify-between shadow-sm transition-all hover:shadow-md ${
                  isMutual ? 'border-indigo-300 ring-1 ring-indigo-100' : 'border-slate-200'
                }`}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white font-bold text-base flex items-center justify-center shrink-0">
                        {(matchUser?.name || 'U').charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-bold text-slate-900 truncate">
                          {matchUser?.name || 'Collaborator'}
                        </h3>
                        <p className="text-xs text-amber-600 font-semibold flex items-center gap-1">
                          <Award className="w-3.5 h-3.5" />
                          {matchUser?.reputationPoints ?? 0} reputation pts
                        </p>
                      </div>
                    </div>

                    {isMutual && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-indigo-100 text-indigo-800 shrink-0">
                        <Sparkles className="w-3 h-3" />
                        Mutual
                      </span>
                    )}
                  </div>

                  {matchUser?.bio && (
                    <p className="text-xs text-slate-600 line-clamp-2">{matchUser.bio}</p>
                  )}

                  {offeredSkills.length > 0 && (
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 mb-1.5">
                        They Offer (Matches Your Wants)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {offeredSkills.map((sk) => (
                          <span
                            key={sk._id || sk.title || sk}
                            className="inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium"
                          >
                            {sk.title || sk}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {wantedSkills.length > 0 && (
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 mb-1.5">
                        They Want (You Can Teach)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {wantedSkills.map((sk) => (
                          <span
                            key={sk._id || sk.title || sk}
                            className="inline-flex items-center px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-medium"
                          >
                            {sk.title || sk}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-4 mt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => handleOneClickRequest(match)}
                    disabled={sendingId === uid || alreadySent}
                    className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                      alreadySent
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-default'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm disabled:opacity-50'
                    }`}
                  >
                    {sendingId === uid ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Sending Request...
                      </>
                    ) : alreadySent ? (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        Request Sent
                      </>
                    ) : (
                      <>
                        <ArrowLeftRight className="w-4 h-4" />
                        Send Exchange Request
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Matches;
