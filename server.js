require('dotenv').config();
const express = require('express');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const methodOverride = require('method-override');
const path = require('path');
const fs = require('fs');
const { init } = require('./initDb');
const { DATA_PATH } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure data & uploads directories exist
(async () => {
  try {
    await init();
  } catch (err) {
    console.error('DB init error:', err);
  }
})();

// View engine
app.set('view engine', 'ejs');
app.set('views', __dirname); // flat layout: all .ejs files sit next to server.js

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser());
app.use(methodOverride('_method'));
// Flat layout: serve only the two public assets (never the whole root folder)
app.get('/css/style.css', (req, res) => res.sendFile(path.join(__dirname, 'style.css')));
app.get('/js/main.js', (req, res) => res.sendFile(path.join(__dirname, 'main.js')));

// Session (MemoryStore is fine for single instance; for multi-instance use Redis later)
app.use(session({
  secret: process.env.SESSION_SECRET || 'cheapstore-ng-secret-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production' && process.env.FORCE_SECURE === 'true',
    sameSite: 'lax'
  }
}));

// Make user & settings available to all views
app.use(async (req, res, next) => {
  res.locals.user = null;
  res.locals.isAdmin = !!(req.session && req.session.isAdmin);
  res.locals.currentPath = req.path;
  try {
    const { readJson } = require('./db');
    res.locals.siteSettings = await readJson('settings.json', {});
  } catch {
    res.locals.siteSettings = {};
  }
  if (req.session && req.session.userId) {
    try {
      const { readJson } = require('./db');
      const users = await readJson('users.json', []);
      const user = users.find(u => u.id === req.session.userId);
      if (user) {
        res.locals.user = {
          id: user.id,
          username: user.username,
          email: user.email,
          phone: user.phone
        };
      }
    } catch (_) {}
  }
  next();
});

// Maintenance mode (admin area, login and assets stay reachable)
app.use((req, res, next) => {
  const s = res.locals.siteSettings || {};
  if (!s.maintenanceMode || res.locals.isAdmin) return next();
  if (req.path.startsWith('/admin') || req.path.startsWith('/api')) return next();
  return res.status(503).render('error', {
    title: 'Back soon',
    message: 'We are making CHEAPSTORE faster and better. Please check back in a few minutes.',
    status: 503
  });
});

// Serve uploaded receipts securely (only for authenticated users / admin)
app.use('/uploads', (req, res, next) => {
  if ((req.session && req.session.userId) || (req.session && req.session.isAdmin)) {
    return express.static(path.join(DATA_PATH, 'uploads'))(req, res, next);
  }
  return res.status(403).send('Forbidden');
});

// Routes
app.use('/', require('./route-index'));
app.use('/api', require('./route-api'));
app.use('/auth', require('./route-auth'));
app.use('/orders', require('./route-orders'));
app.use('/dashboard', require('./route-dashboard'));
app.use('/admin', require('./route-admin'));

// 404
app.use((req, res) => {
  res.status(404).render('error', {
    title: 'Page Not Found',
    message: 'The page you are looking for does not exist.',
    status: 404
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).render('error', {
    title: 'Server Error',
    message: process.env.NODE_ENV === 'production' ? 'Something went wrong.' : err.message,
    status: 500
  });
});

// Bind to 0.0.0.0 for Render
app.listen(PORT, '0.0.0.0', () => {
  console.log(`CHEAPSTORE.NG running on port ${PORT}`);
  console.log(`Data path: ${DATA_PATH}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});
