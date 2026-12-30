import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import routes from './routes.js';

const app = express();
app.use(cors({ origin: [/^http:\/\/localhost:\d+$/] }));
app.use(express.json({ limit: '10kb' }));
app.use('/api', routes);
app.use((err, _req, res, _next) => {
  console.error('API error:', err);
  res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
});

await mongoose.connect(process.env.MONGO_URI);
app.listen(process.env.PORT || 5000, () => console.log('API running (simulated bank)'));
