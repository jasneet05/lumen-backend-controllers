const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();
const bcrypt = require("bcryptjs");

/**
 * POST /users
 * Create/Register new user
 */
exports.createUser = async (req, res) => {
  try {
    const { name, email, password, phone, role } = req.body;

    if (!name || !email || !password) {
      return res
        .status(400)
        .json({ error: "name, email and password are required" });
    }

    // check if email exists
    const exists = await prisma.user.findUnique({ where: { email } });
    if (exists) return res.status(409).json({ error: "Email already registered" });

    const hashed = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        password: hashed,
        phone,
        role: role || "user",
      },
    });

    // do not return password
    const { password: _, ...safeUser } = user;
    res.status(201).json({ message: "User created", user: safeUser });
  } catch (err) {
    console.error("createUser:", err);
    res.status(500).json({ error: err.message });
  }
};

/**
 * GET /users/:id
 * Fetch profile by user_id
 */
exports.getUser = async (req, res) => {
  try {
    const id = parseInt(req.params.id);

    // allow admin to fetch any profile OR user can fetch own profile
    if (!req.user) return res.status(401).json({ error: "Unauthorized" });
    if (req.user.role !== "admin" && req.user.id !== id) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        createdAt: true,
      },
    });

    if (!user) return res.status(404).json({ error: "User not found" });
    res.json(user);
  } catch (err) {
    console.error("getUser:", err);
    res.status(500).json({ error: err.message });
  }
};
