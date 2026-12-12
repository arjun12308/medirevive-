try { require('dotenv').config(); } catch (e) { /* dotenv optional */ }
const path = require('path');
module.exports = {
  port: process.env.PORT || 5000,
  jwtSecret: process.env.JWT_SECRET || 'medirevive-demo-secret',
  databaseUrl: process.env.DATABASE_URL || '',
  sqlitePath: path.join(__dirname, '..', 'medirevive.sqlite'),
  uploadDir: path.join(__dirname, '..', 'uploads'),
  // Defaults stored in DB (Setting table) so Admin can retune them without a code change
  defaults: {
    weights: { shelf: 0.35, trust: 0.25, condition: 0.20, distance: 0.20 },
    shelfHorizonDays: 180,        // Dmax : full-safety horizon
    defaultRadiusKm: 25,          // dmax : search radius
    reminderWindowDays: 30,       // donor reminder window
    removalThresholdDays: 15,     // <= this many days left -> expired_removed (hard safety gate)
    cronExpr: '0 2 * * *'         // every 24h at 02:00
  }
};
