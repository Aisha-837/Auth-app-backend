const jwt = require("jsonwebtoken");
const User = require("../models/User");

const signToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });

const clientInfo = (req) => ({
  lastLoginIp: req.headers["x-forwarded-for"]?.split(",")[0] || req.socket.remoteAddress,
  lastLoginAgent: req.headers["user-agent"],
});

// POST /api/auth/register
exports.register = async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password)
      return res.status(400).json({ message: "Name, email and password are required" });
    if (password.length < 6)
      return res.status(400).json({ message: "Password must be at least 6 characters" });

    const exists = await User.findOne({ email: email.toLowerCase() });
    if (exists) return res.status(409).json({ message: "This email is already registered" });

    const user = await User.create({
      name,
      email,
      password,
      loginCount: 1,
      lastLoginAt: new Date(),
      ...clientInfo(req),
    });

    res.status(201).json({ token: signToken(user._id), user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// POST /api/auth/login
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ message: "Email and password are required" });

    const user = await User.findOne({ email: email.toLowerCase() }).select("+password");
    if (!user || !(await user.comparePassword(password)))
      return res.status(401).json({ message: "Incorrect email or password" });

    user.loginCount += 1;
    user.lastLoginAt = new Date();
    Object.assign(user, clientInfo(req));
    await user.save();

    res.json({ token: signToken(user._id), user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// GET /api/auth/me
exports.getMe = (req, res) => res.json({ user: req.user });

// PUT /api/auth/me
exports.updateMe = async (req, res) => {
  try {
    const { name, bio } = req.body;
    if (name !== undefined) {
      if (!name.trim()) return res.status(400).json({ message: "Name cannot be empty" });
      req.user.name = name;
    }
    if (bio !== undefined) req.user.bio = bio;
    await req.user.save();
    res.json({ user: req.user });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
