import crypto from 'crypto';
import { Audit } from './models.js';

export async function writeAudit(values) {
  const previous = await Audit.findOne().sort('-createdAt').select('hash');
  const previousHash = previous?.hash || 'genesis';
  const record = {
    ...values,
    previousHash,
  };
  record.hash = crypto
    .createHash('sha256')
    .update(JSON.stringify(record))
    .digest('hex');
  return Audit.create(record);
}
