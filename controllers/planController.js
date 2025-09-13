const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

// GET /plans - list all plans sorted by price
exports.getAllPlans = async (req, res) => {
  try {
    const plans = await prisma.plan.findMany({
      orderBy: { price: "asc" },
    });
    res.json(plans);
  } catch (err) {
    console.error("getAllPlans:", err);
    res.status(500).json({ error: err.message });
  }
};

// GET /plans/:id - fetch single plan by ID
exports.getPlan = async (req, res) => {
  try {
    const plan = await prisma.plan.findUnique({
      where: { id: parseInt(req.params.id) },
    });
    if (!plan) return res.status(404).json({ error: "Plan not found" });
    res.json(plan);
  } catch (err) {
    console.error("getPlan:", err);
    res.status(500).json({ error: err.message });
  }
};

// POST /plans - create new plan (admin-only)
exports.createPlan = async (req, res) => {
  try {
    const { title, description, price, dataQuotaGB, speedMbps, active } = req.body;

    if (!title || price == null || dataQuotaGB == null) {
      return res
        .status(400)
        .json({ error: "title, price and dataQuotaGB are required" });
    }

    const plan = await prisma.plan.create({
      data: {
        title,
        description,
        price: parseFloat(price),
        dataQuotaGB: parseInt(dataQuotaGB),
        speedMbps: speedMbps ? parseInt(speedMbps) : null,
        active: active !== undefined ? Boolean(active) : true,
        createdBy: req.user ? req.user.id : null, // assuming user.id exists
      },
    });

    res.status(201).json(plan);
  } catch (err) {
    console.error("createPlan:", err);
    res.status(500).json({ error: err.message });
  }
};

// PUT /plans/:id - update plan
exports.updatePlan = async (req, res) => {
  try {
    const updated = await prisma.plan.update({
      where: { id: parseInt(req.params.id) },
      data: req.body,
    });
    res.json(updated);
  } catch (err) {
    console.error("updatePlan:", err);
    if (err.code === "P2025") {
      return res.status(404).json({ error: "Plan not found" });
    }
    res.status(500).json({ error: err.message });
  }
};

// DELETE /plans/:id - delete plan
exports.deletePlan = async (req, res) => {
  try {
    await prisma.plan.delete({
      where: { id: parseInt(req.params.id) },
    });
    res.json({ message: "Plan deleted" });
  } catch (err) {
    console.error("deletePlan:", err);
    if (err.code === "P2025") {
      return res.status(404).json({ error: "Plan not found" });
    }
    res.status(500).json({ error: err.message });
  }
};
