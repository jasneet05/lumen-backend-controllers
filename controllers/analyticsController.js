const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

/**
 * GET /analytics/top-plans
 * Query: ?period=month|year|all
 */
exports.topPlans = async (req, res) => {
  try {
    if (!req.user || req.user.role !== "admin")
      return res.status(403).json({ error: "Forbidden" });

    const { period = "month", limit = 10 } = req.query;
    const now = new Date();
    let startDate = null;

    if (period === "month") {
      startDate = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (period === "year") {
      startDate = new Date(now.getFullYear(), 0, 1);
    }

    // Group subscriptions by planId
    const subs = await prisma.subscription.groupBy({
      by: ["planId"],
      where: startDate ? { startDate: { gte: startDate } } : {},
      _count: { planId: true },
      orderBy: { _count: { planId: "desc" } },
      take: Number(limit),
    });

    // fetch plan details for each top plan
    const plans = await prisma.plan.findMany({
      where: { id: { in: subs.map((s) => s.planId) } },
    });

    const result = subs.map((s) => {
      const plan = plans.find((p) => p.id === s.planId);
      return {
        planId: s.planId,
        title: plan?.name || "Unknown",
        price: plan?.price || 0,
        count: s._count.planId,
      };
    });

    res.json(result);
  } catch (err) {
    console.error("topPlans:", err);
    res.status(500).json({ error: err.message });
  }
};

/**
 * GET /analytics/active-vs-cancelled
 */
exports.activeVsCancelled = async (req, res) => {
  try {
    if (!req.user || req.user.role !== "admin")
      return res.status(403).json({ error: "Forbidden" });

    const result = await prisma.subscription.groupBy({
      by: ["status"],
      _count: { status: true },
    });

    const out = { active: 0, cancelled: 0, other: 0 };
    result.forEach((r) => {
      if (r.status === "active") out.active = r._count.status;
      else if (r.status === "cancelled") out.cancelled = r._count.status;
      else out.other += r._count.status;
    });

    res.json(out);
  } catch (err) {
    console.error("activeVsCancelled:", err);
    res.status(500).json({ error: err.message });
  }
};

/**
 * GET /analytics/revenue
 * Query: ?from=YYYY-MM-DD&to=YYYY-MM-DD
 */
exports.revenue = async (req, res) => {
  try {
    if (!req.user || req.user.role !== "admin")
      return res.status(403).json({ error: "Forbidden" });

    const { from, to } = req.query;
    const where = {};
    if (from || to) {
      where.billingDate = {};
      if (from) where.billingDate.gte = new Date(from);
      if (to) where.billingDate.lte = new Date(to);
    }

    const result = await prisma.billing.aggregate({
      _sum: { amount: true },
      _count: true,
      where,
    });

    res.json({
      totalRevenue: result._sum.amount || 0,
      records: result._count,
    });
  } catch (err) {
    console.error("revenue:", err);
    res.status(500).json({ error: err.message });
  }
};
