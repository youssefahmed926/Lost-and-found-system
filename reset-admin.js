const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const db = new Database(process.env.DB_FILE || "./data/lost-found.sqlite");
const hash = bcrypt.hashSync("CampusFind#2026Admin", 12);

const result = db.prepare(
  "UPDATE users SET password_hash = ? WHERE email = ? AND role = ?"
).run(hash, "admin@lostfound.local", "admin");

console.log(result.changes === 1 ? "SUCCESS" : "FAILED");
db.close();
