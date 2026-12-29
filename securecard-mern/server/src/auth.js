import jwt from 'jsonwebtoken';
import { Admin } from './models.js';

/** Verifies the JWT and enforces role-based access (least privilege). */
export const auth = (roles = []) => async (req, res, next) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  try {
    const user = jwt.verify(token, process.env.JWT_SECRET);
    if (roles.length && !roles.includes(user.role)) {
      return res.status(403).json({ error: 'Forbidden for your role' });
    }
    const account = await Admin.findById(user.id);
    if (!account || !account.active) {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
  }
};
