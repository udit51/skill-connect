import React, { useCallback, useEffect, useState } from 'react';
import { Compass, Filter, Loader2, Search, X } from 'lucide-react';
import SkillCard from '../components/SkillCard';
import ExchangeRequestModal from '../components/ExchangeRequestModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api, { extractErrorMessage } from '../services/api';

const CATEGORIES = [
  'Web Development',
  'Mobile Development',
  'UI/UX Design',
  'Data Science',
  'DevOps & Cloud',
  'Backend & APIs',
  'Languages',
  'Music & Audio',
  'Writing & Content',
  'Other',
];

const PROFICIENCIES = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

const ExploreSkills = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const currentUserId = user?._id || user?.id;

  const [skills, setSkills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [type, setType] = useState('');
  const [proficiency, setProficiency] = useState('');
  const [selectedSkill, setSelectedSkill] = useState(null);

  const fetchSkills = useCallback(async () => {
    try {
      setLoading(true);
      const params = {};
      if (search.trim()) params.q = search.trim();
      if (category) params.category = category;
      if (type) params.type = type;
      if (proficiency) params.proficiency = proficiency;

      const res = await api.get('/skills', { params });
      const list =
        res.data?.skills || res.data?.data?.skills || res.data?.data || res.data || [];
      setSkills(Array.isArray(list) ? list : []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load skills'));
    } finally {
      setLoading(false);
    }
  }, [search, category, type, proficiency, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchSkills();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchSkills]);

  const clearFilters = () => {
    setSearch('');
    setCategory('');
    setType('');
    setProficiency('');
  };

  const hasFilters = Boolean(search || category || type || proficiency);

  return (
    <>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Explore Skills
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Discover peers offering skills you want to learn or seeking skills you can teach.
          </p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search skills by title, topic, or keyword..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              <option value="">All Types</option>
              <option value="offer">Offering</option>
              <option value="want">Seeking</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={proficiency}
              onChange={(e) => setProficiency(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white"
            >
              <option value="">All Levels</option>
              {PROFICIENCIES.map((prof) => (
                <option key={prof} value={prof}>
                  {prof}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasFilters && (
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-500 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" />
              Showing {skills.length} filtered result{skills.length === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-700"
            >
              <X className="w-3.5 h-3.5" />
              Clear filters
            </button>
          </div>
        )}
      </div>

      {/* Results */}
      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 text-indigo-600 animate-spin" />
          <p className="text-sm text-slate-500">Searching skills...</p>
        </div>
      ) : skills.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <Compass className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">No skills found</h3>
          <p className="text-sm text-slate-500 mt-1">
            Try adjusting your search or filter criteria.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {skills.map((skill) => {
            const ownerId =
              typeof skill.user === 'object' ? skill.user?._id || skill.user?.id : skill.user;
            const isOwner = Boolean(currentUserId && ownerId && String(ownerId) === String(currentUserId));

            return (
              <SkillCard
                key={skill._id}
                skill={skill}
                isOwner={isOwner}
                onRequestExchange={!isOwner ? (sk) => setSelectedSkill(sk) : undefined}
              />
            );
          })}
        </div>
      )}
      </div>

      <ExchangeRequestModal
        isOpen={Boolean(selectedSkill)}
        onClose={() => setSelectedSkill(null)}
        targetSkill={selectedSkill}
      />
    </>
  );
};

export default ExploreSkills;
