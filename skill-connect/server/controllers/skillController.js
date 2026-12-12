const Skill = require('../models/Skill');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getSkills = async (req, res, next) => {
  try {
    const { q, category, type, proficiency, userId } = req.query;
    const filter = {};

    if (q && q.trim()) {
      const regex = new RegExp(escapeRegex(q.trim()), 'i');
      filter.$or = [{ title: regex }, { category: regex }, { description: regex }];
    }

    if (category && category.trim()) {
      filter.category = new RegExp(`^${escapeRegex(category.trim())}$`, 'i');
    }

    if (type && ['offer', 'want'].includes(type)) {
      filter.type = type;
    }

    if (
      proficiency &&
      ['Beginner', 'Intermediate', 'Advanced', 'Expert'].includes(proficiency)
    ) {
      filter.proficiency = proficiency;
    }

    if (userId) {
      filter.user = userId;
    }

    const skills = await Skill.find(filter)
      .populate('user', 'name email bio reputationPoints')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      skills,
    });
  } catch (error) {
    next(error);
  }
};

const getMySkills = async (req, res, next) => {
  try {
    const skills = await Skill.find({ user: req.user._id })
      .populate('user', 'name email bio reputationPoints')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      skills,
    });
  } catch (error) {
    next(error);
  }
};

const createSkill = async (req, res, next) => {
  try {
    const { title, category, type, proficiency, description } = req.body;

    const skill = await Skill.create({
      user: req.user._id,
      title: title.trim(),
      category: category.trim(),
      type,
      proficiency,
      description: description ? description.trim() : '',
    });

    await skill.populate('user', 'name email bio reputationPoints');

    return res.status(201).json({
      success: true,
      skill,
    });
  } catch (error) {
    next(error);
  }
};

const updateSkill = async (req, res, next) => {
  try {
    const skill = await Skill.findById(req.params.id);
    if (!skill) {
      return res.status(404).json({
        success: false,
        message: 'Skill not found',
        errors: [],
      });
    }

    if (skill.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this skill',
        errors: [],
      });
    }

    const { title, category, type, proficiency, description } = req.body;
    if (typeof title === 'string') skill.title = title.trim();
    if (typeof category === 'string') skill.category = category.trim();
    if (type !== undefined) skill.type = type;
    if (proficiency !== undefined) skill.proficiency = proficiency;
    if (typeof description === 'string') skill.description = description.trim();

    await skill.save();
    await skill.populate('user', 'name email bio reputationPoints');

    return res.status(200).json({
      success: true,
      skill,
    });
  } catch (error) {
    next(error);
  }
};

const deleteSkill = async (req, res, next) => {
  try {
    const skill = await Skill.findById(req.params.id);
    if (!skill) {
      return res.status(404).json({
        success: false,
        message: 'Skill not found',
        errors: [],
      });
    }

    if (skill.user.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this skill',
        errors: [],
      });
    }

    await skill.deleteOne();

    return res.status(200).json({
      success: true,
      message: 'Skill deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getSkills,
  getMySkills,
  createSkill,
  updateSkill,
  deleteSkill,
};
