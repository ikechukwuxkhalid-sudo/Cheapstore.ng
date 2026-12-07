const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { readJson, updateJson, DATA_PATH } = require('./db');
const { requireAuth } = require('./auth-middleware');

// Ensure uploads dir
const uploadsDir = path.join(DATA_PATH, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `receipt-${unique}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowed = /jpeg|jpg|png|gif|webp|pdf/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype) || file.mimetype === 'application/pdf';
    if (ext && mime) return cb(null, true);
    cb(new Error('Only images (jpg, png, gif, webp) and PDF files are allowed.'));
  }
});

// Order form for a package
router.get('/new/:packageId', requireAuth, async (req, res) => {
  try {
    const products = await readJson('products.json', []);
    const product = products.find(p => p.id === req.params.packageId && p.active);
    if (!product) {
      return res.status(404).render('error', {
        title: 'Package Not Found',
        message: 'The selected diamond package does not exist or is inactive.',
        status: 404
      });
    }
    const settings = await readJson('settings.json', {});
    res.render('orders-new', {
      title: `Order ${product.name}`,
      product,
      settings,
      error: null
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Could not load order form', status: 500 });
  }
});

// Create order
router.post('/create', requireAuth, upload.single('receipt'), async (req, res) => {
  try {
    const { packageId, playerId, notes } = req.body;
    if (!packageId || !playerId) {
      return res.status(400).render('error', {
        title: 'Invalid Request',
        message: 'Package and Free Fire Player ID are required.',
        status: 400
      });
    }

    const products = await readJson('products.json', []);
    const product = products.find(p => p.id === packageId && p.active);
    if (!product) {
      return res.status(404).render('error', {
        title: 'Package Not Found',
        message: 'Selected package is no longer available.',
        status: 404
      });
    }

    if (!req.file) {
      const settings = await readJson('settings.json', {});
      return res.render('orders-new', {
        title: `Order ${product.name}`,
        product,
        settings,
        error: 'Please upload your payment receipt.'
      });
    }

    const settings = await readJson('settings.json', {});
    const orderId = `${settings.orderPrefix || 'CS'}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const order = {
      id: orderId,
      userId: req.session.userId,
      username: req.session.username,
      packageId: product.id,
      packageName: product.name,
      diamonds: product.diamonds,
      amount: product.price,
      currency: 'NGN',
      playerId: playerId.trim(),
      notes: (notes || '').trim(),
      receiptFilename: req.file.filename,
      receiptOriginalName: req.file.originalname,
      status: 'pending', // pending | approved | rejected | completed | cancelled
      paymentStatus: 'awaiting_verification',
      adminNote: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      verifiedAt: null,
      completedAt: null
    };

    await updateJson('orders.json', (orders) => {
      orders.unshift(order);
      return orders;
    }, []);

    // Notify user
    await updateJson('notifications.json', (notifs) => {
      notifs.unshift({
        id: uuidv4(),
        userId: req.session.userId,
        type: 'order_created',
        title: 'Order Submitted',
        message: `Your order ${orderId} for ${product.name} has been submitted. We will verify your payment shortly.`,
        orderId,
        read: false,
        createdAt: new Date().toISOString()
      });
      return notifs;
    }, []);

    // Update user stats
    await updateJson('users.json', (users) => {
      const u = users.find(x => x.id === req.session.userId);
      if (u) {
        u.ordersCount = (u.ordersCount || 0) + 1;
      }
      return users;
    }, []);

    res.redirect(`/orders/${orderId}`);
  } catch (err) {
    console.error('Create order error:', err);
    res.status(500).render('error', {
      title: 'Order Failed',
      message: err.message || 'Could not create order. Please try again.',
      status: 500
    });
  }
});

// View single order (customer)
router.get('/:orderId', requireAuth, async (req, res) => {
  try {
    const orders = await readJson('orders.json', []);
    const order = orders.find(o => o.id === req.params.orderId);
    if (!order) {
      return res.status(404).render('error', {
        title: 'Order Not Found',
        message: 'This order does not exist.',
        status: 404
      });
    }
    if (order.userId !== req.session.userId) {
      return res.status(403).render('error', {
        title: 'Access Denied',
        message: 'You do not have permission to view this order.',
        status: 403
      });
    }
    const settings = await readJson('settings.json', {});
    res.render('orders-view', {
      title: `Order ${order.id}`,
      order,
      settings
    });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { title: 'Error', message: 'Could not load order', status: 500 });
  }
});

module.exports = router;
