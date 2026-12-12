const ExchangeRequest = require('../models/ExchangeRequest');
const Skill = require('../models/Skill');
const User = require('../models/User');
const Workspace = require('../models/Workspace');

const populateExchange = (query) =>
  query
    .populate('sender', 'name email bio reputationPoints')
    .populate('recipient', 'name email bio reputationPoints')
    .populate('offeredSkill', 'title category type proficiency')
    .populate('requestedSkill', 'title category type proficiency')
    .populate('workspace', 'title status participants');

const skillsMatch = (skillA, skillB) => {
  const titleA = (skillA.title || '').trim().toLowerCase();
  const titleB = (skillB.title || '').trim().toLowerCase();
  if (!titleA || !titleB) return false;
  return titleA === titleB || titleA.includes(titleB) || titleB.includes(titleA);
};

const getMatches = async (req, res, next) => {
  try {
    const mySkills = await Skill.find({ user: req.user._id });
    const myWants = mySkills.filter((s) => s.type === 'want');
    const myOffers = mySkills.filter((s) => s.type === 'offer');

    if (myWants.length === 0) {
      return res.status(200).json({
        success: true,
        matches: [],
      });
    }

    const otherSkills = await Skill.find({ user: { $ne: req.user._id } })
      .populate('user', 'name email bio reputationPoints')
      .lean();

    const byUser = new Map();

    for (const skill of otherSkills) {
      if (!skill.user) continue;
      const uid = skill.user._id.toString();

      if (!byUser.has(uid)) {
        byUser.set(uid, {
          user: skill.user,
          offeredMatchPairs: [],
          wantedMatchPairs: [],
          matchedOfferedIds: new Set(),
          matchedWantedIds: new Set(),
        });
      }

      const bucket = byUser.get(uid);

      if (skill.type === 'offer') {
        for (const myWant of myWants) {
          if (skillsMatch(skill, myWant)) {
            if (!bucket.matchedOfferedIds.has(skill._id.toString())) {
              bucket.matchedOfferedIds.add(skill._id.toString());
              bucket.offeredMatchPairs.push({
                offeredSkill: skill,
                matchedMyWant: myWant,
              });
            }
          }
        }
      } else if (skill.type === 'want') {
        for (const myOffer of myOffers) {
          if (skillsMatch(skill, myOffer)) {
            if (!bucket.matchedWantedIds.has(skill._id.toString())) {
              bucket.matchedWantedIds.add(skill._id.toString());
              bucket.wantedMatchPairs.push({
                wantedSkill: skill,
                matchedMyOffer: myOffer,
              });
            }
          }
        }
      }
    }

    const matches = [];
    for (const bucket of byUser.values()) {
      if (bucket.offeredMatchPairs.length === 0) continue;

      const isMutual = bucket.wantedMatchPairs.length > 0;
      const matchScore =
        bucket.offeredMatchPairs.length * 10 +
        bucket.wantedMatchPairs.length * 15 +
        (isMutual ? 25 : 0);

      matches.push({
        user: bucket.user,
        isMutual,
        matchScore,
        matchedOfferedSkills: bucket.offeredMatchPairs.map((p) => p.offeredSkill),
        matchedWantedSkills: bucket.wantedMatchPairs.map((p) => p.wantedSkill),
        myWantedSkillsMatched: bucket.offeredMatchPairs.map((p) => p.matchedMyWant),
        myOfferedSkillsMatched: bucket.wantedMatchPairs.map((p) => p.matchedMyOffer),
      });
    }

    matches.sort((a, b) => {
      if (a.isMutual !== b.isMutual) return a.isMutual ? -1 : 1;
      if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
      return (b.user.reputationPoints || 0) - (a.user.reputationPoints || 0);
    });

    return res.status(200).json({
      success: true,
      matches,
    });
  } catch (error) {
    next(error);
  }
};

const getExchanges = async (req, res, next) => {
  try {
    const [incoming, outgoing] = await Promise.all([
      populateExchange(
        ExchangeRequest.find({ recipient: req.user._id }).sort({ createdAt: -1 })
      ),
      populateExchange(
        ExchangeRequest.find({ sender: req.user._id }).sort({ createdAt: -1 })
      ),
    ]);

    return res.status(200).json({
      success: true,
      incoming,
      outgoing,
    });
  } catch (error) {
    next(error);
  }
};

