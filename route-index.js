const express = require('express');
const router = express.Router();
const { readJson } = require('./db');

router.get('/', async (req, res) => {
  try {
    const products = await readJson('products.json', []);
    const activeProducts = products
      .filter(p => p.active)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const settings = await readJson('settings.json', {});
    const orders = await readJson('orders.json', []);
    const users = await readJson('users.json', []);
    const delivered = orders.filter(o => o.status === 'completed');
    const stats = {
      delivered: delivered.length,
      diamonds: delivered.reduce((n, o) => n + (o.diamonds || 0), 0),
      customers: users.length,
      rate: activeProducts.length ? Math.min(...activeProducts.map(p => Math.round(p.price / p.diamonds * 1000))) : 4250
    };
    res.render('index', {
      title: settings.siteName || 'CHEAPSTORE.NG',
      products: activeProducts,
      settings,
      stats
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Failed to load products', status: 500 });
  }
});

router.get('/packages', async (req, res) => {
  try {
    const products = await readJson('products.json', []);
    const activeProducts = products
      .filter(p => p.active)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const rate = activeProducts.length ? Math.min(...activeProducts.map(p => p.price / p.diamonds)) : 4.25;
    res.render('packages', {
      title: 'Diamond Packages',
      products: activeProducts,
      rate
    });
  } catch (err) {
    res.status(500).render('error', { title: 'Error', message: 'Failed to load packages', status: 500 });
  }
});

router.get('/how-it-works', (req, res) => {
  res.render('how-it-works', { title: 'How It Works' });
});

router.get('/support', async (req, res) => {
  const settings = await readJson('settings.json', {});
  res.render('support', { title: 'Support', settings });
});

module.exports = router;
