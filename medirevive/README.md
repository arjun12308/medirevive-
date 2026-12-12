# MediRevive - AI-Assisted Medicine Donation Safety & Redistribution Platform

Stack (as in the paper): **React.js** (Vite) · **Node.js + Express** · **Sequelize ORM** (SQLite dev / PostgreSQL prod) ·
**node-cron** (Expiry-Alert Engine) · **JWT + bcrypt(js)** · **Tesseract OCR** (tesseract.js) · **Haversine** · **Role-based middleware**.

## 1. Run it (needs Node.js 18+ and internet for the first `npm install`)

```bash
# from the project root
npm run setup        # installs backend + frontend packages (once)
npm run build        # builds the React app (once)
npm start            # http://localhost:5000  (API + website on ONE port - best for the demo)
```
Demo data loads automatically on first start. Optional developer mode (hot reload): `npm run dev:api` and `npm run dev:web` -> http://localhost:5173.
To use PostgreSQL: copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL`.
Core-logic unit tests: `npm test` (Haversine, MFSSS, OCR parsing, eligibility).

### Demo accounts
| Role | Email | Password |
|---|---|---|
| Admin | admin@medirevive.com | Admin@123 |
| Donor (low trust) | donor1@demo.com | Demo@123 |
| Donor (high trust) | donor2@demo.com | Demo@123 |
| Collection Center (verified) | center1@demo.com | Demo@123 |
| Collection Center (NOT yet verified) | center4@demo.com | Demo@123 |
| Receiver (Rohini, Delhi) | receiver@demo.com | Demo@123 |
| Delivery agent | agent1@demo.com / agent2@demo.com | Demo@123 |

## 2. 10-minute demo script for the externals
1. **Problem + pipeline** - show the poster, then log in as **Donor**.
2. **Stage 1 AI-OCR** - Donate tab: upload a photo of a medicine strip (or paste text such as `PARACETAMOL 500 mg / B.No: PCT2417 / Exp: 08/2027` and click *Re-parse*). Name, batch, expiry auto-fill.
3. **Stage 2 Eligibility** - type `Tramadol 50mg`: the controlled-drug warning appears. Type `Insulin`: blocked (cold-chain). Submit a normal listing.
4. **Center verification** - login as **center1**: verify the listing, choose packaging condition. Try approving *Tramadol* without ticking *pharmacist review* -> refused. Condition "Damaged" -> rejected outright.
5. **Admin** - login as **admin**: show center verification (center4 is unverified and cannot verify anything), then **MFSSS settings** (change weights live, they must sum to 1).
6. **Stage 3 MFSSS** - login as **receiver** -> *Why MFSSS? (compare)*: left = nearest-first portal (22-day-expiry Paracetamol from a low-trust donor wins); right = MediRevive (160-day, sealed, high-trust listing wins). Open *Find medicine* to show the score ring and 4-factor breakdown.
7. **Stage 4 Expiry Engine** - Admin -> *Expiry engine*: set "simulate date" ~40 days ahead -> Run. Pending and verified stock near expiry is removed, donors get alerts. Dashboard -> *Reset demo data* afterwards.
8. **Stage 5 Delivery** - receiver requests -> center approves -> nearest agent is auto-assigned by Haversine -> login as **agent1**: Picked up -> Delivered. Receiver sees the status log.

## 3. What makes it different (paper claims -> code)
| Claim in the paper | Where |
|---|---|
| MFSSS composite 0-100 score (shelf-life, trust, condition, distance; w = .35/.25/.20/.20, configurable) | `backend/src/services/mfsss.js`, Admin -> MFSSS settings |
| Independent scheduled Expiry-Alert Engine as a hard gate before ranking (verified AND pending, every 24h @ 02:00) | `backend/src/services/expiry.js` |
| AI-OCR listing extraction (Tesseract) pre-fills name/batch/expiry | `services/ocr.js`, `routes/medicines.js` |
| Prescription/eligibility check - controlled drugs need mandatory pharmacist-level review; cold-chain blocked | `services/eligibility.js`, verify route |
| Mandatory NGO/pharmacy verification (Admin verifies centers) | `routes/admin.js`, `routes/medicines.js` |
| Haversine proximity (distance is one input of MFSSS, not the ranking key) | `services/haversine.js` |
| Delivery-agent pickup (extended status on Request entity, nearest agent via Haversine) | `routes/requests.js` |
| Role-based middleware (unverified listing never returned; non-admin approve -> 403) | `middleware/auth.js` |
| Transparent request status log, alerts, analytics | `Request.history`, Alerts, Admin dashboard |
| "Why MFSSS?" side-by-side comparison vs nearest-first | Receiver -> compare tab |

## 4. Notes & honest limitations
- OCR: tesseract.js downloads its English language data on first use (internet needed once). With no internet use the *paste text -> Re-parse* box.
- Default auto-removal threshold is 15 days of shelf life (Admin-configurable) so that "10 days left -> removed" in your test table holds; the 30-day window sends donor reminders.
- Eligibility is a keyword lookup (advisory), exactly as stated in the paper's limitations. It does not verify drug authenticity, cold-chain history or legal eligibility.
- Uses `bcryptjs` (pure-JS bcrypt) so it installs on Windows without a compiler.
