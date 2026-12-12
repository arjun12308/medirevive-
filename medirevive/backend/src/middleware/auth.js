const jwt = require('jsonwebtoken');
const { User } = require('../models');
const cfg = require('../config');
// Role-based middleware (Donor / Center / Receiver / Agent / Admin) enforced at the API layer
module.exports = (...roles) => async (req, res, next) => {
  try {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Login required' });
    const payload = jwt.verify(token, cfg.jwtSecret);
    const user = await User.findByPk(payload.id);
    if (!user) return res.status(401).json({ error: 'User not found' });
    if (roles.length && !roles.includes(user.role)) return res.status(403).json({ error: 'Forbidden: insufficient role' });
    req.user = user; next();
  } catch (e) { res.status(401).json({ error: 'Invalid or expired session' }); }
};