const createExchange = async (req, res, next) => {
  try {
    const recipientId = req.body.recipientId || req.body.recipient;
    const offeredSkillId = req.body.offeredSkillId || req.body.offeredSkill || null;
    const requestedSkillId =
      req.body.requestedSkillId || req.body.requestedSkill || null;
    const message = req.body.message ? req.body.message.trim() : '';

    if (recipientId.toString() === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: 'Cannot send an exchange request to yourself',
        errors: [
          {
            field: 'recipientId',
            message: 'Cannot send an exchange request to yourself',
          },
        ],
      });
    }

    const recipientUser = await User.findById(recipientId);
    if (!recipientUser) {
      return res.status(404).json({
        success: false,
        message: 'Recipient user not found',
        errors: [],
      });
    }

    if (offeredSkillId) {
      const offered = await Skill.findById(offeredSkillId);
      if (!offered) {
        return res.status(404).json({
          success: false,
          message: 'Offered skill not found',
          errors: [],
        });
      }
    }

    if (requestedSkillId) {
      const requested = await Skill.findById(requestedSkillId);
      if (!requested) {
        return res.status(404).json({
          success: false,
          message: 'Requested skill not found',
          errors: [],
        });
      }
    }

    const exchange = await ExchangeRequest.create({
      sender: req.user._id,
      recipient: recipientId,
      offeredSkill: offeredSkillId,
      requestedSkill: requestedSkillId,
      message,
    });

    const populated = await populateExchange(ExchangeRequest.findById(exchange._id));

    return res.status(201).json({
      success: true,
      exchange: populated,
    });
  } catch (error) {
    next(error);
  }
};

const acceptExchange = async (req, res, next) => {
  try {
    const exchange = await populateExchange(ExchangeRequest.findById(req.params.id));

    if (!exchange) {
      return res.status(404).json({
        success: false,
        message: 'Exchange request not found',
        errors: [],
      });
    }

    if (exchange.recipient._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Only the recipient can accept this exchange request',
        errors: [],
      });
    }

    if (exchange.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: `Exchange request is already ${exchange.status}`,
        errors: [],
      });
    }

    const offeredTitle = exchange.offeredSkill?.title;
    const requestedTitle = exchange.requestedSkill?.title;
    let workspaceTitle = `Skill Exchange: ${exchange.sender.name} & ${exchange.recipient.name}`;
    if (offeredTitle && requestedTitle) {
      workspaceTitle = `${offeredTitle} <-> ${requestedTitle}`;
    } else if (requestedTitle) {
      workspaceTitle = `${requestedTitle} Exchange`;
    } else if (offeredTitle) {
      workspaceTitle = `${offeredTitle} Exchange`;
    }

    const starterContent = [
      `# ${workspaceTitle}`,
      '',
      `Participants: ${exchange.sender.name}, ${exchange.recipient.name}`,
      '',
      '## Goals & Deliverables',
      '- Outline learning goals, milestones, and shared notes here.',
    ].join('\n');

    const workspace = await Workspace.create({
      title: workspaceTitle,
      participants: [exchange.sender._id, exchange.recipient._id],
      content: starterContent,
      versions: [],
      status: 'active',
    });

    exchange.status = 'accepted';
    exchange.workspace = workspace._id;
    await exchange.save();

    const [populatedExchange, populatedWorkspace] = await Promise.all([
      populateExchange(ExchangeRequest.findById(exchange._id)),
      Workspace.findById(workspace._id).populate(
        'participants',
        'name email bio reputationPoints'
      ),
    ]);

    return res.status(200).json({
      success: true,
      exchange: populatedExchange,
      workspace: populatedWorkspace,
    });
  } catch (error) {
    next(error);
  }
};

const rejectExchange = async (req, res, next) => {
  try {
    const exchange = await ExchangeRequest.findById(req.params.id);

    if (!exchange) {
      return res.status(404).json({
        success: false,
        message: 'Exchange request not found',
        errors: [],
      });
    }

    if (exchange.recipient.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Only the recipient can reject this exchange request',
        errors: [],
      });
    }

    if (exchange.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: `Exchange request is already ${exchange.status}`,
        errors: [],
      });
    }

    exchange.status = 'rejected';
    await exchange.save();

    const populated = await populateExchange(ExchangeRequest.findById(exchange._id));

    return res.status(200).json({
      success: true,
      exchange: populated,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getMatches,
  getExchanges,
  createExchange,
  acceptExchange,
  rejectExchange,
};
