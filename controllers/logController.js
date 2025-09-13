const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

/**
 * GET /audit-logs
 * Admin-only: returns subscription logs (supports basic query params)
 */
exports.getAllLogs = async (req, res) => {
  try {
    if (!req.user || req.user.role !== "admin") {
      return res.status(403).json({ error: "Forbidden" });
    }

    const { limit = 100, subscription_id, action, since } = req.query;
    const where = {};

    if (subscription_id) where.subscriptionId = parseInt(subscription_id);
    if (action) where.action = action;
    if (since) where.actionDate = { gte: new Date(since) };

    const logs = await prisma.subscriptionLog.findMany({
      where,
      orderBy: { actionDate: "desc" },
      take: Number(limit),
    });

    res.json(logs);
  } catch (err) {
    console.error("getAllLogs:", err);
    res.status(500).json({ error: err.message });
  }
};

/**
 * Helper: create log (exposed so other controllers can import if needed)
 */
exports.createLog = async (payload) => {
  try {
    const log = await prisma.subscriptionLog.create({ data: payload });
    return log;
  } catch (err) {
    console.error("createLog error:", err);
    return null;
  }
};
