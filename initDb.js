/**
 * Initialize default JSON database files.
 * Run with: node initDb.js
 * Or it is called automatically on first server start.
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { writeJson, readJson, ensureDataDir, DATA_PATH } = require('./db');
const path = require('path');
const fs = require('fs');

async function init() {
  console.log('Initializing database at:', DATA_PATH);
  await ensureDataDir();

  // Ensure uploads directory exists (also under DATA_PATH for persistence)
  const uploadsDir = path.join(DATA_PATH, 'uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  // Products - Free Fire diamond packages
  const products = await readJson('products.json', null);
  if (!products || products.length === 0) {
    const packages = [];
    const basePrice = 4250; // 1000 diamonds = ₦4,250
    const amounts = [1000, 2000, 3100, 5200, 10600, 21800, 50000];
    amounts.forEach((diamonds, i) => {
      const price = Math.round((diamonds / 1000) * basePrice);
      packages.push({
        id: `pkg_${diamonds}`,
        name: `${diamonds.toLocaleString()} Diamonds`,
        diamonds,
        price,
        currency: 'NGN',
        active: true,
        sortOrder: i + 1,
        description: `Get ${diamonds.toLocaleString()} Free Fire Diamonds instantly after payment verification.`
      });
    });
    await writeJson('products.json', packages);
    console.log('Created products.json with', packages.length, 'packages');
  } else {
    console.log('products.json already exists');
  }

  // Settings
  const settings = await readJson('settings.json', null);
  if (!settings) {
    await writeJson('settings.json', {
      siteName: 'CHEAPSTORE.NG',
      siteTagline: 'Cheap Free Fire Diamonds in Nigeria',
      supportWhatsApp: '+2348012345678',
      supportTelegram: '@cheapstoreng',
      bankName: 'Opay',
      accountName: 'CHEAPSTORE NG',
      accountNumber: '9012345678',
      bankInstructions: 'Transfer the exact amount and upload your payment receipt. Orders are processed within 5-30 minutes during business hours.',
      announcement: 'Welcome! Best rates for Free Fire Diamonds. Fast delivery after verification.',
      maintenanceMode: false,
      orderPrefix: 'CS',
      minOrderAmount: 1000,
      updatedAt: new Date().toISOString()
    });
    console.log('Created settings.json');
  } else {
    console.log('settings.json already exists');
  }

  // Admin
  const admin = await readJson('admin.json', null);
  if (!admin) {
    const adminUser = process.env.ADMIN_USERNAME || 'admin';
    const adminPass = process.env.ADMIN_PASSWORD || 'ChangeMe123!';
    const hash = await bcrypt.hash(adminPass, 12);
    await writeJson('admin.json', {
      username: adminUser,
      passwordHash: hash,
      email: process.env.ADMIN_EMAIL || 'admin@cheapstore.ng',
      createdAt: new Date().toISOString(),
      lastLogin: null
    });
    console.log('Created admin.json with username:', adminUser);
    console.log('IMPORTANT: Change the default admin password after first login!');
  } else {
    console.log('admin.json already exists');
  }

  // Users
  const users = await readJson('users.json', null);
  if (!users) {
    await writeJson('users.json', []);
    console.log('Created users.json');
  }

  // Orders
  const orders = await readJson('orders.json', null);
  if (!orders) {
    await writeJson('orders.json', []);
    console.log('Created orders.json');
  }

  // Notifications
  const notifications = await readJson('notifications.json', null);
  if (!notifications) {
    await writeJson('notifications.json', []);
    console.log('Created notifications.json');
  }

  console.log('Database initialization complete.');
}

if (require.main === module) {
  init().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { init };
