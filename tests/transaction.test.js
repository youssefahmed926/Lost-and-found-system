const test = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");

test("database prevents approving more than one claim for the same item", () => {
  const db = new Database(":memory:");
  db.exec(`
    CREATE TABLE items(id INTEGER PRIMARY KEY, status TEXT NOT NULL DEFAULT 'open');
    CREATE TABLE claims(id INTEGER PRIMARY KEY, item_id INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending');
    CREATE UNIQUE INDEX one_approved_claim_per_item ON claims(item_id) WHERE status='approved';
    INSERT INTO items(id) VALUES(1);
    INSERT INTO claims(id,item_id) VALUES(1,1),(2,1);
  `);
  db.prepare("UPDATE claims SET status='approved' WHERE id=1").run();
  assert.throws(() => db.prepare("UPDATE claims SET status='approved' WHERE id=2").run(), /UNIQUE constraint failed/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM claims WHERE item_id=1 AND status='approved'").get().n, 1);
  db.close();
});

test("item cannot be marked returned without an approved claim", () => {
  const db = new Database(":memory:");
  db.exec("CREATE TABLE items(id INTEGER PRIMARY KEY, status TEXT NOT NULL DEFAULT 'open'); CREATE TABLE claims(id INTEGER PRIMARY KEY, item_id INTEGER, status TEXT); INSERT INTO items(id) VALUES(1);");
  const approved = db.prepare("SELECT id FROM claims WHERE item_id=? AND status='approved'").get(1);
  assert.equal(approved, undefined);
  assert.equal(db.prepare("UPDATE items SET status='returned' WHERE id=? AND ? IS NOT NULL").run(1, approved?.id ?? null).changes, 0);
  assert.equal(db.prepare("SELECT status FROM items WHERE id=1").get().status, "open");
  db.close();
});
