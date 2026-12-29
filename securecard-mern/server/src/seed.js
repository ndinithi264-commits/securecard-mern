import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { Admin, Card, Audit, Tx, Report, FraudCase, Content, Notification, LoginSession } from './models.js';

await mongoose.connect(process.env.MONGO_URI);
await Promise.all([Admin.deleteMany(), Card.deleteMany(), Audit.deleteMany(), Tx.deleteMany(), Report.deleteMany(), FraudCase.deleteMany(), Content.deleteMany(), Notification.deleteMany(), LoginSession.deleteMany()]);
await Admin.create([
  { name: 'Super Admin', email: 'admin@securecard.test', role: 'super_admin', passwordHash: await bcrypt.hash('Admin@12345', 10) },
  { name: 'Fraud Analyst', email: 'fraud@securecard.test', role: 'fraud_analyst', passwordHash: await bcrypt.hash('Admin@12345', 10) },
  { name: 'Card Operations', email: 'cards@securecard.test', role: 'card_ops', passwordHash: await bcrypt.hash('Cards@12345', 10) },
  { name: 'Support Agent', email: 'support@securecard.test', role: 'support', passwordHash: await bcrypt.hash('Support@123', 10) },
]);
await Admin.create({ name: 'Dinithi Perera', email: 'dinithi@securecard.test', role: 'customer', customerId: 'C001', passwordHash: await bcrypt.hash('Customer@123', 10) });
await Tx.create([
  { customerId: 'C001', merchant: 'Keells Super', category: 'Groceries', amount: 4820.5 },
  { customerId: 'C001', merchant: 'Uber', category: 'Transport', amount: 1350 },
  { customerId: 'C001', merchant: 'Netflix', category: 'Entertainment', amount: 2190, status: 'pending' },
  { customerId: 'C001', merchant: 'Online Store XYZ', category: 'Shopping', amount: 18900, status: 'failed' },
  { customerId: 'C001', merchant: 'Dialog Axiata', category: 'Bills', amount: 1500 },
]);
await Card.create([
  { customerName: 'Dinithi Perera', customerId: 'C001', last4: '4821', kind: 'debit', expiry: '08/28', balance: 125000 },
  { customerName: 'Dinithi Perera', customerId: 'C001', last4: '9034', kind: 'credit', expiry: '03/27', balance: 68500 },
  { customerName: 'Kasun Silva', customerId: 'C002', last4: '1177', kind: 'debit', expiry: '11/27', balance: 42000 },
]);
await Card.findOne({ customerId: 'C001', last4: '9034' }).then(async (replacementCard) => {
  await Report.create({ customerId: 'C001', cardId: replacementCard?.id || 'seed-replacement-placeholder', type: 'block', status: 'pending', replacementRequested: true });
});
await Tx.findOne({ customerId: 'C001', merchant: 'Online Store XYZ' }).then(async (suspiciousTransaction) => {
  await FraudCase.create({ customerId: 'C001', transactionId: suspiciousTransaction?.id || 'seed-transaction-placeholder', merchant: 'Online Store XYZ', amount: 18900, status: 'open', source: 'customer' });
});
await Content.create([
  { key: 'faq', title: 'Frequently asked questions', body: 'Use temporary freeze for short-term protection and permanent block for lost or stolen cards.', updatedBy: 'system' },
  { key: 'terms', title: 'Terms and conditions', body: 'SecureCard is a simulated banking application. No real card is affected.', updatedBy: 'system' },
  { key: 'emergency', title: 'Emergency contact', body: 'Sample hotline: +94 11 555 0100. Available 24/7.', updatedBy: 'system' },
]);
console.log('Seeded sample data');
await mongoose.disconnect();
