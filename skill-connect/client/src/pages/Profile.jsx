import React, { useCallback, useEffect, useState } from 'react';
import { Award, Loader2, Plus, Save, User, X } from 'lucide-react';
import SkillCard from '../components/SkillCard';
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

const emptySkillForm = {
  title: '',
  category: 'Web Development',
  type: 'offer',
  proficiency: 'Intermediate',
  description: '',
};

const Profile = () => {
  const { user, updateProfile, refreshUser } = useAuth();
  const { toast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [skills, setSkills] = useState([]);
  const [loadingSkills, setLoadingSkills] = useState(true);

  const [showSkillModal, setShowSkillModal] = useState(false);
  const [editingSkillId, setEditingSkillId] = useState(null);
  const [skillForm, setSkillForm] = useState(emptySkillForm);
  const [savingSkill, setSavingSkill] = useState(false);

  useEffect(() => {
    setName(user?.name || '');
    setBio(user?.bio || '');
  }, [user]);

  const fetchMySkills = useCallback(async () => {
    try {
      setLoadingSkills(true);
      const res = await api.get('/skills/my');
      const list =
        res.data?.skills || res.data?.data?.skills || res.data?.data || res.data || [];
      setSkills(Array.isArray(list) ? list : []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load your skills'));
    } finally {
      setLoadingSkills(false);
    }
  }, [toast]);

  useEffect(() => {
    refreshUser();
    fetchMySkills();
  }, [refreshUser, fetchMySkills]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    try {
      setSavingProfile(true);
      await updateProfile({ name: name.trim(), bio: bio.trim() });
      toast.success('Profile updated!');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update profile'));
    } finally {
      setSavingProfile(false);
    }
  };

  const openAddSkill = (defaultType = 'offer') => {
    setEditingSkillId(null);
    setSkillForm({ ...emptySkillForm, type: defaultType });
    setShowSkillModal(true);
  };

  const openEditSkill = (skill) => {
    setEditingSkillId(skill._id);
    setSkillForm({
      title: skill.title || '',
      category: skill.category || 'Web Development',
      type: skill.type || 'offer',
      proficiency: skill.proficiency || 'Intermediate',
      description: skill.description || '',
    });
    setShowSkillModal(true);
  };

  const handleSaveSkill = async (e) => {
    e.preventDefault();
    try {
      setSavingSkill(true);
      const payload = {
        ...skillForm,
        title: skillForm.title.trim(),
        description: skillForm.description.trim(),
      };
      if (editingSkillId) {
        await api.put(`/skills/${editingSkillId}`, payload);
        toast.success('Skill updated!');
      } else {
        await api.post('/skills', payload);
        toast.success('Skill added!');
      }
      setShowSkillModal(false);
      await fetchMySkills();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to save skill'));
    } finally {
      setSavingSkill(false);
    }
  };

  const handleDeleteSkill = async (skill) => {
    try {
      await api.delete(`/skills/${skill._id}`);
      toast.info('Skill removed.');
      setSkills((prev) => prev.filter((s) => s._id !== skill._id));
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete skill'));
    }
  };

  const offeredSkills = skills.filter((s) => s.type === 'offer');
  const wantedSkills = skills.filter((s) => s.type === 'want');

  return (
    <>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Profile + Reputation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center gap-3 mb-5">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900">Profile Settings</h1>
              <p className="text-xs text-slate-500">{user?.email}</p>
            </div>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Bio</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell collaborators about your background and learning goals..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold disabled:opacity-50 transition-colors"
            >
              {savingProfile ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save Profile
            </button>
          </form>
        </div>

        {/* Reputation Card */}
        <div className="lg:col-span-4 bg-gradient-to-br from-amber-50 via-white to-indigo-50 rounded-2xl border border-amber-200 p-6 flex flex-col justify-between shadow-sm">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold mb-4">
              <Award className="w-4 h-4 text-amber-600" />
              Reputation Score
            </div>
            <p className="text-4xl font-black text-slate-900">
              {user?.reputationPoints ?? 0}{' '}
              <span className="text-base font-semibold text-slate-500">pts</span>
            </p>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Earn +50 reputation points each time you and your collaborators complete a skill exchange workspace.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-amber-200/60 flex items-center justify-between text-xs text-slate-600">
            <span>Offered skills: <strong>{offeredSkills.length}</strong></span>
            <span>Wanted skills: <strong>{wantedSkills.length}</strong></span>
          </div>
        </div>
      </div>

      {/* My Offered Skills */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">My Offered Skills</h2>
            <p className="text-xs text-slate-500">Skills you can teach or mentor others in.</p>
          </div>
          <button
            type="button"
            onClick={() => openAddSkill('offer')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Offered Skill
          </button>
        </div>

        {loadingSkills ? (
          <div className="py-8 flex justify-center">
            <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
          </div>
        ) : offeredSkills.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
            <p className="text-sm font-semibold text-slate-700">No offered skills yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Add a skill you can offer so others can discover and match with you.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {offeredSkills.map((sk) => (
              <SkillCard
                key={sk._id}
                skill={sk}
                isOwner
                onEdit={openEditSkill}
                onDelete={handleDeleteSkill}
              />
            ))}
          </div>
        )}
      </section>

      {/* My Wanted Skills */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">My Wanted Skills</h2>
            <p className="text-xs text-slate-500">Skills you are looking to learn from peers.</p>
          </div>
          <button
            type="button"
            onClick={() => openAddSkill('want')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Wanted Skill
          </button>
        </div>

        {loadingSkills ? (
          <div className="py-8 flex justify-center">
            <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
          </div>
        ) : wantedSkills.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center">
            <p className="text-sm font-semibold text-slate-700">No wanted skills yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Add skills you want to learn to get automated matches.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {wantedSkills.map((sk) => (
              <SkillCard
                key={sk._id}
                skill={sk}
                isOwner
                onEdit={openEditSkill}
                onDelete={handleDeleteSkill}
              />
            ))}
          </div>
        )}
      </section>
      </div>

      {/* Add / Edit Skill Modal */}
      {showSkillModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingSkillId ? 'Edit Skill' : 'Add New Skill'}
              </h3>
              <button
                type="button"
                onClick={() => setShowSkillModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSkill} className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Skill Title
                </label>
                <input
                  type="text"
                  required
                  value={skillForm.title}
                  onChange={(e) => setSkillForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. React.js, UI Design, Python"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">Type</label>
                  <select
                    value={skillForm.type}
                    onChange={(e) => setSkillForm((p) => ({ ...p, type: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="offer">Offering</option>
                    <option value="want">Seeking</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Proficiency
                  </label>
                  <select
                    value={skillForm.proficiency}
                    onChange={(e) => setSkillForm((p) => ({ ...p, proficiency: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {PROFICIENCIES.map((prof) => (
                      <option key={prof} value={prof}>
                        {prof}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Category
                </label>
                <select
                  value={skillForm.category}
                  onChange={(e) => setSkillForm((p) => ({ ...p, category: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={skillForm.description}
                  onChange={(e) => setSkillForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Describe your experience level or what you want to focus on..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSkillModal(false)}
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSkill}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50"
                >
                  {savingSkill && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingSkillId ? 'Update Skill' : 'Add Skill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};

export default Profile;
