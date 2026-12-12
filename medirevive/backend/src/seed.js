// Demo data (Delhi region). Run: npm run seed   (also callable from Admin -> "Reset demo data")
const bcrypt = require('bcryptjs');
const { sequelize, User, CollectionCenter, Medicine, Request, Alert, ExpiryLog, Setting } = require('./models');
const { saveConfig } = require('./services/common');

const addDays = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

async function seed() {
  await sequelize.sync({ force: true });
  const pw = await bcrypt.hash('Demo@123', 10);
  const mk = (name, email, role, lat, lng, phone) => User.create({ name, email, password: pw, role, latitude: lat, longitude: lng, phone });

  const admin = await User.create({ name: 'System Admin', email: 'admin@medirevive.com', password: await bcrypt.hash('Admin@123', 10), role: 'admin' });
  const receiver = await mk('Sunita Devi (Receiver)', 'receiver@demo.com', 'receiver', 28.7195, 77.0690, '9810000001'); // Rohini
  const receiver2 = await mk('Ramesh Kumar (Receiver)', 'receiver2@demo.com', 'receiver', 28.6280, 77.0860, '9810000002');
  const donorA = await mk('Karan Malhotra (Donor)', 'donor1@demo.com', 'donor', 28.7000, 77.1000, '9820000001');
  const donorB = await mk('Meera Iyer (Donor)', 'donor2@demo.com', 'donor', 28.6700, 77.0700, '9820000002');
  const donorC = await mk('Anil Verma (Donor)', 'donor3@demo.com', 'donor', 28.6000, 77.0500, '9820000003');
  const cu1 = await mk('Rohini Seva NGO', 'center1@demo.com', 'center', 28.7240, 77.0780, '9830000001');
  const cu2 = await mk('Pitampura Health Hub', 'center2@demo.com', 'center', 28.6990, 77.1320, '9830000002');
  const cu3 = await mk('Dwarka Care Pharmacy', 'center3@demo.com', 'center', 28.5900, 77.0460, '9830000003');
  const cu4 = await mk('New Hope NGO (unverified)', 'center4@demo.com', 'center', 28.6500, 77.2300, '9830000004');
  await mk('Rahul (Delivery Agent)', 'agent1@demo.com', 'agent', 28.7300, 77.0800, '9840000001');
  await mk('Imran (Delivery Agent)', 'agent2@demo.com', 'agent', 28.6000, 77.0600, '9840000002');

  const c1 = await CollectionCenter.create({ userId: cu1.id, orgName: 'Rohini Seva NGO', registrationNumber: 'NGO/DL/2019/1101', address: 'Sector 7, Rohini, Delhi', latitude: cu1.latitude, longitude: cu1.longitude, verifiedByAdmin: true });
  const c2 = await CollectionCenter.create({ userId: cu2.id, orgName: 'Pitampura Health Hub', registrationNumber: 'PH/DL/2020/884', address: 'Pitampura, Delhi', latitude: cu2.latitude, longitude: cu2.longitude, verifiedByAdmin: true });
  const c3 = await CollectionCenter.create({ userId: cu3.id, orgName: 'Dwarka Care Pharmacy', registrationNumber: 'PH/DL/2018/512', address: 'Sector 12, Dwarka, Delhi', latitude: cu3.latitude, longitude: cu3.longitude, verifiedByAdmin: true });
  await CollectionCenter.create({ userId: cu4.id, orgName: 'New Hope NGO', registrationNumber: 'NGO/DL/2025/3001', address: 'Daryaganj, Delhi', latitude: cu4.latitude, longitude: cu4.longitude, verifiedByAdmin: false });

  const L = (donor, center, name, batch, days, qty, status, cond, extra = {}) => Medicine.create({
    medicineName: name, batchNo: batch, expiryDate: addDays(days), quantity: qty, status, conditionScore: cond,
    donorId: donor.id, centerId: center.id, controlled: false, verifiedAt: ['verified', 'delivered'].includes(status) ? new Date() : null, ...extra });

  // Trust history: Karan = low trust (1 verified, 1 rejected, 1 auto-removed), Meera = high trust, Anil = mid
  await L(donorA, c1, 'Metformin 500mg', 'MF-7781', 90, 10, 'rejected', 0.5);
  await L(donorA, c1, 'Cetirizine 10mg', 'CZ-1190', 8, 5, 'expired_removed', 1);
  for (let i = 0; i < 8; i++) await L(donorB, c3, 'Vitamin C 500mg', 'VC-' + i, 120, 2, 'delivered', 1);
  await L(donorB, c3, 'Antacid Gel', 'AG-5', 60, 1, 'rejected', 0);
  await L(donorC, c2, 'Ibuprofen 400mg', 'IB-33', 100, 4, 'delivered', 1);
  await L(donorC, c2, 'Zinc 50mg', 'ZN-12', 3, 2, 'rejected', 0.5);

  // ---- Live verified stock: the "nearest-first vs MFSSS" story ----
  await L(donorA, c1, 'Paracetamol 500mg', 'PCT-2417', 22, 20, 'verified', 0.5);          // NEAREST but short shelf-life, low trust
  await L(donorB, c3, 'Paracetamol 500mg', 'PCT-9051', 160, 30, 'verified', 1);           // farther but safe
  await L(donorC, c2, 'Paracetamol 500mg', 'PCT-3340', 95, 15, 'verified', 1);
  await L(donorC, c2, 'Amoxicillin 500mg', 'AMX-884', 140, 12, 'verified', 1);
  await L(donorB, c3, 'Cetirizine 10mg', 'CTZ-771', 175, 25, 'verified', 1);
  await L(donorA, c1, 'Omeprazole 20mg', 'OMP-120', 28, 8, 'verified', 0.5);
  await L(donorB, c1, 'Metformin 500mg', 'MET-5521', 150, 40, 'verified', 1);
  await L(donorC, c3, 'Azithromycin 250mg', 'AZ-908', 120, 6, 'verified', 1);

  // ---- Pending queue for the Center demo ----
  await L(donorB, c1, 'Dolo 650mg', 'DOLO-6650', 200, 15, 'pending', null);
  await L(donorC, c1, 'Tramadol 50mg', 'TRM-410', 110, 10, 'pending', null, { controlled: true, reviewNote: 'Controlled / prescription-only substance (tramadol) - mandatory pharmacist review before verification' });
  await L(donorB, c1, 'Pantoprazole 40mg', 'PAN-77', 25, 10, 'pending', null);            // will hit reminder window
  await L(donorA, c1, 'Levocetirizine 5mg', 'LEV-9', 40, 10, 'pending', null);            // use "simulate date" to show removal

  await Alert.create({ userId: donorA.id, type: 'expiry_reminder', message: 'Omeprazole 20mg expires in 28 days - donate/hand over soon.' });
  await saveConfig({});
  console.log('Demo data loaded.');
}
module.exports = { seed };
if (require.main === module) seed().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
