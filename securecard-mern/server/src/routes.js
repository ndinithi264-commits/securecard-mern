import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { Admin, Card, Audit, Notification, Report, FraudCase, Content, Tx, LoginSession } from './models.js';
import { auth } from './auth.js';
import { writeAudit } from './audit.js';
import me from './customer.js';

const r = Router();

// SIMULATED bank: replace with the authorised bank API client later.
const simulatedBank = async (frozen) => {
  await new Promise((ok) => setTimeout(ok, 800));
  return frozen ? 'frozen' : 'active';
};

r.post('/auth/login',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }), // brute-force protection
  async (req, res) => {
    const { email, password } = req.body;
    const admin = await Admin.findOne({ email: String(email).toLowerCase(), active: true });
    if (admin && admin.lockedUntil && admin.lockedUntil > new Date()) {
      return res.status(423).json({ error: 'Account temporarily locked after repeated failed attempts.' });
    }
    if (!admin || !(await bcrypt.compare(String(password), admin.passwordHash))) {
      if (admin) {
        admin.failedAttempts = (admin.failedAttempts || 0) + 1;
        if (admin.failedAttempts >= 5) admin.lockedUntil = new Date(Date.now() + 15 * 60 * 1000);
        await admin.save();
      }
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    if (admin.role !== 'customer') {
      if (!req.body.mfaCode) return res.json({ mfaRequired: true, email: admin.email });
      if (req.body.mfaCode !== '123456') return res.status(401).json({ error: 'Invalid MFA code. Demo code: 123456' });
    }
    admin.failedAttempts = 0;
    admin.lockedUntil = undefined;
    await admin.save();
    if (req.body.mfaCode) {
      if (req.body.mfaCode !== '123456') return res.status(401).json({ error: 'Invalid MFA code. Demo code: 123456' });
    } else if (admin.settings?.mfa) {
      return res.json({ mfaRequired: true, email: admin.email });
    }
    const token = jwt.sign({ id: admin.id, email: admin.email, role: admin.role, customerId: admin.customerId },
      process.env.JWT_SECRET, { expiresIn: '30m' }); // session timeout
    await LoginSession.create({
      accountId: admin.id,
      email: admin.email,
      customerId: admin.customerId,
      role: admin.role,
      device: String(req.headers['user-agent'] || 'Unknown browser'),
      ipAddress: String(req.ip || req.socket?.remoteAddress || 'Unknown'),
      active: true,
      lastSeenAt: new Date(),
    });
    await writeAudit({ adminEmail: admin.email, role: admin.role, action: 'LOGIN', reason: 'Successful authenticated login', result: 'confirmed' });
    res.json({ token, user: { name: admin.name, email: admin.email, role: admin.role } });
  });

r.post('/auth/logout', auth(), async (req, res) => {
  await LoginSession.updateMany({ accountId: req.user.id, active: true }, { active: false, endedAt: new Date() });
  await writeAudit({ adminEmail: req.user.email, role: req.user.role, action: 'LOGOUT', reason: 'User initiated logout', result: 'confirmed' });
  res.json({ ok: true });
});

r.post('/auth/forgot', rateLimit({ windowMs: 15 * 60 * 1000, max: 5 }), async (req, res) => {
  const email = String(req.body.email || '').toLowerCase();
  const admin = await Admin.findOne({ email });
  if (admin) {
    const code = '123456';
    admin.resetOtp = { codeHash: await bcrypt.hash(code, 10), expiresAt: new Date(Date.now() + 10 * 60 * 1000) };
    await admin.save();
  }
  res.json({ ok: true, message: 'If the account exists, an OTP was sent.', demoOtp: '123456' });
});

