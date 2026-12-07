const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { readJson, writeJson, updateJson } = require('./db');
const { requireAdmin, adminGuestOnly } = require('./auth-middleware');

// Sidebar badge: pending orders count on every admin page
router.use(async (req, res, next) => {
  res.locals.pendingCount = 0;
  if (req.session && req.session.isAdmin) {
    try {
      const orders = await readJson('orders.json', []);
      res.locals.pendingCount = orders.filter(o => o.status === 'pending').length;
    } catch (_) {}
  }
  next();
});

// Live summary for admin alerts (polled by the browser)
router.get('/api/summary', requireAdmin, async (req, res) => {
  try {
    const orders = await readJson('orders.json', []);
    const pending = orders.filter(o => o.status === 'pending').length;
    const since = req.query.since ? new Date(req.query.since).getTime() : NaN;
    const floor = Date.now() - 24 * 60 * 60 * 1000;
    const newOrders = isNaN(since) ? [] : orders
      .filter(o => new Date(o.createdAt).getTime() > Math.max(since, floor))
      .slice(0, 5)
      .map(o => ({ id: o.id, username: o.username, diamonds: o.diamonds, amount: o.amount }));
    res.set('Cache-Control', 'no-store');
    res.json({ pending, newOrders, now: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ error: true });
  }
});

// Admin login page
router.get('/login', adminGuestOnly, (req, res) => {
  res.render('admin-login', { title: 'Admin Login', error: null });
});

// Admin login POST
router.post('/login', adminGuestOnly, async (req, res) => {
  try {
    const { username, password } = req.body;
    const admin = await readJson('admin.json', null);
    if (!admin) {
      return res.render('admin-login', {
        title: 'Admin Login',
        error: 'Admin account not configured. Run init or set environment variables.'
      });
    }
    if (username !== admin.username || !(await bcrypt.compare(password, admin.passwordHash))) {
      return res.render('admin-login', {
        title: 'Admin Login',
        error: 'Invalid credentials.'
      });
    }
    await updateJson('admin.json', (a) => {
      a.lastLogin = new Date().toISOString();
      return a;
    }, {});
    req.session.isAdmin = true;
    req.session.adminUsername = admin.username;
    res.redirect('/admin');
  } catch (err) {
    console.error(err);
    res.render('admin-login', { title: 'Admin Login', error: 'Login failed.' });
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/admin/login'));
});

router.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/admin/login'));
});

// Dashboard
router.get('/', requireAdmin, async (req, res) => {
  try {
    const orders = await readJson('orders.json', []);
    const users = await readJson('users.json', []);
    const products = await readJson('products.json', []);

    const count = (st) => orders.filter(o => o.status === st).length;
    const pending = count('pending'), approved = count('approved'), completed = count('completed');
    const rejected = count('rejected'), cancelled = count('cancelled');
    const paid = orders.filter(o => o.status === 'completed' || o.status === 'approved');
    const totalRevenue = paid.reduce((sum, o) => sum + (o.amount || 0), 0);
    const diamondsSold = paid.reduce((sum, o) => sum + (o.diamonds || 0), 0);

    // Last 7 days (Nigeria time, UTC+1)
    const SHIFT = 3600000, DAY = 86400000;
    const todayStart = Math.floor((Date.now() + SHIFT) / DAY) * DAY - SHIFT;
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const start = todayStart - i * DAY;
      days.push({
        label: new Date(start + SHIFT).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }),
        start, end: start + DAY, total: 0, count: 0
      });
    }
    paid.forEach(o => {
      const t = new Date(o.createdAt).getTime();
      const d = days.find(x => t >= x.start && t < x.end);
      if (d) { d.total += o.amount || 0; d.count++; }
    });
    const max = Math.max(...days.map(d => d.total), 1);
    days.forEach(d => { d.h = d.total ? Math.max(6, Math.round(d.total / max * 100)) : 2; });
    const today = days[days.length - 1];

    // Status donut
    const palette = { pending: '#fbbf24', approved: '#60a5fa', completed: '#34d399', rejected: '#fb7185', cancelled: '#9aa6d4' };
    const counts = { pending, approved, completed, rejected, cancelled };
    const total = orders.length;
    let acc = 0; const parts = [];
    Object.keys(counts).forEach(k => {
      if (!counts[k]) return;
      const a = acc / total * 100; acc += counts[k]; const b = acc / total * 100;
      parts.push(`${palette[k]} ${a}% ${b}%`);
    });
    const donut = total ? `conic-gradient(${parts.join(',')})` : 'conic-gradient(#243069 0 100%)';

    const topBuyers = users
      .filter(u => (u.totalSpent || 0) > 0)
      .sort((a, b) => (b.totalSpent || 0) - (a.totalSpent || 0))
      .slice(0, 5);

    res.render('admin-dashboard', {
      title: 'Admin Dashboard',
      stats: {
        pending, approved, completed, rejected, cancelled,
        totalUsers: users.length, totalRevenue, totalOrders: total, diamondsSold,
        todayRevenue: today.total, todayOrders: today.count,
        avgOrder: paid.length ? Math.round(totalRevenue / paid.length) : 0
      },
      days, donut, palette, counts, topBuyers,
      recentOrders: orders.slice(0, 8),
      productsCount: products.length
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Dashboard load failed', status: 500 });
  }
});

