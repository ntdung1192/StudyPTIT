import { Router } from 'express';
import { GroupMember } from '../models/GroupMember.js';
import { GroupTask } from '../models/GroupTask.js';
import { Goal } from '../models/Goal.js';
import { Schedule } from '../models/Schedule.js';
import { Subject } from '../models/Subject.js';
import { Task } from '../models/Task.js';
import { asyncRoute, serialize } from '../lib/http.js';
import { requireAuth } from '../middleware/auth.js';
import {
  buildAnalyticsSummary,
  parseAnalyticsDays,
  resolveAnalyticsRange,
} from '../services/analytics.js';

const router = Router();
router.use(requireAuth);
router.get(
  '/dashboard/summary',
  asyncRoute(async (req, res) => {
    const now = new Date();
    const nextWeek = new Date(now.valueOf() + 7 * 86400000);
    const [subjectCount, openTaskCount, upcomingTasks, upcomingSchedules, goals, groups] =
      await Promise.all([
        Subject.countDocuments({ ownerId: req.user._id }),
        Task.countDocuments({ ownerId: req.user._id, status: { $ne: 'DONE' } }),
        Task.find({
          ownerId: req.user._id,
          status: { $ne: 'DONE' },
          dueAt: { $gte: now, $lte: nextWeek },
        })
          .sort({ dueAt: 1 })
          .limit(10),
        Schedule.find({ ownerId: req.user._id, startsAt: { $gte: now, $lte: nextWeek } })
          .sort({ startsAt: 1 })
          .limit(10),
        Goal.find({ ownerId: req.user._id }).sort({ dueAt: 1 }).limit(10),
        GroupMember.find({ userId: req.user._id, status: 'ACTIVE' }).distinct('groupId'),
      ]);
    const groupTaskCount = groups.length
      ? await GroupTask.countDocuments({ groupId: { $in: groups } })
      : 0;
    res.json({
      data: {
        subjectCount,
        openTaskCount,
        upcomingTasks: serialize(upcomingTasks),
        upcomingSchedules: serialize(upcomingSchedules),
        goals: goals.map((goal) => ({
          ...serialize(goal),
          status: goal.progress === 100 ? 'COMPLETED' : 'ACTIVE',
        })),
        groupTaskCount,
      },
    });
  })
);

router.get(
  '/analytics',
  asyncRoute(async (req, res) => {
    const days = parseAnalyticsDays(req.query.days);
    const timeZone = req.user.timeZone || 'Asia/Ho_Chi_Minh';
    const now = new Date();
    const range = resolveAnalyticsRange(days, timeZone, now);

    const [tasks, schedules, subjects, goals, activeGroupIds] = await Promise.all([
      Task.find({ ownerId: req.user._id }).select('status dueAt estimatedMinutes').lean(),
      Schedule.find({
        ownerId: req.user._id,
        startsAt: { $lt: range.rangeEndUtc },
        endsAt: { $gt: range.rangeStartUtc },
      })
        .select('subjectId startsAt endsAt')
        .lean(),
      Subject.find({ ownerId: req.user._id }).select('name code').lean(),
      Goal.find({ ownerId: req.user._id }).sort({ createdAt: -1 }),
      GroupMember.find({ userId: req.user._id, status: 'ACTIVE' }).distinct('groupId'),
    ]);

    const groupTasks = activeGroupIds.length
      ? await GroupTask.find({ groupId: { $in: activeGroupIds } })
          .select('assigneeId status dueAt')
          .lean()
      : [];

    const summary = buildAnalyticsSummary({
      range,
      tasks,
      schedules,
      subjects,
      goals,
      groupCount: activeGroupIds.length,
      groupTasks,
      userId: req.user._id,
      now,
    });

    res.json({ data: summary });
  })
);
export default router;
