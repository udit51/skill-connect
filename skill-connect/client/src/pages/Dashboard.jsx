import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Clock,
  FolderKanban,
  Inbox,
  Loader2,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api, { extractErrorMessage } from '../services/api';

const Dashboard = () => {
  const { user, refreshUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [workspaces, setWorkspaces] = useState([]);
  const [incoming, setIncoming] = useState([]);
  const [outgoing, setOutgoing] = useState([]);
  const [mySkillsCount, setMySkillsCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [activeTab, setActiveTab] = useState('incoming');

  const currentUserId = user?._id || user?.id;

  const fetchDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      const [wsRes, exRes, skRes] = await Promise.all([
        api.get('/workspaces'),
        api.get('/exchanges'),
        api.get('/skills/my'),
      ]);

      const wsList =
        wsRes.data?.workspaces || wsRes.data?.data?.workspaces || wsRes.data?.data || wsRes.data || [];
      setWorkspaces(Array.isArray(wsList) ? wsList : []);

      const exData = exRes.data?.data || exRes.data || {};
      if (Array.isArray(exData.incoming) || Array.isArray(exData.outgoing)) {
        setIncoming(exData.incoming || []);
        setOutgoing(exData.outgoing || []);
      } else {
        const allEx = exData.exchanges || (Array.isArray(exData) ? exData : []);
        setIncoming(
          allEx.filter((ex) => {
            const recId = ex.recipient?._id || ex.recipient;
            return currentUserId && String(recId) === String(currentUserId);
          })
        );
        setOutgoing(
          allEx.filter((ex) => {
            const sndId = ex.sender?._id || ex.sender;
            return currentUserId && String(sndId) === String(currentUserId);
          })
        );
      }

      const skList =
        skRes.data?.skills || skRes.data?.data?.skills || skRes.data?.data || skRes.data || [];
      setMySkillsCount(Array.isArray(skList) ? skList.length : 0);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load dashboard data'));
    } finally {
      setLoading(false);
    }
  }, [currentUserId, toast]);

  useEffect(() => {
    fetchDashboardData();
    refreshUser();
  }, [fetchDashboardData, refreshUser]);

  const handleAccept = async (exchangeId) => {
    try {
      setActionLoadingId(exchangeId);
      const res = await api.put(`/exchanges/${exchangeId}/accept`);
      const workspace =
        res.data?.workspace ||
        res.data?.data?.workspace ||
        res.data?.exchange?.workspace ||
        res.data?.data?.exchange?.workspace;
      toast.success('Exchange accepted! Collaborative workspace created.');
      await fetchDashboardData();
      const wsId = workspace?._id || workspace;
      if (wsId) {
        navigate(`/workspace/${wsId}`);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to accept exchange request'));
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleReject = async (exchangeId) => {
    try {
      setActionLoadingId(exchangeId);
      await api.put(`/exchanges/${exchangeId}/reject`);
      toast.info('Exchange request declined.');
      await fetchDashboardData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to decline exchange request'));
    } finally {
      setActionLoadingId(null);
    }
  };

  const activeWorkspaces = workspaces.filter((w) => w.status !== 'completed');
  const completedWorkspaces = workspaces.filter((w) => w.status === 'completed');
  const pendingIncomingCount = incoming.filter((r) => r.status === 'pending').length;

  const statusBadge = (status) => {
    if (status === 'accepted') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    if (status === 'rejected') return 'bg-rose-50 text-rose-700 border-rose-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Hero greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Welcome back, {user?.name?.split(' ')[0] || 'Collaborator'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage your active skill exchange workspaces and incoming requests.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/matches"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 shadow-sm transition-colors"
          >
            <Sparkles className="w-4 h-4" />
            Find Matches
          </Link>
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition-colors"
          >
            Explore Skills
          </Link>
        </div>
      </div>

      {/* Overview Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Reputation
            </p>
            <p className="text-2xl font-extrabold text-slate-900">
              {user?.reputationPoints ?? 0} <span className="text-sm font-medium text-slate-500">pts</span>
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
            <FolderKanban className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Active Workspaces
            </p>
            <p className="text-2xl font-extrabold text-slate-900">{activeWorkspaces.length}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Inbox className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Pending Requests
            </p>
            <p className="text-2xl font-extrabold text-slate-900">{pendingIncomingCount}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center gap-4 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Listed Skills / Completed
            </p>
            <p className="text-2xl font-extrabold text-slate-900">
              {mySkillsCount}{' '}
              <span className="text-sm font-medium text-slate-400">/ {completedWorkspaces.length}</span>
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 text-indigo-600 animate-spin" />
          <p className="text-sm text-slate-500">Loading your dashboard...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Workspaces column */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Your Workspaces</h2>
              <span className="text-xs font-medium text-slate-500">
                {workspaces.length} total
              </span>
            </div>

            {workspaces.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
                <FolderKanban className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <h3 className="text-sm font-bold text-slate-800">No workspaces yet</h3>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Send or accept a skill exchange request to automatically launch a collaborative workspace.
                </p>
                <Link
                  to="/matches"
                  className="inline-flex items-center gap-1.5 mt-4 px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100"
                >
                  Discover Skill Matches <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {workspaces.map((ws) => {
                  const isDone = ws.status === 'completed';
                  const participants = ws.participants || [];
                  return (
                    <Link
                      key={ws._id}
                      to={`/workspace/${ws._id}`}
                      className="block bg-white rounded-2xl border border-slate-200 p-5 hover:border-indigo-300 hover:shadow-md transition-all"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                                isDone
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-indigo-100 text-indigo-800'
                              }`}
                            >
                              {isDone ? 'Completed' : 'Active'}
                            </span>
                            <span className="text-xs text-slate-400 flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {ws.versions?.length || 0} versions
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-slate-900">
                            {ws.title || 'Skill Exchange Workspace'}
                          </h3>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600">
                          Open <ArrowRight className="w-3.5 h-3.5" />
                        </span>
                      </div>

                      <div className="mt-4 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-slate-400" />
                          <div className="flex flex-wrap gap-1.5">
                            {participants.map((p) => (
                              <span
                                key={p._id || p}
                                className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-medium"
                              >
                                {typeof p === 'object' ? p.name : 'Member'}
                              </span>
                            ))}
                          </div>
                        </div>
                        <span className="text-xs text-slate-400">
                          {participants.length}/3 members
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          {/* Exchange Requests column */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Exchange Requests</h2>
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('incoming')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    activeTab === 'incoming'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Incoming ({incoming.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('outgoing')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    activeTab === 'outgoing'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Outgoing ({outgoing.length})
                </button>
              </div>
            </div>

            {activeTab === 'incoming' ? (
              incoming.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
                  <Inbox className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-700">No incoming requests</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Add skills in your profile so others can request exchanges with you.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {incoming.map((req) => (
                    <div
                      key={req._id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {req.sender?.name || 'User'}
                          </p>
                          <p className="text-xs text-slate-500">{req.sender?.email}</p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize border ${statusBadge(
                            req.status
                          )}`}
                        >
                          {req.status}
                        </span>
                      </div>

                      {(req.offeredSkill || req.requestedSkill) && (
                        <div className="text-xs bg-slate-50 rounded-xl p-2.5 space-y-1 border border-slate-100">
                          {req.offeredSkill?.title && (
                            <p className="text-slate-700">
                              <span className="font-semibold text-emerald-700">Offers:</span>{' '}
                              {req.offeredSkill.title}
                            </p>
                          )}
                          {req.requestedSkill?.title && (
                            <p className="text-slate-700">
                              <span className="font-semibold text-indigo-700">Requests:</span>{' '}
                              {req.requestedSkill.title}
                            </p>
                          )}
                        </div>
                      )}

                      {req.message && (
                        <p className="text-xs text-slate-600 italic">&ldquo;{req.message}&rdquo;</p>
                      )}

                      {req.status === 'pending' && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleAccept(req._id)}
                            disabled={actionLoadingId === req._id}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50 transition-colors"
                          >
                            {actionLoadingId === req._id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Check className="w-3.5 h-3.5" />
                            )}
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => handleReject(req._id)}
                            disabled={actionLoadingId === req._id}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold disabled:opacity-50 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </button>
                        </div>
                      )}

                      {req.status === 'accepted' && req.workspace && (
                        <Link
                          to={`/workspace/${req.workspace._id || req.workspace}`}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                        >
                          Go to Workspace <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )
            ) : outgoing.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
                <Send className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">No outgoing requests</p>
                <p className="text-xs text-slate-500 mt-1">
                  Browse skills or matches to send your first exchange request.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {outgoing.map((req) => (
                  <div
                    key={req._id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          To: {req.recipient?.name || 'User'}
                        </p>
                        <p className="text-xs text-slate-500">{req.recipient?.email}</p>
                      </div>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize border ${statusBadge(
                          req.status
                        )}`}
                      >
                        {req.status}
                      </span>
                    </div>

                    {req.message && (
                      <p className="text-xs text-slate-600 italic">&ldquo;{req.message}&rdquo;</p>
                    )}

                    {req.status === 'accepted' && req.workspace && (
                      <Link
                        to={`/workspace/${req.workspace._id || req.workspace}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
                      >
                        Open Workspace <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
