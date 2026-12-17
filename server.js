require("dotenv").config();
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const { db, initializeDatabase } = require("./src/database");
const { requireAuth, requireAdmin } = require("./src/auth");
const { validateItem, validateClaim } = require("./src/validation");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";
if (isProduction && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error("SESSION_SECRET must be set to at least 32 characters in production.");
}
// A random development-only secret avoids a predictable hard-coded fallback.
const sessionSecret = process.env.SESSION_SECRET || crypto.randomBytes(48).toString("hex");
initializeDatabase();

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "50kb" }));
app.use(session({
  name: "lf.sid", secret: sessionSecret, resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "strict", secure: isProduction, maxAge: 4 * 60 * 60 * 1000 }
}));
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }));

const fail = (res, status, code, message, details) => res.status(status).json({ error: { code, message, ...(details ? { details } : {}) } });
const safe = u => ({ id: u.id, name: u.name, email: u.email, role: u.role });
const getItem = id => db.prepare("SELECT i.*,u.name reporter_name FROM items i JOIN users u ON u.id=i.reporter_id WHERE i.id=?").get(id);
const validId = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;

app.post("/api/auth/register", (req, res, next) => {
  try {
    const { name, email, password } = req.body || {};
    if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 80) return fail(res, 400, "VALIDATION_ERROR", "Name must contain 2 to 80 characters.");
    if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return fail(res, 400, "VALIDATION_ERROR", "Enter a valid email.");
    if (typeof password !== "string" || password.length < 8 || password.length > 72) return fail(res, 400, "VALIDATION_ERROR", "Password must contain 8 to 72 characters.");
    const mail = email.trim().toLowerCase();
    if (db.prepare("SELECT id FROM users WHERE email=?").get(mail)) return fail(res, 409, "EMAIL_EXISTS", "Email already registered.");
    const id = db.prepare("INSERT INTO users(name,email,password_hash) VALUES(?,?,?)").run(name.trim(), mail, bcrypt.hashSync(password, 12)).lastInsertRowid;
    const user = safe(db.prepare("SELECT * FROM users WHERE id=?").get(id));
    req.session.regenerate(err => {
      if (err) return next(err);
      req.session.user = user;
      req.session.save(saveErr => saveErr ? next(saveErr) : res.status(201).json({ user }));
    });
  } catch (err) { if (err.code === "SQLITE_CONSTRAINT_UNIQUE") return fail(res, 409, "EMAIL_EXISTS", "Email already registered."); next(err); }
});

app.post("/api/auth/login", (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== "string" || typeof password !== "string") return fail(res, 400, "VALIDATION_ERROR", "Email and password are required.");
    const u = db.prepare("SELECT * FROM users WHERE email=?").get(email.trim().toLowerCase());
    if (!u || !bcrypt.compareSync(password, u.password_hash)) return fail(res, 401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
    req.session.regenerate(err => {
      if (err) return next(err);
      req.session.user = safe(u);
      req.session.save(saveErr => saveErr ? next(saveErr) : res.json({ user: safe(u) }));
    });
  } catch (err) { next(err); }
});
app.post("/api/auth/logout", (req, res) => req.session.destroy(() => { res.clearCookie("lf.sid", { httpOnly: true, sameSite: "strict", secure: isProduction }); res.json({ message: "Logged out." }); }));
app.get("/api/auth/me", (req, res) => res.json({ user: req.session.user || null }));

app.get("/api/items", (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 100) : "";
  const type = typeof req.query.type === "string" ? req.query.type : "";
  const category = typeof req.query.category === "string" ? req.query.category.trim().slice(0, 80) : "";
  const status = typeof req.query.status === "string" ? req.query.status : "";
  const where = ["i.is_archived=0"], p = [];
  if (q) { where.push("(i.title LIKE ? OR i.description LIKE ?)"); p.push(`%${q}%`, `%${q}%`); }
  if (["lost", "found"].includes(type)) { where.push("i.type=?"); p.push(type); }
  if (category) { where.push("i.category=?"); p.push(category); }
  if (["open", "under_review", "returned"].includes(status)) { where.push("i.status=?"); p.push(status); }
  res.json({ items: db.prepare(`SELECT i.*,u.name reporter_name FROM items i JOIN users u ON u.id=i.reporter_id WHERE ${where.join(" AND ")} ORDER BY i.created_at DESC`).all(...p) });
});
app.get("/api/items/:id", (req, res) => {
  if (!validId(req.params.id)) return fail(res, 400, "INVALID_ID", "Invalid item ID.");
  const i = getItem(Number(req.params.id));
  if (!i || (i.is_archived && req.session.user?.role !== "admin")) return fail(res, 404, "NOT_FOUND", "Item not found.");
  res.json({ item: i });
});
app.post("/api/items", requireAuth, (req, res, next) => {
  try {
    const errors = validateItem(req.body);
    if (errors.length) return fail(res, 422, "VALIDATION_ERROR", "Correct the submitted fields.", errors);
    const b = req.body;
    const id = db.prepare("INSERT INTO items(title,type,category,description,location,reporter_id) VALUES(?,?,?,?,?,?)").run(b.title.trim(), b.type, b.category.trim(), b.description.trim(), b.location.trim(), req.session.user.id).lastInsertRowid;
    res.status(201).json({ item: getItem(id) });
  } catch (err) { next(err); }
});
app.post("/api/items/:id/claims", requireAuth, (req, res, next) => {
  try {
    if (!validId(req.params.id)) return fail(res, 400, "INVALID_ID", "Invalid item ID.");
    const i = getItem(Number(req.params.id));
    if (!i || i.is_archived) return fail(res, 404, "NOT_FOUND", "Active item not found.");
    if (i.type !== "found") return fail(res, 409, "CLAIM_NOT_ALLOWED", "Only found items can be claimed.");
    if (i.status !== "open") return fail(res, 409, "ITEM_NOT_CLAIMABLE", "This item is not currently accepting claims.");
    if (i.reporter_id === req.session.user.id) return fail(res, 403, "OWN_ITEM", "You cannot claim your own report.");
    const errors = validateClaim(req.body);
    if (errors.length) return fail(res, 422, "VALIDATION_ERROR", "Provide ownership information.", errors);
    const id = db.prepare("INSERT INTO claims(item_id,claimant_id,proof) VALUES(?,?,?)").run(i.id, req.session.user.id, req.body.proof.trim()).lastInsertRowid;
    res.status(201).json({ claim: { id, item_id: i.id, status: "pending" } });
  } catch (err) { if (err.code === "SQLITE_CONSTRAINT_UNIQUE") return fail(res, 409, "DUPLICATE_CLAIM", "You have already submitted a claim."); next(err); }
});

