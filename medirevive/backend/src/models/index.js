const { Sequelize, DataTypes } = require('sequelize');
const cfg = require('../config');

const sequelize = cfg.databaseUrl
  ? new Sequelize(cfg.databaseUrl, { logging: false })
  : new Sequelize({ dialect: 'sqlite', storage: cfg.sqlitePath, logging: false });

const User = sequelize.define('User', {
  name: { type: DataTypes.STRING, allowNull: false },
  email: { type: DataTypes.STRING, allowNull: false, unique: true },
  password: { type: DataTypes.STRING, allowNull: false },
  role: { type: DataTypes.STRING, allowNull: false },            // donor | center | receiver | agent | admin
  phone: DataTypes.STRING,
  latitude: DataTypes.FLOAT,
  longitude: DataTypes.FLOAT,
  available: { type: DataTypes.BOOLEAN, defaultValue: true }      // delivery-agent availability
});

const CollectionCenter = sequelize.define('CollectionCenter', {
  orgName: { type: DataTypes.STRING, allowNull: false },
  registrationNumber: DataTypes.STRING,
  address: DataTypes.STRING,
  verifiedByAdmin: { type: DataTypes.BOOLEAN, defaultValue: false },
  latitude: DataTypes.FLOAT,
  longitude: DataTypes.FLOAT
});

const Medicine = sequelize.define('Medicine', {
  medicineName: { type: DataTypes.STRING, allowNull: false },
  batchNo: DataTypes.STRING,
  expiryDate: { type: DataTypes.DATEONLY, allowNull: false },
  quantity: { type: DataTypes.INTEGER, defaultValue: 1 },
  // pending | verified | rejected | expired_removed | delivered
  status: { type: DataTypes.STRING, defaultValue: 'pending' },
  conditionScore: DataTypes.FLOAT,                // 1 sealed, 0.5 minor wear, 0 damaged (set by Center)
  controlled: { type: DataTypes.BOOLEAN, defaultValue: false },
  reviewNote: DataTypes.TEXT,
  ocrText: DataTypes.TEXT,
  imagePath: DataTypes.STRING,
  slipPath: DataTypes.STRING,
  reminderSent: { type: DataTypes.BOOLEAN, defaultValue: false },
  verifiedAt: DataTypes.DATE
});

const Request = sequelize.define('Request', {
  quantityRequested: { type: DataTypes.INTEGER, defaultValue: 1 },
  // requested | approved | picked_up | delivered | rejected
  status: { type: DataTypes.STRING, defaultValue: 'requested' },
  history: { type: DataTypes.JSON, defaultValue: [] }   // Request Status Log
});

const Alert = sequelize.define('Alert', {
  type: DataTypes.STRING, message: DataTypes.TEXT, read: { type: DataTypes.BOOLEAN, defaultValue: false }
});
const ExpiryLog = sequelize.define('ExpiryLog', {
  runDate: DataTypes.STRING, scanned: DataTypes.INTEGER, removed: DataTypes.INTEGER, reminded: DataTypes.INTEGER,
  trigger: DataTypes.STRING, details: DataTypes.JSON
});
const Setting = sequelize.define('Setting', { key: { type: DataTypes.STRING, primaryKey: true }, value: DataTypes.JSON });

User.hasOne(CollectionCenter, { foreignKey: 'userId' });
CollectionCenter.belongsTo(User, { foreignKey: 'userId' });
User.hasMany(Medicine, { foreignKey: 'donorId' });
Medicine.belongsTo(User, { as: 'donor', foreignKey: 'donorId' });
CollectionCenter.hasMany(Medicine, { foreignKey: 'centerId' });
Medicine.belongsTo(CollectionCenter, { foreignKey: 'centerId' });
Request.belongsTo(User, { as: 'receiver', foreignKey: 'receiverId' });
Request.belongsTo(User, { as: 'agent', foreignKey: 'deliveryAgentId' });   // delivery agent = extended status on Request (no extra entity)
Request.belongsTo(Medicine, { foreignKey: 'medicineId' });
Medicine.hasMany(Request, { foreignKey: 'medicineId' });
Alert.belongsTo(User, { foreignKey: 'userId' });

module.exports = { sequelize, User, CollectionCenter, Medicine, Request, Alert, ExpiryLog, Setting };
