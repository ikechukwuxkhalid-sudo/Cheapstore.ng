const express = require('express');
const router = express.Router();
const { readJson, updateJson } = require('./db');
const { requireAuth } = require('./auth-middleware');

router.get('/', requireAuth, async (req, res) => {
  try {
    const orders = await readJson('orders.json', []);
    const userOrders = orders.filter(o => o.userId === req.session.userId);
    const notifications = await readJson('notifications.json', []);
    const userNotifs = notifications
      .filter(n => n.userId === req.session.userId)
      .slice(0, 20);
    const unreadCount = userNotifs.filter(n => !n.read).length;

    res.render('dashboard-index', {
      title: 'My Dashboard',
      orders: userOrders,
      notifications: userNotifs,
      unreadCount
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Could not load dashboard', status: 500 });
  }
});

router.post('/notifications/read', requireAuth, async (req, res) => {
  try {
    await updateJson('notifications.json', (notifs) => {
      notifs.forEach(n => {
        if (n.userId === req.session.userId) n.read = true;
      });
      return notifs;
    }, []);
    res.redirect('/dashboard');
  } catch (err) {
    res.redirect('/dashboard');
  }
});

router.get('/orders', requireAuth, async (req, res) => {
  try {
    const orders = await readJson('orders.json', []);
    const userOrders = orders.filter(o => o.userId === req.session.userId);
    res.render('dashboard-orders', {
      title: 'My Orders',
      orders: userOrders
    });
  } catch (err) {
    res.status(500).render('error', { title: 'Error', message: 'Could not load orders', status: 500 });
  }
});

module.exports = router;
