const express = require('express');
const { User, Policy, Lob, Carrier, Agent, Account } = require('../models');
const { HttpError, escapeRegex, pagination } = require('../utils/http');

const router = express.Router();

// GET /api/policies/search?username=Lura
router.get('/search', async (req, res) => {
  const { username } = req.query;
  if (typeof username !== 'string' || !username.trim()) {
    throw new HttpError(400, 'Query parameter "username" is required');
  }
  const { page, limit, skip } = pagination(req.query);

  const users = await User.find({
    firstName: { $regex: `^${escapeRegex(username.trim())}`, $options: 'i' },
  }).select('_id').lean();
  if (!users.length) throw new HttpError(404, 'No user found with that name');

  const filter = { userId: { $in: users.map((u) => u._id) } };
  const [total, policies] = await Promise.all([
    Policy.countDocuments(filter),
    Policy.find(filter)
      .sort({ startDate: -1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .populate('userId', 'firstName email phone dob city state zip userType')
      .populate('categoryId', 'categoryName')
      .populate('companyId', 'companyName')
      .populate('agentId', 'name')
      .populate('accountId', 'name')
      .lean(),
  ]);

  res.json({
    page,
    limit,
    total,
    data: policies.map((p) => ({
      policyNumber: p.policyNumber,
      startDate: p.startDate,
      endDate: p.endDate,
      policyType: p.policyType,
      premiumAmount: p.premiumAmount,
      category: p.categoryId?.categoryName,
      carrier: p.companyId?.companyName,
      agent: p.agentId?.name,
      account: p.accountId?.name,
      user: p.userId,
    })),
  });
});

// GET /api/policies/aggregate?page=1&limit=20
router.get('/aggregate', async (req, res) => {
  const { page, limit, skip } = pagination(req.query);
  const join = (Model, localField, as) => ({
    $lookup: { from: Model.collection.name, localField, foreignField: '_id', as },
  });

  const [result] = await Policy.aggregate([
    {
      $group: {
        _id: '$userId',
        totalPolicies: { $sum: 1 },
        totalPremium: { $sum: '$premiumAmount' },
        firstStartDate: { $min: '$startDate' },
        lastEndDate: { $max: '$endDate' },
      },
    },
    { $sort: { totalPolicies: -1, totalPremium: -1, _id: 1 } },
    {
      $facet: {
        count: [{ $count: 'totalUsers' }],
        data: [
          { $skip: skip },
          { $limit: limit },
          join(User, '_id', 'user'),
          { $unwind: '$user' },
          // Detail lookups run only for the users on this page.
          {
            $lookup: {
              from: Policy.collection.name,
              localField: '_id',
              foreignField: 'userId',
              as: 'policies',
              pipeline: [
                join(Lob, 'categoryId', 'category'),
                join(Carrier, 'companyId', 'carrier'),
                join(Agent, 'agentId', 'agent'),
                join(Account, 'accountId', 'account'),
                {
                  $project: {
                    _id: 0,
                    policyNumber: 1,
                    startDate: 1,
                    endDate: 1,
                    premiumAmount: 1,
                    category: { $first: '$category.categoryName' },
                    carrier: { $first: '$carrier.companyName' },
                    agent: { $first: '$agent.name' },
                    account: { $first: '$account.name' },
                  },
                },
              ],
            },
          },
          {
            $project: {
              _id: 0,
              userId: '$_id',
              username: '$user.firstName',
              email: '$user.email',
              totalPolicies: 1,
              totalPremium: { $round: ['$totalPremium', 2] },
              firstStartDate: 1,
              lastEndDate: 1,
              policies: 1,
            },
          },
        ],
      },
    },
  ]).allowDiskUse(true);

  res.json({ page, limit, totalUsers: result.count[0]?.totalUsers || 0, data: result.data });
});

module.exports = router;