r.post('/auth/reset', rateLimit({ windowMs: 15 * 60 * 1000, max: 5 }), async (req, res) => {
  const email = String(req.body.email || '').toLowerCase();
  const password = String(req.body.password || '');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ error: 'Valid email required' });
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' });
  const admin = await Admin.findOne({ email });
  if (!admin?.resetOtp?.codeHash || !admin.resetOtp.expiresAt || admin.resetOtp.expiresAt < new Date()) {
    return res.status(400).json({ error: 'OTP expired or invalid' });
  }
  if (!(await bcrypt.compare(String(req.body.otp || ''), admin.resetOtp.codeHash))) {
    return res.status(400).json({ error: 'Invalid OTP' });
  }
  admin.passwordHash = await bcrypt.hash(password, 10);
  admin.resetOtp = undefined;
  await admin.save();
  await Notification.create({ customerId: admin.customerId, kind: 'security', title: 'Password changed', message: 'Your SecureCard password was reset successfully.' });
  res.json({ ok: true });
});

r.get('/cards', auth(), async (req, res) => {
  const q = String(req.query.q || '').trim();
  const filter = q ? { $or: [
    { customerName: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
    { customerId: q }, { last4: q }] } : {};
  res.json(await Card.find(filter).sort('customerName'));
});

r.post('/cards/:id/freeze', auth(['super_admin', 'card_ops']), async (req, res) => {
  const { frozen, reason } = req.body;
  if (!reason || reason.trim().length < 3) return res.status(400).json({ error: 'A reason is required' });
  const card = await Card.findById(req.params.id);
  if (!card) return res.status(404).json({ error: 'Card not found' });
  if (card.status === 'blocked') return res.status(409).json({ error: 'Blocked cards cannot be changed' });
  try {
    card.status = await simulatedBank(!!frozen); // status changes only after bank confirms
    await card.save();
    await writeAudit({ adminEmail: req.user.email, role: req.user.role,
      action: frozen ? 'FREEZE_CARD' : 'UNFREEZE_CARD', cardId: card.id, reason, result: 'confirmed' });
    res.json(card);
  } catch {
    await writeAudit({ adminEmail: req.user.email, role: req.user.role,
      action: 'FREEZE_CARD', cardId: card.id, reason, result: 'failed' });
    res.status(502).json({ error: 'Bank did not confirm. Card status unchanged.' });
  }
});

r.get('/audit', auth(['super_admin', 'fraud_analyst']), async (req, res) => {
  const filter = {};
  if (req.query.action) filter.action = new RegExp(req.query.action.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  if (req.query.admin) filter.adminEmail = new RegExp(req.query.admin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  res.json(await Audit.find(filter).sort('-createdAt').limit(100));
});

r.get('/admin/dashboard', auth(['super_admin', 'card_ops', 'fraud_analyst', 'support']), async (_req, res) => {
  const [active, frozen, blocked, openReports, pendingReports, openFraud] = await Promise.all([
    Card.countDocuments({ status: 'active' }), Card.countDocuments({ status: 'frozen' }), Card.countDocuments({ status: 'blocked' }),
    Report.countDocuments({ status: 'pending' }), Report.countDocuments({ status: { $ne: 'pending' }, status: { $ne: 'completed' } }),
    FraudCase.countDocuments({ status: { $nin: ['resolved'] } }),
  ]);
  res.json({ active, frozen, blocked, openReports, pendingRequests: pendingReports, openFraud });
});

r.get('/admin/customers', auth(['super_admin', 'card_ops', 'support']), async (req, res) => {
  const q = String(req.query.q || '').trim();
  const filter = q ? { $or: [
    { name: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
    { email: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
    { customerId: q },
  ] } : {};
  const customers = await Admin.find({ role: 'customer', ...filter }).select('name email customerId active createdAt');
  const ids = customers.map((u) => u.customerId);
  const cards = await Card.find({ customerId: { $in: ids } }).select('customerName customerId last4 kind expiry status balance dailyLimit controls');
  res.json(customers.map((u) => ({ ...u.toObject(), cards: cards.filter((c) => c.customerId === u.customerId) })));
});

r.get('/admin/customers/:customerId/sessions', auth(['super_admin', 'card_ops', 'support']), async (req, res) => {
  res.json(await LoginSession.find({ customerId: req.params.customerId }).sort('-lastSeenAt').limit(100));
});
r.post('/admin/sessions/:id/end', auth(['super_admin', 'card_ops', 'support']), async (req, res) => {
  if (!req.body.reason || String(req.body.reason).trim().length < 3) return res.status(400).json({ error: 'A reason is required' });
  const session = await LoginSession.findById(req.params.id);
  if (!session) return res.status(404).json({ error: 'Session not found' });
  session.active = false;
  session.endedAt = new Date();
  await session.save();
  await writeAudit({ adminEmail: req.user.email, role: req.user.role, action: 'END_SESSION', reason: req.body.reason, result: 'confirmed' });
  res.json(session);
});

r.get('/admin/accounts', auth(['super_admin']), async (_req, res) =>
  res.json(await Admin.find({ role: { $ne: 'customer' } }).select('name email role active createdAt')));
r.post('/admin/accounts', auth(['super_admin']), async (req, res) => {
  const { name, email, password, role } = req.body;
  if (!name || !email || String(password || '').length < 8 || !['super_admin','card_ops','fraud_analyst','support'].includes(role)) {
    return res.status(400).json({ error: 'Valid name, email, 8+ character password and role required' });
  }
  if (await Admin.findOne({ email: String(email).toLowerCase() })) return res.status(409).json({ error: 'Email already exists' });
  await Admin.create({ name, email: String(email).toLowerCase(), role, active: true, passwordHash: await bcrypt.hash(password, 10) });
  await writeAudit({ adminEmail: req.user.email, role: req.user.role, action: 'CREATE_ADMIN', reason: req.body.reason || 'Admin account created', result: 'confirmed' });
  res.status(201).json({ ok: true });
});
r.patch('/admin/accounts/:id', auth(['super_admin']), async (req, res) => {
  const u = await Admin.findById(req.params.id);
  if (!u || u.role === 'customer') return res.status(404).json({ error: 'Admin not found' });
  if (typeof req.body.active === 'boolean') u.active = req.body.active;
  if (['super_admin','card_ops','fraud_analyst','support'].includes(req.body.role)) u.role = req.body.role;
  await u.save();
  await writeAudit({ adminEmail: req.user.email, role: req.user.role, action: 'UPDATE_ADMIN', reason: req.body.reason || 'Admin account updated', result: 'confirmed' });
  res.json(u);
});

r.patch('/admin/cards/:id/limit', auth(['super_admin', 'card_ops']), async (req, res) => {
  if (!req.body.reason || String(req.body.reason).trim().length < 3) return res.status(400).json({ error: 'A reason is required' });
  const limit = Number(req.body.dailyLimit);
  if (!Number.isFinite(limit) || limit < 0 || limit > 1000000) return res.status(400).json({ error: 'Daily limit must be within bank policy' });
  const card = await Card.findById(req.params.id);
  if (!card) return res.status(404).json({ error: 'Card not found' });
  card.dailyLimit = limit;
  await card.save();
  await writeAudit({ adminEmail: req.user.email, role: req.user.role, action: 'ADJUST_CARD_LIMIT', cardId: card.id, reason: req.body.reason, result: 'confirmed' });
  res.json(card);
});

r.get('/admin/reports', auth(['super_admin', 'card_ops', 'support']), async (req, res) => {
  const status = String(req.query.status || '');
  const filter = status ? { status } : {};
  res.json(await Report.find(filter).sort('-createdAt').limit(200));
});
r.patch('/admin/reports/:id', auth(['super_admin', 'card_ops']), async (req, res) => {
  const report = await Report.findById(req.params.id);
  if (!report) return res.status(404).json({ error: 'Request not found' });
  if (!req.body.reason || String(req.body.reason).trim().length < 3) return res.status(400).json({ error: 'A reason is required' });
  if (!['approved','rejected','replacement_processing','completed'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid status' });
  report.status = req.body.status;
  report.decisionReason = req.body.reason;
  report.reviewedBy = req.user.email;
  report.replacementRequested = req.body.status === 'replacement_processing' || req.body.status === 'completed';
  if (req.body.status === 'approved' || req.body.status === 'completed') {
    const card = await Card.findById(report.cardId);
    if (card) { card.status = 'blocked'; await card.save(); }
  }
  await report.save();
  await writeAudit({ adminEmail: req.user.email, role: req.user.role, action: 'DECIDE_CARD_REPORT', cardId: report.cardId, reason: req.body.reason, result: req.body.status });
  res.json(report);
});

r.get('/admin/fraud', auth(['super_admin', 'fraud_analyst']), async (req, res) => {
  const status = String(req.query.status || '');
  const filter = status ? { status } : {};
  res.json(await FraudCase.find(filter).sort('-updatedAt').limit(200));
});
r.patch('/admin/fraud/:id', auth(['super_admin', 'fraud_analyst']), async (req, res) => {
  const c = await FraudCase.findById(req.params.id);
  if (!c) return res.status(404).json({ error: 'Case not found' });
  if (!req.body.reason || String(req.body.reason).trim().length < 3) return res.status(400).json({ error: 'A reason or note is required' });
  if (req.body.status && !['open','under_review','confirmed_fraud','resolved','escalated'].includes(req.body.status)) return res.status(400).json({ error: 'Invalid status' });
  if (req.body.status) c.status = req.body.status;
  if (req.body.escalate) { c.status = 'escalated'; c.escalatedTo = 'Fraud Operations Team'; }
  c.notes.push({ adminEmail: req.user.email, text: req.body.reason });
  await c.save();
  await writeAudit({ adminEmail: req.user.email, role: req.user.role, action: 'UPDATE_FRAUD_CASE', reason: req.body.reason, result: c.status });
  res.json(c);
});

r.post('/admin/notifications', auth(['super_admin', 'support']), async (req, res) => {
  if (!req.body.customerId || !req.body.title || !req.body.message) return res.status(400).json({ error: 'Customer, title and message required' });
  await Notification.create({ customerId: req.body.customerId, kind: req.body.kind || 'security', title: req.body.title, message: req.body.message });
  await writeAudit({ adminEmail: req.user.email, role: req.user.role, action: 'SEND_NOTIFICATION', reason: req.body.reason || 'Customer notification sent', result: 'confirmed' });
  res.status(201).json({ ok: true });
});
r.get('/admin/content', auth(['super_admin', 'support']), async (_req, res) => res.json(await Content.find().sort('key')));
r.put('/admin/content/:key', auth(['super_admin', 'support']), async (req, res) => {
  if (!req.body.title || !req.body.body) return res.status(400).json({ error: 'Title and content required' });
  const content = await Content.findOneAndUpdate({ key: req.params.key }, { title: req.body.title, body: req.body.body, updatedBy: req.user.email }, { upsert: true, new: true });
  await writeAudit({ adminEmail: req.user.email, role: req.user.role, action: 'UPDATE_CONTENT', reason: req.body.reason || 'Content updated', result: 'confirmed' });
  res.json(content);
});
r.get('/admin/export', auth(['super_admin', 'fraud_analyst', 'card_ops']), async (req, res) => {
  const type = String(req.query.type || 'card');
  let rows = [];
  if (type === 'fraud') rows = await FraudCase.find().sort('-updatedAt');
  else if (type === 'activity') rows = await Audit.find().sort('-createdAt');
  else rows = await Card.find().sort('customerName');
  const fields = type === 'fraud' ? ['customerId','merchant','amount','status','createdAt'] : type === 'activity' ? ['adminEmail','role','action','reason','result','createdAt'] : ['customerName','customerId','last4','kind','status','dailyLimit','balance'];
  const csv = [fields.join(','), ...rows.map((r) => fields.map((f) => JSON.stringify(r[f] ?? '')).join(','))].join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename=${type}-report.csv`);
  res.send(csv);
});

r.get('/health', (_req, res) => res.json({ ok: true, simulated: true, mongo: mongoose.connection.readyState === 1 }));

r.use('/me', me);

export default r;
