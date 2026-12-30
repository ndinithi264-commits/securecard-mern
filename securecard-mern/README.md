# SecureCard (MERN) - customer app + admin portal
MongoDB + Express + React + Node. The bank is SIMULATED; no real card is affected.
(Your original brief named PostgreSQL; this version uses MongoDB.)

## Run
1. Start MongoDB (local or Atlas URI).
2. Copy `backend/.env.example` to `backend/.env`, set `MONGO_URI` and `JWT_SECRET`, and keep `PORT=5001`.
3. `cd backend && npm install && npm run seed && npm run dev`
4. `cd frontend && npm install && npm run dev -- --host 0.0.0.0 --port 5174`
5. Open http://localhost:5174/

## Sample logins
- Customer: dinithi@securecard.test / Customer@123
- Admin: admin@securecard.test / Admin@12345
- Card Operations: cards@securecard.test / Cards@12345
- Fraud Analyst: fraud@securecard.test / Admin@12345
- Support Agent: support@securecard.test / Support@123
- Demo MFA/OTP: 123456
