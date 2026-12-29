import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { Admin, Card, Tx, Report, Notification, FraudCase, LoginSession } from './models.js';
import { auth } from './auth.js';
import { writeAudit } from './audit.js';

const r = Router();
const customer = auth(['customer']);
// SIMULATED bank; swap for the authorised bank API client later.
const bank = async (status) => { await new Promise((ok) => setTimeout(ok, 800)); return status; };
const reauth = async (req) => {
  const u = await Admin.findById(req.user.id);
  return !!u && bcrypt.compare(String(req.body.password || ''), u.passwordHash);
};
const ownCard = (req) => Card.findOne({ _id: req.params.id, customerId: req.user.customerId });

r.post('/register', rateLimit({ windowMs: 3600000, max: 20 }), async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '') || String(password).length < 8) {
    return res.status(400).json({ error: 'Valid name, email and 8+ character password required' });
  }
  if (await Admin.findOne({ email: email.toLowerCase() })) return res.status(409).json({ error: 'Email already registered' });
  await Admin.create({ name, email, role: 'customer', customerId: 'C' + Date.now(), passwordHash: await bcrypt.hash(password, 10) });
  res.status(201).json({ ok: true });
});

r.get('/cards', customer, async (req, res) => res.json(await Card.find({ customerId: req.user.customerId })));

r.post('/cards/:id/freeze', customer, async (req, res) => {
  if (!(await reauth(req))) return res.status(401).json({ error: 'Re-authentication failed' });
  const card = await ownCard(req);
  if (!card) return res.status(404).json({ error: 'Card not found' });
  if (card.status === 'blocked') return res.status(409).json({ error: 'Blocked cards cannot be changed' });
  card.status = await bank(req.body.frozen ? 'frozen' : 'active'); // only after bank confirms
  await card.save();
  await writeAudit({ adminEmail: req.user.email, role: 'customer', action: req.body.frozen ? 'FREEZE_CARD' : 'UNFREEZE_CARD', cardId: card.id, reason: 'customer self-service', result: 'confirmed' });
  res.json(card);
});

// Permanent: lost / stolen / block. Distinct from a temporary freeze.
r.post('/cards/:id/report', customer, async (req, res) => {
  if (!['lost', 'stolen', 'block'].includes(req.body.type)) return res.status(400).json({ error: 'Invalid type' });
  if (!(await reauth(req))) return res.status(401).json({ error: 'Re-authentication failed' });
  const card = await ownCard(req);
  if (!card) return res.status(404).json({ error: 'Card not found' });
  if (req.body.replacement) card.replacementRequested = true;
  await card.save();
  await Report.create({ customerId: req.user.customerId, cardId: card.id, type: req.body.type, replacementRequested: !!req.body.replacement, status: 'pending' });
  await writeAudit({ adminEmail: req.user.email, role: 'customer', action: 'REPORT_' + req.body.type.toUpperCase(), cardId: card.id, reason: 'customer report', result: 'confirmed' });
  await Notification.create({ customerId: req.user.customerId, kind: 'card', title: 'Permanent block request submitted', message: `Request for card ending ${card.last4} is pending admin approval.` });
  res.json(card);
});

r.patch('/cards/:id/settings', customer, async (req, res) => {
  if (!(await reauth(req))) return res.status(401).json({ error: 'Re-authentication failed' });
  const card = await ownCard(req);
  if (!card) return res.status(404).json({ error: 'Card not found' });
  if (req.body.dailyLimit !== undefined) {
    const limit = Number(req.body.dailyLimit);
    if (!Number.isFinite(limit) || limit < 0 || limit > 1000000) return res.status(400).json({ error: 'Daily limit must be between 0 and 1,000,000 LKR' });
    card.dailyLimit = limit;
  }
  for (const key of ['online', 'international', 'atm']) {
    if (typeof req.body[key] === 'boolean') card.controls[key] = req.body[key];
  }
  await card.save();
  await Notification.create({ customerId: req.user.customerId, kind: 'card', title: 'Card settings updated', message: `Controls updated for card ending ${card.last4}.` });
  res.json(card);
});