app.get("/api/admin/claims", requireAuth, requireAdmin, (req, res) => res.json({ claims: db.prepare("SELECT c.*,i.title item_title,u.name claimant_name,u.email claimant_email FROM claims c JOIN items i ON i.id=c.item_id JOIN users u ON u.id=c.claimant_id ORDER BY c.created_at DESC").all() }));
app.patch("/api/admin/claims/:id", requireAuth, requireAdmin, (req, res, next) => {
  try {
    if (!validId(req.params.id)) return fail(res, 400, "INVALID_ID", "Invalid claim ID.");
    const { status } = req.body || {};
    if (!["approved", "rejected"].includes(status)) return fail(res, 422, "VALIDATION_ERROR", "Status must be approved or rejected.");
    const result = db.transaction(() => {
      const c = db.prepare("SELECT c.*,i.is_archived,i.status item_status FROM claims c JOIN items i ON i.id=c.item_id WHERE c.id=?").get(Number(req.params.id));
      if (!c) return { error: [404, "NOT_FOUND", "Claim not found."] };
      if (c.status !== "pending") return { error: [409, "ALREADY_REVIEWED", "Claim already reviewed."] };
      if (c.is_archived || c.item_status === "returned") return { error: [409, "ITEM_UNAVAILABLE", "Archived or returned items cannot have claims reviewed."] };
      if (status === "approved") {
        const other = db.prepare("SELECT id FROM claims WHERE item_id=? AND status='approved' AND id<>?").get(c.item_id, c.id);
        if (other) return { error: [409, "CLAIM_ALREADY_APPROVED", "Another claim has already been approved for this item."] };
      }
      db.prepare("UPDATE claims SET status=?,reviewed_at=CURRENT_TIMESTAMP WHERE id=? AND status='pending'").run(status, c.id);
      if (status === "approved") db.prepare("UPDATE items SET status='under_review' WHERE id=?").run(c.item_id);
      return { claim: db.prepare("SELECT * FROM claims WHERE id=?").get(c.id) };
    })();
    if (result.error) return fail(res, ...result.error);
    res.json({ claim: result.claim });
  } catch (err) { next(err); }
});
app.patch("/api/admin/items/:id/status", requireAuth, requireAdmin, (req, res) => {
  if (!validId(req.params.id)) return fail(res, 400, "INVALID_ID", "Invalid item ID.");
  const { status } = req.body || {};
  if (!["open", "under_review", "returned"].includes(status)) return fail(res, 422, "VALIDATION_ERROR", "Invalid status.");
  const i = getItem(Number(req.params.id));
  if (!i || i.is_archived) return fail(res, 404, "NOT_FOUND", "Active item not found.");
  if (status === "returned" && !db.prepare("SELECT id FROM claims WHERE item_id=? AND status='approved'").get(i.id)) return fail(res, 409, "OWNERSHIP_NOT_VERIFIED", "An item can only be returned after an approved claim.");
  db.prepare("UPDATE items SET status=? WHERE id=?").run(status, i.id);
  res.json({ item: getItem(i.id) });
});
app.post("/api/admin/items/:id/archive", requireAuth, requireAdmin, (req, res) => {
  if (!validId(req.params.id)) return fail(res, 400, "INVALID_ID", "Invalid item ID.");
  const result = db.prepare("UPDATE items SET is_archived=1,archived_at=CURRENT_TIMESTAMP WHERE id=? AND is_archived=0").run(Number(req.params.id));
  if (!result.changes) return fail(res, 404, "NOT_FOUND", "Active item not found.");
  res.json({ message: "Archived; record retained." });
});
app.delete("/api/admin/items/:id", requireAuth, requireAdmin, (req, res) => {
  if (!validId(req.params.id)) return fail(res, 400, "INVALID_ID", "Invalid item ID.");
  const result = db.prepare("DELETE FROM items WHERE id=?").run(Number(req.params.id));
  if (!result.changes) return fail(res, 404, "NOT_FOUND", "Item not found.");
  res.json({ message: "Permanently deleted." });
});

app.use(express.static(path.join(__dirname, "public")));
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.use((err, req, res, next) => { console.error(err); if (res.headersSent) return next(err); fail(res, 500, "INTERNAL_ERROR", "Unexpected server error."); });
if (require.main === module) app.listen(PORT, () => console.log(`CampusFind running at http://localhost:${PORT}`));
module.exports = app;