// Orders list
router.get('/orders', requireAdmin, async (req, res) => {
  try {
    const orders = await readJson('orders.json', []);
    const status = req.query.status || 'all';
    let filtered = orders;
    if (status !== 'all') {
      filtered = orders.filter(o => o.status === status);
    }
    const counts = { all: orders.length };
    ['pending', 'approved', 'completed', 'rejected', 'cancelled'].forEach(k => { counts[k] = orders.filter(o => o.status === k).length; });
    res.render('admin-orders', {
      title: 'Manage Orders',
      orders: filtered,
      currentStatus: status,
      counts
    });
  } catch (err) {
    res.status(500).render('error', { title: 'Error', message: 'Could not load orders', status: 500 });
  }
});

// Single order view / action
router.get('/orders/:orderId', requireAdmin, async (req, res) => {
  try {
    const orders = await readJson('orders.json', []);
    const order = orders.find(o => o.id === req.params.orderId);
    if (!order) {
      return res.status(404).render('error', { title: 'Not Found', message: 'Order not found', status: 404 });
    }
    const users = await readJson('users.json', []);
    const customer = users.find(u => u.id === order.userId);
    res.render('admin-order-detail', {
      title: `Order ${order.id}`,
      order,
      customer
    });
  } catch (err) {
    res.status(500).render('error', { title: 'Error', message: 'Could not load order', status: 500 });
  }
});

// Update order status
router.post('/orders/:orderId/status', requireAdmin, async (req, res) => {
  try {
    const { status, adminNote } = req.body;
    const allowed = ['pending', 'approved', 'rejected', 'completed', 'cancelled'];
    if (!allowed.includes(status)) {
      return res.redirect(`/admin/orders/${req.params.orderId}`);
    }

    let updatedOrder = null;
    await updateJson('orders.json', (orders) => {
      const order = orders.find(o => o.id === req.params.orderId);
      if (order) {
        order.status = status;
        order.adminNote = adminNote || order.adminNote || '';
        order.updatedAt = new Date().toISOString();
        if (status === 'approved' || status === 'rejected') {
          order.verifiedAt = new Date().toISOString();
          order.paymentStatus = status === 'approved' ? 'verified' : 'rejected';
        }
        if (status === 'completed') {
          order.completedAt = new Date().toISOString();
          order.paymentStatus = 'verified';
        }
        updatedOrder = order;
      }
      return orders;
    }, []);

    if (updatedOrder) {
      // Notify customer
      const messages = {
        approved: `Your payment for order ${updatedOrder.id} has been verified. Diamonds will be delivered shortly.`,
        rejected: `Your payment for order ${updatedOrder.id} was rejected. Reason: ${adminNote || 'Please contact support.'}`,
        completed: `Your order ${updatedOrder.id} has been completed. ${updatedOrder.diamonds} diamonds have been delivered to Player ID ${updatedOrder.playerId}.`,
        cancelled: `Order ${updatedOrder.id} has been cancelled.`
      };
      if (messages[status]) {
        await updateJson('notifications.json', (notifs) => {
          notifs.unshift({
            id: uuidv4(),
            userId: updatedOrder.userId,
            type: `order_${status}`,
            title: `Order ${status.charAt(0).toUpperCase() + status.slice(1)}`,
            message: messages[status],
            orderId: updatedOrder.id,
            read: false,
            createdAt: new Date().toISOString()
          });
          return notifs;
        }, []);
      }

      // Update user totalSpent on complete
      if (status === 'completed') {
        await updateJson('users.json', (users) => {
          const u = users.find(x => x.id === updatedOrder.userId);
          if (u) {
            u.totalSpent = (u.totalSpent || 0) + updatedOrder.amount;
          }
          return users;
        }, []);
      }
    }

    res.redirect(`/admin/orders/${req.params.orderId}`);
  } catch (err) {
    console.error(err);
    res.redirect('/admin/orders');
  }
});

// Products management
router.get('/products', requireAdmin, async (req, res) => {
  try {
    const products = await readJson('products.json', []);
    products.sort((a, b) => a.sortOrder - b.sortOrder);
    res.render('admin-products', {
      title: 'Manage Packages',
      products,
      success: req.query.success || null
    });
  } catch (err) {
    res.status(500).render('error', { title: 'Error', message: 'Could not load products', status: 500 });
  }
});

router.post('/products', requireAdmin, async (req, res) => {
  try {
    const { name, diamonds, price, description, active, badge } = req.body;
    const diamondsNum = parseInt(diamonds, 10);
    const priceNum = parseInt(price, 10);
    if (!name || !diamondsNum || !priceNum) {
      return res.redirect('/admin/products?error=1');
    }
    const id = `pkg_${diamondsNum}_${Date.now().toString(36)}`;
    await updateJson('products.json', (products) => {
      products.push({
        id,
        name,
        diamonds: diamondsNum,
        price: priceNum,
        currency: 'NGN',
        active: active === 'on' || active === 'true',
        sortOrder: products.length + 1,
        badge: (badge || '').trim().slice(0, 14),
        description: description || ''
      });
      return products;
    }, []);
    res.redirect('/admin/products?success=created');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/products');
  }
});