r.get('/transactions', customer, async (req, res) => {
  const q = String(req.query.q || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const category = String(req.query.category || '').trim();
  const status = String(req.query.status || '').trim();
  const f = { customerId: req.user.customerId,
    ...(q && { $or: [{ merchant: new RegExp(q, 'i') }, { category: new RegExp(q, 'i') }] }),
    ...(category && category !== 'All' && { category }),
    ...(status && status !== 'All' && { status }),
  };
  if (req.query.from || req.query.to) {
    f.date = {};
    if (req.query.from) f.date.$gte = new Date(String(req.query.from));
    if (req.query.to) { const end = new Date(String(req.query.to)); end.setHours(23, 59, 59, 999); f.date.$lte = end; }
  }
  res.json(await Tx.find(f).sort('-date'));
});
r.get('/transactions/:id', customer, async (req, res) => {
  const tx = await Tx.findOne({ _id: req.params.id, customerId: req.user.customerId });
  tx ? res.json(tx) : res.status(404).json({ error: 'Transaction not found' });
});
r.post('/transactions/:id/dispute', customer, async (req, res) => {
  const t = await Tx.findOneAndUpdate({ _id: req.params.id, customerId: req.user.customerId }, { disputed: true }, { new: true });
  if (!t) return res.status(404).json({ error: 'Not found' });
  await FraudCase.create({ customerId: req.user.customerId, transactionId: t.id, merchant: t.merchant, amount: t.amount, status: 'open', source: 'customer', notes: [{ adminEmail: 'customer', text: 'Customer marked transaction as suspicious' }] });
  await Notification.create({ customerId: req.user.customerId, kind: 'suspicious', title: 'Suspicious transaction reported', message: `${t.merchant} · ${t.amount} LKR was marked for review.` });
  res.json(t);
});

r.get('/summary', customer, async (req, res) => res.json(await Tx.aggregate([
  { $match: { customerId: req.user.customerId, status: 'successful' } },
  { $group: { _id: '$category', total: { $sum: '$amount' } } }, { $sort: { total: -1 } }])));

r.get('/security', customer, async (req, res) => {
  const u = await Admin.findById(req.user.id);
  if (!u) return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  res.json(u.settings);
});
r.patch('/security', customer, async (req, res) => {
  const u = await Admin.findById(req.user.id);
  if (!u) return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  for (const k of ['biometric', 'mfa', 'alerts']) if (typeof req.body[k] === 'boolean') u.settings[k] = req.body[k];
  await u.save(); res.json(u.settings);
});

r.get('/profile', customer, async (req, res) => {
  const u = await Admin.findById(req.user.id);
  if (!u) return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  res.json({ name: u.name, email: u.email, phone: u.profile?.phone || '', language: u.profile?.language || 'English', notificationPreferences: u.profile?.notificationPreferences || {} });
});
r.patch('/profile', customer, async (req, res) => {
  const u = await Admin.findById(req.user.id);
  if (!u) return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  if (typeof req.body.name === 'string' && req.body.name.trim()) u.name = req.body.name.trim();
  if (typeof req.body.phone === 'string') u.profile.phone = req.body.phone;
  if (typeof req.body.language === 'string') u.profile.language = req.body.language;
  if (req.body.notificationPreferences && typeof req.body.notificationPreferences === 'object') {
    u.profile.notificationPreferences = { ...u.profile.notificationPreferences?.toObject?.(), ...req.body.notificationPreferences };
  }
  await u.save();
  res.json({ name: u.name, email: u.email, phone: u.profile.phone, language: u.profile.language, notificationPreferences: u.profile.notificationPreferences });
});

r.get('/notifications', customer, async (req, res) =>
  res.json(await Notification.find({ customerId: req.user.customerId }).sort('-createdAt').limit(50)));
r.patch('/notifications/:id/read', customer, async (req, res) => {
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, customerId: req.user.customerId }, { read: true }, { new: true });
  n ? res.json(n) : res.status(404).json({ error: 'Notification not found' });
});

r.get('/sessions', customer, async (req, res) =>
  res.json(await LoginSession.find({ accountId: req.user.id }).sort('-lastSeenAt').limit(20)));
r.post('/sessions/:id/end', customer, async (req, res) => {
  const session = await LoginSession.findOne({ _id: req.params.id, accountId: req.user.id });
  if (!session) return res.status(404).json({ error: 'Session not found' });
  session.active = false;
  session.endedAt = new Date();
  await session.save();
  await writeAudit({ adminEmail: req.user.email, role: 'customer', action: 'END_SESSION', reason: 'User ended a trusted-device session', result: 'confirmed' });
  res.json(session);
});

export default r;
