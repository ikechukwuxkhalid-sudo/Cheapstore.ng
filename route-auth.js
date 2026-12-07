const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { readJson, updateJson } = require('./db');
const { guestOnly } = require('./auth-middleware');

// Register page
router.get('/register', guestOnly, (req, res) => {
  res.render('auth-register', { title: 'Create Account', error: null });
});

// Register POST
router.post('/register', guestOnly, async (req, res) => {
  try {
    const { username, email, phone, password, confirmPassword } = req.body;

    if (!username || !email || !password) {
      return res.render('auth-register', {
        title: 'Create Account',
        error: 'Username, email and password are required.'
      });
    }

    if (password.length < 6) {
      return res.render('auth-register', {
        title: 'Create Account',
        error: 'Password must be at least 6 characters.'
      });
    }

    if (password !== confirmPassword) {
      return res.render('auth-register', {
        title: 'Create Account',
        error: 'Passwords do not match.'
      });
    }

    const users = await readJson('users.json', []);
    const exists = users.find(
      u => u.username.toLowerCase() === username.toLowerCase() ||
           u.email.toLowerCase() === email.toLowerCase()
    );
    if (exists) {
      return res.render('auth-register', {
        title: 'Create Account',
        error: 'Username or email already registered.'
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const newUser = {
      id: uuidv4(),
      username: username.trim(),
      email: email.trim().toLowerCase(),
      phone: (phone || '').trim(),
      passwordHash,
      createdAt: new Date().toISOString(),
      ordersCount: 0,
      totalSpent: 0
    };

    await updateJson('users.json', (list) => {
      list.push(newUser);
      return list;
    }, []);

    req.session.userId = newUser.id;
    req.session.username = newUser.username;
    return res.redirect('/dashboard');
  } catch (err) {
    console.error('Register error:', err);
    res.render('auth-register', {
      title: 'Create Account',
      error: 'Registration failed. Please try again.'
    });
  }
});

// Login page
router.get('/login', guestOnly, (req, res) => {
  res.render('auth-login', { title: 'Login', error: null });
});

// Login POST
router.post('/login', guestOnly, async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.render('auth-login', {
        title: 'Login',
        error: 'Username and password are required.'
      });
    }

    const users = await readJson('users.json', []);
    const user = users.find(
      u => u.username.toLowerCase() === username.toLowerCase() ||
           u.email.toLowerCase() === username.toLowerCase()
    );

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.render('auth-login', {
        title: 'Login',
        error: 'Invalid username or password.'
      });
    }

    req.session.userId = user.id;
    req.session.username = user.username;
    const returnTo = req.session.returnTo || '/dashboard';
    delete req.session.returnTo;
    return res.redirect(returnTo);
  } catch (err) {
    console.error('Login error:', err);
    res.render('auth-login', {
      title: 'Login',
      error: 'Login failed. Please try again.'
    });
  }
});

// Logout
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

router.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

module.exports = router;
