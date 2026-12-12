import React from 'react';
import { ArrowLeftRight, Award, Edit3, Tag, Trash2, User as UserIcon } from 'lucide-react';

const PROFICIENCY_STYLES = {
  Beginner: 'bg-sky-50 text-sky-700 border-sky-200',
  Intermediate: 'bg-amber-50 text-amber-700 border-amber-200',
  Advanced: 'bg-purple-50 text-purple-700 border-purple-200',
  Expert: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const SkillCard = ({
  skill,
  isOwner = false,
  onRequestExchange,
  onEdit,
  onDelete,
  highlightMatch = false,
}) => {
  const isOffer = skill?.type === 'offer';
  const author = typeof skill?.user === 'object' ? skill.user : null;
  const profClass = PROFICIENCY_STYLES[skill?.proficiency] || 'bg-slate-100 text-slate-700 border-slate-200';

  return (
    <div
      className={`bg-white rounded-2xl border p-5 flex flex-col justify-between transition-all duration-200 hover:shadow-md ${
        highlightMatch ? 'border-indigo-300 ring-1 ring-indigo-100' : 'border-slate-200'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold uppercase tracking-wide ${
                isOffer
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-indigo-100 text-indigo-800'
              }`}
            >
              {isOffer ? 'Offering' : 'Seeking'}
            </span>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${profClass}`}
            >
              {skill?.proficiency || 'Intermediate'}
            </span>
          </div>

          {skill?.category && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
              <Tag className="w-3 h-3" />
              {skill.category}
            </span>
          )}
        </div>

        <h3 className="text-base font-bold text-slate-900 mb-1.5 line-clamp-2">
          {skill?.title}
        </h3>

        <p className="text-sm text-slate-600 leading-relaxed line-clamp-3 mb-4">
          {skill?.description || 'No description provided.'}
        </p>
      </div>

      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
        {author ? (
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
              {(author.name || 'U').charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800 truncate">{author.name}</p>
              {typeof author.reputationPoints === 'number' && (
                <p className="text-[11px] text-amber-600 flex items-center gap-0.5 font-medium">
                  <Award className="w-3 h-3" />
                  {author.reputationPoints} pts
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <UserIcon className="w-3.5 h-3.5" />
            <span>Your skill</span>
          </div>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          {isOwner ? (
            <>
              {onEdit && (
                <button
                  type="button"
                  onClick={() => onEdit(skill)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>
              )}
              {onDelete && (
                <button
                  type="button"
                  onClick={() => onDelete(skill)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
            </>
          ) : (
            onRequestExchange && (
              <button
                type="button"
                onClick={() => onRequestExchange(skill)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm transition-colors"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                Request Exchange
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
};

export default SkillCard;
