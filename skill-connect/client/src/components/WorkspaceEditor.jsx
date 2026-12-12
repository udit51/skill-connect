import React, { useEffect, useRef, useState } from 'react';
import {
  Clock,
  Code2,
  GitCommit,
  History,
  Loader2,
  RotateCcw,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import api, { extractErrorMessage } from '../services/api';

const WorkspaceEditor = ({
  workspaceId,
  initialContent = '',
  versions = [],
  isCompleted = false,
  onWorkspaceUpdated,
}) => {
  const { user } = useAuth();
  const { socket, connected } = useSocket();
  const { toast } = useToast();

  const [content, setContent] = useState(initialContent);
  const [savingDraft, setSavingDraft] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [commitMessage, setCommitMessage] = useState('');
  const [showCommitBox, setShowCommitBox] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [liveSyncAuthor, setLiveSyncAuthor] = useState(null);

  const debounceRef = useRef(null);
  const syncTimeoutRef = useRef(null);
  const currentUserId = user?._id || user?.id;

  useEffect(() => {
    setContent(initialContent || '');
  }, [initialContent]);

  useEffect(() => {
    if (!socket || !workspaceId) return;

    const handleWorkspaceEdited = (payload) => {
      if (!payload) return;
      if (payload.workspaceId && String(payload.workspaceId) !== String(workspaceId)) return;
      const editorId =
        payload.editor?._id || payload.userId || payload.editedBy?._id || payload.editedBy;
      if (editorId && currentUserId && String(editorId) === String(currentUserId)) return;

      if (typeof payload.content === 'string') {
        setContent(payload.content);
        const editorName =
          payload.editor?.name || payload.userName || payload.editedBy?.name || 'Collaborator';
        setLiveSyncAuthor(editorName);
        if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = setTimeout(() => setLiveSyncAuthor(null), 2500);
      }
    };

    socket.on('workspace_edited', handleWorkspaceEdited);
    return () => {
      socket.off('workspace_edited', handleWorkspaceEdited);
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
    };
  }, [socket, workspaceId, currentUserId]);

  const handleContentChange = (e) => {
    const nextVal = e.target.value;
    setContent(nextVal);

    if (socket && connected && workspaceId) {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        socket.emit('workspace_edit', { workspaceId, content: nextVal });
      }, 250);
    }
  };

  const handleSaveDraft = async () => {
    try {
      setSavingDraft(true);
      const res = await api.put(`/workspaces/${workspaceId}/content`, { content });
      const updated = res.data?.workspace || res.data?.data?.workspace || res.data?.data || res.data;
      if (onWorkspaceUpdated && updated) onWorkspaceUpdated(updated);
      toast.success('Draft saved successfully.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save draft'));
    } finally {
      setSavingDraft(false);
    }
  };

  const handleCommitVersion = async (e) => {
    e.preventDefault();
    const message = commitMessage.trim() || 'Snapshot update';
    try {
      setCommitting(true);
      const res = await api.post(`/workspaces/${workspaceId}/versions`, {
        content,
        message,
      });
      const updated = res.data?.workspace || res.data?.data?.workspace || res.data?.data || res.data;
      if (onWorkspaceUpdated && updated) onWorkspaceUpdated(updated);
      setCommitMessage('');
      setShowCommitBox(false);
      toast.success('Version committed!');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to commit version'));
    } finally {
      setCommitting(false);
    }
  };

  const handleRestore = async (versionId, versionNumber) => {
    try {
      setRestoringId(versionId);
      const res = await api.post(`/workspaces/${workspaceId}/versions/${versionId}/restore`);
      const updated = res.data?.workspace || res.data?.data?.workspace || res.data?.data || res.data;
      if (updated) {
        if (typeof updated.content === 'string') setContent(updated.content);
        if (onWorkspaceUpdated) onWorkspaceUpdated(updated);
      }
      toast.success(`Restored version v${versionNumber || ''}`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to restore version'));
    } finally {
      setRestoringId(null);
    }
  };

  const sortedVersions = [...(versions || [])].sort(
    (a, b) => (b.versionNumber || 0) - (a.versionNumber || 0)
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200 flex flex-col h-[520px] lg:h-[600px] overflow-hidden shadow-sm relative">
      {/* Toolbar */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Code2 className="w-4 h-4 text-indigo-600" />
          <h3 className="text-sm font-bold text-slate-900">Collaborative Workspace</h3>
          {liveSyncAuthor && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full animate-pulse">
              <Sparkles className="w-3 h-3" />
              {liveSyncAuthor} is editing...
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={savingDraft || isCompleted}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 transition-colors"
          >
            {savingDraft ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Save Draft
          </button>

          <button
            type="button"
            onClick={() => setShowCommitBox((prev) => !prev)}
            disabled={isCompleted}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition-colors"
          >
            <GitCommit className="w-3.5 h-3.5" />
            Commit Version
          </button>

          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
              showHistory
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            History ({versions?.length || 0})
          </button>
        </div>
      </div>

      {/* Commit message bar */}
      {showCommitBox && (
        <form
          onSubmit={handleCommitVersion}
          className="px-4 py-2.5 bg-indigo-50/70 border-b border-indigo-100 flex flex-wrap sm:flex-nowrap items-center gap-2"
        >
          <input
            type="text"
            value={commitMessage}
            onChange={(e) => setCommitMessage(e.target.value)}
            placeholder="Describe this version (e.g., Added React hooks examples)..."
            className="flex-1 px-3 py-1.5 text-sm bg-white border border-indigo-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
            autoFocus
          />
          <button
            type="submit"
            disabled={committing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {committing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Snapshot
          </button>
          <button
            type="button"
            onClick={() => setShowCommitBox(false)}
            className="p-1.5 text-slate-500 hover:text-slate-800"
            aria-label="Cancel commit"
          >
            <X className="w-4 h-4" />
          </button>
        </form>
      )}

      {/* Main area: Editor + optional Version History drawer */}
      <div className="flex-1 flex min-h-0 relative">
        <textarea
          value={content}
          onChange={handleContentChange}
          readOnly={isCompleted}
          placeholder="Write collaborative notes, code snippets, project plans, or deliverables here... Edits sync in real time with your workspace peers."
          className="flex-1 w-full h-full p-4 font-mono text-sm text-slate-800 bg-white resize-none focus:outline-none leading-relaxed custom-scrollbar"
        />

        {showHistory && (
          <div className="w-full sm:w-80 border-l border-slate-200 bg-slate-50 flex flex-col absolute sm:static inset-0 z-10">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-white">
              <div className="flex items-center gap-1.5">
                <History className="w-4 h-4 text-slate-700" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Version History
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="text-slate-400 hover:text-slate-700 p-1"
                aria-label="Close history"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
              {sortedVersions.length === 0 ? (
                <div className="text-center py-8 px-3">
                  <Clock className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-medium text-slate-500">No committed versions yet.</p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Click &ldquo;Commit Version&rdquo; to create a restore point.
                  </p>
                </div>
              ) : (
                sortedVersions.map((ver) => {
                  const authorName =
                    typeof ver.author === 'object' ? ver.author?.name : 'Collaborator';
                  const createdStr = ver.createdAt
                    ? new Date(ver.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '';

                  return (
                    <div
                      key={ver._id || ver.versionNumber}
                      className="bg-white rounded-xl border border-slate-200 p-3 shadow-sm space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 text-indigo-700">
                          v{ver.versionNumber}
                        </span>
                        <span className="text-[11px] text-slate-400">{createdStr}</span>
                      </div>
                      <p className="text-xs font-semibold text-slate-800 leading-snug">
                        {ver.message || 'Snapshot update'}
                      </p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] text-slate-500 truncate">
                          by {authorName}
                        </span>
                        {!isCompleted && (
                          <button
                            type="button"
                            onClick={() => handleRestore(ver._id, ver.versionNumber)}
                            disabled={restoringId === ver._id}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 transition-colors"
                          >
                            {restoringId === ver._id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RotateCcw className="w-3 h-3" />
                            )}
                            Restore
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default WorkspaceEditor;
