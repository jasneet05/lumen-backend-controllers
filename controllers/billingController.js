const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

/**
 * Create billing record for a subscription (simulate charge)
 * POST /billing/:subscription_id
 */
exports.createBilling = async (req, res) => {
  try {
    const subscriptionId = parseInt(req.params.subscription_id);

    // find subscription with plan
    const sub = await prisma.subscription.findUnique({
      where: { id: subscriptionId },
      include: { plan: true }, // join with Plan
    });
    if (!sub) return res.status(404).json({ error: "Subscription not found" });

    // only owner or admin can create billing
    if (req.user.role !== "admin" && sub.userId !== req.user.id) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const amount =
      req.body.amount != null ? Number(req.body.amount) : sub.plan?.price || 0;
    const payment_status = req.body.payment_status || "pending";

    const bill = await prisma.billing.create({
      data: {
        subscriptionId: sub.id,
        amount,
        billingDate: new Date(),
        paymentStatus: payment_status,
        action: req.body.action || "charge",
      },
    });

    res.status(201).json({ message: "Billing record created", bill });
  } catch (err) {
    console.error("createBilling:", err);
    res.status(500).json({ error: err.message });
  }
};

/**
 * Get billing records (admin or owner)
 * GET /billing/:subscription_id
 */
exports.getBillingForSubscription = async (req, res) => {
  try {
    const subscriptionId = parseInt(req.params.subscription_id);

    const sub = await prisma.subscription.findUnique({
      where: { id: subscriptionId },
    });
    if (!sub) return res.status(404).json({ error: "Subscription not found" });

    if (req.user.role !== "admin" && sub.userId !== req.user.id) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const bills = await prisma.billing.findMany({
      where: { subscriptionId },
      orderBy: { billingDate: "desc" },
    });

    res.json(bills);
  } catch (err) {
    console.error("getBillingForSubscription:", err);
    res.status(500).json({ error: err.message });
  }
};
