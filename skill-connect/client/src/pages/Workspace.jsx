import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Loader2,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import ChatBox from '../components/ChatBox';
import WorkspaceEditor from '../components/WorkspaceEditor';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import api, { extractErrorMessage } from '../services/api';

const Workspace = () => {
  const { id } = useParams();
  const { user, refreshUser } = useAuth();
  const { socket, connected } = useSocket();
  const { toast } = useToast();

  const [workspace, setWorkspace] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState(false);

  // Invite 3rd user state
  const [inviteQuery, setInviteQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [inviting, setInviting] = useState(false);

  const currentUserId = user?._id || user?.id;
  const completedToastShownRef = useRef(false);

  useEffect(() => {
    completedToastShownRef.current = false;
  }, [id]);

  const fetchWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get(`/workspaces/${id}`);
      const data = res.data?.data || res.data || {};
      const ws = data.workspace || (data._id ? data : null);
      const msgs = data.messages || res.data?.messages || ws?.messages || [];
      setWorkspace(ws);
      setMessages(Array.isArray(msgs) ? msgs : []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load workspace'));
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  // Socket.io room join/leave + real-time workspace event notifications
  useEffect(() => {
    if (!socket || !connected || !id) return;

    socket.emit('join_workspace', { workspaceId: id });

    const handleVersionUpdated = (payload) => {
      if (payload?.workspaceId && String(payload.workspaceId) !== String(id)) return;
      if (payload?.workspace) {
        setWorkspace(payload.workspace);
      } else {
        fetchWorkspace();
      }
      const actorName =
        payload?.restoredBy?.name ||
        payload?.authorName ||
        payload?.version?.author?.name ||
        'A collaborator';
      const actionVerb = payload?.action === 'restored' ? 'restored a workspace version' : 'saved a new workspace version';
      toast.info(`${actorName} ${actionVerb}!`);
    };

    const handleMemberInvited = (payload) => {
      if (payload?.workspaceId && String(payload.workspaceId) !== String(id)) return;
      if (payload?.workspace) {
        setWorkspace(payload.workspace);
      } else {
        fetchWorkspace();
      }
      const invitedName = payload?.invitedUser?.name || payload?.memberName || 'A new peer';
      toast.success(`${invitedName} joined the workspace!`);
    };

    const handleWorkspaceCompleted = (payload) => {
      if (payload?.workspaceId && String(payload.workspaceId) !== String(id)) return;
      if (payload?.workspace) {
        setWorkspace(payload.workspace);
      } else {
        setWorkspace((prev) => (prev ? { ...prev, status: 'completed' } : prev));
      }
      const pts = payload?.pointsAwarded || payload?.reputationPointsAwarded || 50;
      const completedById = payload?.completedBy?._id || payload?.completedBy;
      const isSelf =
        completedById && currentUserId && String(completedById) === String(currentUserId);
      if (!isSelf || !completedToastShownRef.current) {
        completedToastShownRef.current = true;
        toast.success(`Exchange marked completed! All participants earned +${pts} reputation points!`);
      }
      refreshUser();
    };

    socket.on('version_updated', handleVersionUpdated);
    socket.on('member_invited', handleMemberInvited);
    socket.on('workspace_completed', handleWorkspaceCompleted);

    return () => {
      socket.emit('leave_workspace', { workspaceId: id });
      socket.off('version_updated', handleVersionUpdated);
      socket.off('member_invited', handleMemberInvited);
      socket.off('workspace_completed', handleWorkspaceCompleted);
    };
  }, [socket, connected, id, currentUserId, fetchWorkspace, refreshUser, toast]);

  // Search users to invite
  useEffect(() => {
    const q = inviteQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        setSearchingUsers(true);
        const res = await api.get('/auth/users', { params: { q } });
        const usersList =
          res.data?.users || res.data?.data?.users || res.data?.data || res.data || [];
        const existingIds = new Set(
          (workspace?.participants || []).map((p) => String(p._id || p))
        );
        setSearchResults(
          (Array.isArray(usersList) ? usersList : []).filter(
            (u) => !existingIds.has(String(u._id || u.id))
          )
        );
      } catch {
        setSearchResults([]);
      } finally {
        setSearchingUsers(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [inviteQuery, workspace?.participants]);

  const handleInviteUser = async ({ userId, email }) => {
    try {
      setInviting(true);
      const payload = userId ? { userId } : { email };
      const res = await api.post(`/workspaces/${id}/invite`, payload);
      const updated = res.data?.workspace || res.data?.data?.workspace || res.data?.data || res.data;
      if (updated && updated._id) {
        setWorkspace(updated);
      } else {
        await fetchWorkspace();
      }
      setInviteQuery('');
      setSearchResults([]);
      toast.success('3rd participant invited to workspace!');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to invite user'));
    } finally {
      setInviting(false);
    }
  };

  const handleInviteSubmit = (e) => {
    e.preventDefault();
    const val = inviteQuery.trim();
    if (!val) return;
    if (val.includes('@')) {
      handleInviteUser({ email: val });
    } else if (searchResults.length > 0) {
      handleInviteUser({ userId: searchResults[0]._id || searchResults[0].id });
    } else {
      handleInviteUser({ userId: val });
    }
  };

  const handleCompleteWorkspace = async () => {
    try {
      setCompleting(true);
      const res = await api.post(`/workspaces/${id}/complete`);
      const updated = res.data?.workspace || res.data?.data?.workspace || res.data?.data || res.data;
      if (updated && updated._id) {
        setWorkspace(updated);
      } else {
        setWorkspace((prev) => (prev ? { ...prev, status: 'completed' } : prev));
      }
      const pts = res.data?.pointsAwarded || res.data?.data?.pointsAwarded || 50;
      if (!completedToastShownRef.current) {
        completedToastShownRef.current = true;
        toast.success(`Exchange completed! You earned +${pts} reputation points!`);
      }
      await refreshUser();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to mark workspace completed'));
    } finally {
      setCompleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
        <p className="text-sm text-slate-500">Opening collaborative workspace...</p>
      </div>
    );
  }

  if (!workspace) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h2 className="text-xl font-bold text-slate-900">Workspace not found</h2>
        <p className="text-sm text-slate-500 mt-1">
          You may not have access to this workspace or it no longer exists.
        </p>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 mt-5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Dashboard
        </Link>
      </div>
    );
  }

  const participants = workspace.participants || [];
  const isCompleted = workspace.status === 'completed';
  const canInviteThird = !isCompleted && participants.length < 3;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Top Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Dashboard
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                {workspace.title || 'Collaborative Workspace'}
              </h1>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase ${
                  isCompleted
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-indigo-100 text-indigo-800'
                }`}
              >
                {isCompleted ? 'Completed' : 'Active'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isCompleted ? (
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">
                <Award className="w-4 h-4 text-emerald-600" />
                Exchange Completed (+50 Reputation Pts Earned)
              </div>
            ) : (
              <button
                type="button"
                onClick={handleCompleteWorkspace}
                disabled={completing}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm disabled:opacity-50 transition-colors"
              >
                {completing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                Mark Exchange Completed (+50 pts)
              </button>
            )}
          </div>
        </div>

        {/* Participants & Invite 3rd User */}
        <div className="pt-4 border-t border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400 mr-1">
              <Users className="w-4 h-4" />
              Participants ({participants.length}/3):
            </span>
            {participants.map((p) => {
              const pObj = typeof p === 'object' ? p : { _id: p, name: 'Member' };
              const isSelf = currentUserId && String(pObj._id || pObj.id) === String(currentUserId);
              return (
                <div
                  key={pObj._id || pObj.id}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200"
                >
                  <div className="w-6 h-6 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
                    {(pObj.name || 'U').charAt(0).toUpperCase()}
                  </div>
                  <div className="text-xs">
                    <span className="font-semibold text-slate-800">
                      {pObj.name} {isSelf && '(You)'}
                    </span>
                    {typeof pObj.reputationPoints === 'number' && (
                      <span className="text-amber-600 ml-1.5 font-medium">
                        {pObj.reputationPoints} pts
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {canInviteThird && (
            <div className="relative w-full lg:w-96">
              <form onSubmit={handleInviteSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={inviteQuery}
                    onChange={(e) => setInviteQuery(e.target.value)}
                    placeholder="Invite 3rd user by name or email..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs sm:text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={inviting || !inviteQuery.trim()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50 shrink-0"
                >
                  {inviting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <UserPlus className="w-3.5 h-3.5" />
                  )}
                  Invite 3rd User
                </button>
              </form>

              {(searchingUsers || searchResults.length > 0) && (
                <div className="absolute left-0 right-0 mt-1 bg-white rounded-xl border border-slate-200 shadow-lg z-20 max-h-48 overflow-y-auto">
                  {searchingUsers ? (
                    <div className="p-3 text-xs text-slate-500 flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" /> Searching users...
                    </div>
                  ) : (
                    searchResults.map((u) => (
                      <button
                        key={u._id || u.id}
                        type="button"
                        onClick={() => handleInviteUser({ userId: u._id || u.id })}
                        className="w-full px-3 py-2 text-left hover:bg-indigo-50 flex items-center justify-between border-b last:border-b-0 border-slate-100"
                      >
                        <div>
                          <p className="text-xs font-semibold text-slate-900">{u.name}</p>
                          <p className="text-[11px] text-slate-500">{u.email}</p>
                        </div>
                        <span className="text-[11px] font-semibold text-indigo-600">Invite</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Main Collaborative Grid: Editor + Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <WorkspaceEditor
            workspaceId={id}
            initialContent={workspace.content || ''}
            versions={workspace.versions || []}
            isCompleted={isCompleted}
            onWorkspaceUpdated={(updated) => setWorkspace(updated)}
          />
        </div>
        <div className="lg:col-span-4">
          <ChatBox workspaceId={id} initialMessages={messages} />
        </div>
      </div>
    </div>
  );
};

export default Workspace;