router.post('/products/:id', requireAdmin, async (req, res) => {
  try {
    const { name, diamonds, price, description, active, sortOrder, badge } = req.body;
    await updateJson('products.json', (products) => {
      const p = products.find(x => x.id === req.params.id);
      if (p) {
        if (name) p.name = name;
        if (diamonds) p.diamonds = parseInt(diamonds, 10);
        if (price) p.price = parseInt(price, 10);
        if (description !== undefined) p.description = description;
        if (badge !== undefined) p.badge = String(badge).trim().slice(0, 14);
        p.active = active === 'on' || active === 'true' || active === true;
        if (sortOrder) p.sortOrder = parseInt(sortOrder, 10);
      }
      return products;
    }, []);
    res.redirect('/admin/products?success=updated');
  } catch (err) {
    res.redirect('/admin/products');
  }
});

router.post('/products/:id/delete', requireAdmin, async (req, res) => {
  try {
    await updateJson('products.json', (products) => {
      return products.filter(p => p.id !== req.params.id);
    }, []);
    res.redirect('/admin/products?success=deleted');
  } catch (err) {
    res.redirect('/admin/products');
  }
});

// Customers
router.get('/customers', requireAdmin, async (req, res) => {
  try {
    const users = (await readJson('users.json', [])).slice()
      .sort((a, b) => (b.totalSpent || 0) - (a.totalSpent || 0) || new Date(b.createdAt) - new Date(a.createdAt));
    res.render('admin-customers', {
      title: 'Customers',
      users
    });
  } catch (err) {
    res.status(500).render('error', { title: 'Error', message: 'Could not load customers', status: 500 });
  }
});

// Settings
router.get('/settings', requireAdmin, async (req, res) => {
  try {
    const settings = await readJson('settings.json', {});
    const admin = await readJson('admin.json', {});
    res.render('admin-settings', {
      title: 'Website Settings',
      settings,
      adminUsername: admin.username,
      success: req.query.success || null,
      error: null
    });
  } catch (err) {
    res.status(500).render('error', { title: 'Error', message: 'Could not load settings', status: 500 });
  }
});

router.post('/settings', requireAdmin, async (req, res) => {
  try {
    const {
      siteName, siteTagline, supportWhatsApp, supportTelegram,
      bankName, accountName, accountNumber, bankInstructions,
      announcement, maintenanceMode, orderPrefix, liveFeed, liveFeedFullNames
    } = req.body;

    await updateJson('settings.json', (s) => {
      s.siteName = siteName || s.siteName;
      s.siteTagline = siteTagline || s.siteTagline;
      s.supportWhatsApp = supportWhatsApp || s.supportWhatsApp;
      s.supportTelegram = supportTelegram || s.supportTelegram;
      s.bankName = bankName || s.bankName;
      s.accountName = accountName || s.accountName;
      s.accountNumber = accountNumber || s.accountNumber;
      s.bankInstructions = bankInstructions || s.bankInstructions;
      if (announcement !== undefined) s.announcement = announcement;
      s.maintenanceMode = maintenanceMode === 'on' || maintenanceMode === 'true';
      s.orderPrefix = orderPrefix || s.orderPrefix;
      s.liveFeed = liveFeed === 'on';
      s.liveFeedFullNames = liveFeedFullNames === 'on';
      s.updatedAt = new Date().toISOString();
      return s;
    }, {});

    res.redirect('/admin/settings?success=1');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/settings');
  }
});

// Change admin password
router.post('/change-password', requireAdmin, async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;
    const admin = await readJson('admin.json', {});
    if (!(await bcrypt.compare(currentPassword, admin.passwordHash))) {
      return res.render('admin-settings', {
        title: 'Website Settings',
        settings: await readJson('settings.json', {}),
        adminUsername: admin.username,
        success: null,
        error: 'Current password is incorrect.'
      });
    }
    if (newPassword.length < 8) {
      return res.render('admin-settings', {
        title: 'Website Settings',
        settings: await readJson('settings.json', {}),
        adminUsername: admin.username,
        success: null,
        error: 'New password must be at least 8 characters.'
      });
    }
    if (newPassword !== confirmPassword) {
      return res.render('admin-settings', {
        title: 'Website Settings',
        settings: await readJson('settings.json', {}),
        adminUsername: admin.username,
        success: null,
        error: 'New passwords do not match.'
      });
    }
    const hash = await bcrypt.hash(newPassword, 12);
    await updateJson('admin.json', (a) => {
      a.passwordHash = hash;
      return a;
    }, {});
    res.redirect('/admin/settings?success=password');
  } catch (err) {
    console.error(err);
    res.redirect('/admin/settings');
  }
});

module.exports = router;
