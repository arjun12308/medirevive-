const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const cfg = require('./config');
const { sequelize } = require('./models');
const { startExpiryScheduler } = require('./services/expiry');
const { getConfig } = require('./services/common');

async function main() {
  await sequelize.sync();
  const { User } = require('./models');
  if ((await User.count()) === 0) { console.log('Empty database - loading demo data...'); await require('./seed').seed(); }
  const app = express();
  app.use(cors()); app.use(express.json({ limit: '2mb' }));
  app.use('/uploads', express.static(cfg.uploadDir));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/medicines', require('./routes/medicines'));
  app.use('/api/requests', require('./routes/requests'));
  app.use('/api/admin', require('./routes/admin'));
  app.get('/api/health', (req, res) => res.json({ ok: true, name: 'MediRevive' }));
  const dist = path.join(__dirname, '..', '..', 'frontend', 'dist');
  if (fs.existsSync(dist)) { app.use(express.static(dist)); app.get(/^\/(?!api|uploads).*/, (req, res) => res.sendFile(path.join(dist, 'index.html'))); }
  else app.get('/', (req, res) => res.send('MediRevive API running. Start the frontend with "npm run dev:web" (http://localhost:5173) or build it with "npm run build".'));
  app.use((err, req, res, next) => res.status(500).json({ error: err.message }));
  startExpiryScheduler((await getConfig()).cronExpr);
  app.listen(cfg.port, () => console.log(`MediRevive running -> http://localhost:${cfg.port}`));
}
main().catch((e) => { console.error(e); process.exit(1); });
