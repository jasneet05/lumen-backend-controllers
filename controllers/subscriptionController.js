const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

/**
create audit log for subscriptions
 */
async function createSubscriptionLog(subscriptionId, action, byUserEmail = "system", details = {}) {
  try {
    await prisma.subscriptionLog.create({
      data: {
        subscriptionId,
        currentStatus: details.currentStatus || "",
        nextStatus: details.nextStatus || "",
        action,
        actionDate: new Date(),
        by: byUserEmail,
      },
    });
  } catch (err) {
    console.error("createSubscriptionLog error:", err);
  }
}

/**
 * Subscribe: POST /subscribe
 */
exports.subscribe = async (req, res) => {
  try {
    const { user_id, plan_id, auto_renew } = req.body;
    if (!user_id || !plan_id)
      return res.status(400).json({ error: "user_id and plan_id required" });

    const plan = await prisma.plan.findUnique({ where: { id: parseInt(plan_id) } });
    if (!plan) return res.status(404).json({ error: "Plan not found" });

    const start = new Date();
    const end = new Date(start);
    end.setMonth(end.getMonth() + 1);

    const sub = await prisma.subscription.create({
      data: {
        userId: parseInt(user_id),
        planId: plan.id,
        status: "active",
        startDate: start,
        endDate: end,
        lastRenewedDate: start,
        autoRenew: auto_renew === undefined ? true : Boolean(auto_renew),
      },
    });

    await createSubscriptionLog(sub.id, "SUBSCRIBE", req.user?.email || user_id, {
      nextStatus: "active",
    });

    try {
      await prisma.billing.create({
        data: {
          subscriptionId: sub.id,
          amount: plan.price,
          billingDate: new Date(),
          paymentStatus: "pending",
          action: "charge",
        },
      });
    } catch (bErr) {
      console.warn("Billing creation failed (non-fatal):", bErr.message);
    }

    res.status(201).json(sub);
  } catch (err) {
    console.error("subscribe:", err);
    res.status(500).json({ error: err.message });
  }
};

/**
 * Get all subscriptions for a user
 */
exports.getUserSubscriptions = async (req, res) => {
  try {
    const userId = parseInt(req.params.user_id);

    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    if (req.user.role !== "admin" && req.user.id !== userId) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const subs = await prisma.subscription.findMany({
      where: { userId },
      include: { plan: true },
    });

    res.json(subs);
  } catch (err) {
    console.error("getUserSubscriptions:", err);
    res.status(500).json({ error: err.message });
  }
};

/**
 * Cancel subscription
 */
exports.cancel = async (req, res) => {
  try {
    const sub = await prisma.subscription.findUnique({
      where: { id: parseInt(req.params.id) },
      include: { plan: true, user: true },
    });
    if (!sub) return res.status(404).json({ error: "Subscription not found" });

    if (req.user.role !== "admin" && sub.userId !== req.user.id) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const updated = await prisma.subscription.update({
      where: { id: sub.id },
      data: { status: "cancelled", terminatedDate: new Date() },
    });

    await createSubscriptionLog(sub.id, "CANCEL", req.user.email, {
      currentStatus: sub.status,
      nextStatus: "cancelled",
    });

    res.json({ message: "Subscription cancelled", subscription: updated });
  } catch (err) {
    console.error("cancel:", err);
    res.status(500).json({ error: err.message });
  }
};

/**
 * Renew subscription
 */
exports.renew = async (req, res) => {
  try {
    const sub = await prisma.subscription.findUnique({
      where: { id: parseInt(req.params.id) },
      include: { plan: true, user: true },
    });
    if (!sub) return res.status(404).json({ error: "Subscription not found" });

    if (req.user.role !== "admin" && sub.userId !== req.user.id) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const currentEnd = sub.endDate || new Date();
    const newEnd = new Date(currentEnd);
    newEnd.setMonth(newEnd.getMonth() + 1);

    const updated = await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        endDate: newEnd,
        status: "active",
        lastRenewedDate: new Date(),
      },
    });

    await createSubscriptionLog(sub.id, "RENEW", req.user.email, {
      currentStatus: sub.status,
      nextStatus: "active",
    });

    try {
      await prisma.billing.create({
        data: {
          subscriptionId: sub.id,
          amount: sub.plan.price,
          billingDate: new Date(),
          paymentStatus: "pending",
          action: "renew",
        },
      });
    } catch (bErr) {
      console.warn("Billing creation failed (non-fatal):", bErr.message);
    }

    res.json({ message: "Subscription renewed", subscription: updated });
  } catch (err) {
    console.error("renew:", err);
    res.status(500).json({ error: err.message });
  }
};

/**
 * Upgrade or Downgrade plan
 */
async function changePlan(req, res, actionName) {
  try {
    const sub = await prisma.subscription.findUnique({
      where: { id: parseInt(req.params.id) },
      include: { plan: true, user: true },
    });
    if (!sub) return res.status(404).json({ error: "Subscription not found" });

    if (req.user.role !== "admin" && sub.userId !== req.user.id) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const { plan_id } = req.body;
    if (!plan_id) return res.status(400).json({ error: "plan_id required" });

    const newPlan = await prisma.plan.findUnique({ where: { id: parseInt(plan_id) } });
    if (!newPlan) return res.status(404).json({ error: "New plan not found" });

    const updated = await prisma.subscription.update({
      where: { id: sub.id },
      data: { planId: newPlan.id },
    });

    await createSubscriptionLog(sub.id, actionName.toUpperCase(), req.user.email, {
      currentStatus: sub.status,
      nextStatus: sub.status,
    });

    try {
      await prisma.billing.create({
        data: {
          subscriptionId: sub.id,
          amount: newPlan.price,
          billingDate: new Date(),
          paymentStatus: "pending",
          action: actionName.toLowerCase(),
        },
      });
    } catch (bErr) {
      console.warn("Billing creation failed (non-fatal):", bErr.message);
    }

    res.json({ message: `${actionName} successful`, subscription: updated });
  } catch (err) {
    console.error(`${actionName.toLowerCase()}:`, err);
    res.status(500).json({ error: err.message });
  }
}

exports.upgrade = (req, res) => changePlan(req, res, "Upgraded");
exports.downgrade = (req, res) => changePlan(req, res, "Downgraded");

/**
 * Admin endpoint: list all subscriptions
 */
exports.listAll = async (req, res) => {
  try {
    if (!req.user || req.user.role !== "admin")
      return res.status(403).json({ error: "Forbidden" });

    const subs = await prisma.subscription.findMany({
      include: { user: true, plan: true },
    });

    res.json(subs);
  } catch (err) {
    console.error("listAll:", err);
    res.status(500).json({ error: err.message });
  }
};
