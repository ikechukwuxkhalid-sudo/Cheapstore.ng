const express = require('express');
const router = express.Router();
const { readJson, updateJson } = require('./db');

const DAY = 24 * 60 * 60 * 1000;

// "Kelly" -> "Kel***" (privacy-friendly by default; admin can switch to full usernames)
function displayName(name, full) {
  const n = String(name || 'Someone').trim();
  if (!n) return 'Someone';
  if (full) return n;
  const cap = n.charAt(0).toUpperCase() + n.slice(1);
  return cap.length <= 3 ? cap.charAt(0) + '***' : cap.slice(0, 3) + '***';
}

// Public: recent REAL activity (orders + sign-ups) for the live popups & ticker
router.get('/live-feed', async (req, res) => {
  try {
    res.set('Cache-Control', 'public, max-age=20');
    const settings = await readJson('settings.json', {});
    if (settings.liveFeed === false) return res.json({ events: [] });
    const full = settings.liveFeedFullNames === true;
    const cutoff = Date.now() - 14 * DAY;

    const orders = await readJson('orders.json', []);
    const users = await readJson('users.json', []);

    const events = [];
    orders
      .filter(o => ['pending', 'approved', 'completed'].includes(o.status) && new Date(o.createdAt).getTime() > cutoff)
      .slice(0, 15)
      .forEach(o => events.push({
        type: o.status === 'pending' ? 'order' : 'purchase',
        name: displayName(o.username, full),
        diamonds: o.diamonds,
        at: o.createdAt
      }));
    users
      .filter(u => new Date(u.createdAt).getTime() > Date.now() - 7 * DAY)
      .slice(-3)
      .forEach(u => events.push({ type: 'join', name: displayName(u.username, full), at: u.createdAt }));

    events.sort((a, b) => new Date(b.at) - new Date(a.at));
    res.json({ events: events.slice(0, 14) });
  } catch (err) {
    res.json({ events: [] });
  }
});

// Customer notifications (for the bell)
router.get('/me/notifications', async (req, res) => {
  if (!req.session || !req.session.userId) return res.status(401).json({ unread: 0, items: [] });
  const all = await readJson('notifications.json', []);
  const mine = all.filter(n => n.userId === req.session.userId);
  res.set('Cache-Control', 'no-store');
  res.json({
    unread: mine.filter(n => !n.read).length,
    items: mine.slice(0, 8).map(n => ({
      id: n.id, title: n.title, message: n.message, orderId: n.orderId || null, read: !!n.read, createdAt: n.createdAt
    }))
  });
});

router.post('/me/notifications/read', async (req, res) => {
  if (!req.session || !req.session.userId) return res.status(401).json({ ok: false });
  await updateJson('notifications.json', (list) => {
    list.forEach(n => { if (n.userId === req.session.userId) n.read = true; });
    return list;
  }, []);
  res.json({ ok: true });
});

module.exports = router;
