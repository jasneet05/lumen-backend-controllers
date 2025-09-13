const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

/**
 * GET /recommendations/:user_id
 * Simple rule-based recommender:
 *  - use user.usageGBPerMonth if present, else fallback to 0
 *  - recommend plans with dataQuotaGB >= usage, sorted by price asc (top 3)
 *  - fallback to cheapest active plans
 */
exports.recommendForUser = async (req, res) => {
  try {
    const userId = parseInt(req.params.user_id);
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });

    // allow either admin or the user itself
    if (req.user.role !== "admin" && req.user.id !== userId) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) return res.status(404).json({ error: "User not found" });

    const usage = Number(user.usageGBPerMonth || 0);

    // find matching plans
    let candidates = await prisma.plan.findMany({
      where: {
        active: true,
        dataQuotaGB: { gte: usage },
      },
      orderBy: { price: "asc" },
      take: 3,
    });

    if (!candidates || candidates.length === 0) {
      // fallback: cheapest active plans
      candidates = await prisma.plan.findMany({
        where: { active: true },
        orderBy: { price: "asc" },
        take: 3,
      });
    }

    res.json({ userId, usageGBPerMonth: usage, recommendations: candidates });
  } catch (err) {
    console.error("recommendForUser:", err);
    res.status(500).json({ error: err.message });
  }
};
