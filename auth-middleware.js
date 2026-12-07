function requireAuth(req, res, next) {
  if (req.session && req.session.userId) {
    return next();
  }
  req.session.returnTo = req.originalUrl;
  return res.redirect('/auth/login');
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return next();
  }
  return res.redirect('/admin/login');
}

function guestOnly(req, res, next) {
  if (req.session && req.session.userId) {
    return res.redirect('/dashboard');
  }
  return next();
}

function adminGuestOnly(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return res.redirect('/admin');
  }
  return next();
}

module.exports = {
  requireAuth,
  requireAdmin,
  guestOnly,
  adminGuestOnly
};
