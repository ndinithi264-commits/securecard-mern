import mongoose from 'mongoose';
const { Schema, model } = mongoose;

// Roles: super_admin, card_ops, fraud_analyst, support
export const Admin = model('Admin', new Schema({
  name: String,
  email: { type: String, unique: true, lowercase: true },
  passwordHash: String,
  role: { type: String, enum: ['super_admin', 'card_ops', 'fraud_analyst', 'support', 'customer'] },
  active: { type: Boolean, default: true },
  customerId: String,
  settings: { biometric: { type: Boolean, default: true }, mfa: { type: Boolean, default: true }, alerts: { type: Boolean, default: true } },
  profile: { phone: String, language: { type: String, default: 'English' }, notificationPreferences: { transaction: { type: Boolean, default: true }, security: { type: Boolean, default: true }, marketing: { type: Boolean, default: false } } },
  resetOtp: { codeHash: String, expiresAt: Date },
  failedAttempts: { type: Number, default: 0 },
  lockedUntil: Date,
}, { timestamps: true }));

// Only masked data is stored: never CVV, PIN or full card number.
export const Card = model('Card', new Schema({
  customerName: String,
  customerId: String,
  last4: String,
  kind: { type: String, enum: ['debit', 'credit'] },
  expiry: String,
  balance: { type: Number, default: 0 },
  status: { type: String, enum: ['active', 'frozen', 'blocked'], default: 'active' },
  dailyLimit: { type: Number, default: 50000 },
  controls: { online: { type: Boolean, default: true }, international: { type: Boolean, default: false }, atm: { type: Boolean, default: true } },
  replacementRequested: { type: Boolean, default: false },
}, { timestamps: true }));

export const Audit = model('Audit', new Schema({
  adminEmail: String, role: String, action: String,
  cardId: String, reason: String, result: String,
  previousHash: String,
  hash: String,
}, { timestamps: true }));

export const Tx = model('Tx', new Schema({
  customerId: String, merchant: String, category: String, amount: Number,
  status: { type: String, enum: ['successful', 'pending', 'failed'], default: 'successful' },
  disputed: { type: Boolean, default: false }, date: { type: Date, default: Date.now },
}));

export const Report = model('Report', new Schema({
  customerId: String, cardId: String, type: { type: String, enum: ['lost', 'stolen', 'block'] },
  status: { type: String, enum: ['pending', 'approved', 'rejected', 'replacement_processing', 'completed'], default: 'pending' },
  replacementRequested: { type: Boolean, default: false },
  decisionReason: String,
  reviewedBy: String,
}, { timestamps: true }));

export const Notification = model('Notification', new Schema({
  customerId: String,
  title: String,
  message: String,
  kind: { type: String, enum: ['transaction', 'security', 'suspicious', 'card'], default: 'security' },
  read: { type: Boolean, default: false },
}, { timestamps: true }));

export const FraudCase = model('FraudCase', new Schema({
  customerId: String,
  transactionId: String,
  merchant: String,
  amount: Number,
  status: { type: String, enum: ['open', 'under_review', 'confirmed_fraud', 'resolved', 'escalated'], default: 'open' },
  source: { type: String, enum: ['system', 'customer'], default: 'system' },
  notes: [{ adminEmail: String, text: String, createdAt: { type: Date, default: Date.now } }],
  escalatedTo: String,
}, { timestamps: true }));

export const Content = model('Content', new Schema({
  key: { type: String, unique: true },
  title: String,
  body: String,
  updatedBy: String,
}, { timestamps: true }));

export const LoginSession = model('LoginSession', new Schema({
  accountId: String,
  email: String,
  customerId: String,
  role: String,
  device: String,
  ipAddress: String,
  active: { type: Boolean, default: true },
  lastSeenAt: { type: Date, default: Date.now },
  endedAt: Date,
}, { timestamps: true }));
