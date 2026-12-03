const assert = require("assert");
const {
  rupiah, poinFor, buildProduct, buildTransaction, buildDeposit,
  buildMember, computeSummary, memberStats,
} = require("./app.js");

assert.strictEqual(rupiah(15000), "Rp15.000");
assert.strictEqual(rupiah(0), "Rp0");
assert.strictEqual(poinFor("m1"), 1);
assert.strictEqual(poinFor(null), 0);

// produk
const p = buildProduct({ name: "  Telkomsel 10.000 ", modal: 10000, jual: 12000 });
assert.deepStrictEqual(p, { name: "Telkomsel 10.000", modal: 10000, jual: 12000 });
assert.throws(() => buildProduct({ name: "x", modal: 1, jual: 1 }), /minimal/);
assert.throws(() => buildProduct({ name: "abc", modal: -1, jual: 1 }), /modal/);
assert.throws(() => buildProduct({ name: "abc", modal: 1, jual: "abc" }), /jual/);

// transaksi
const t = buildTransaction({
  date: "2026-01-01T00:00:00Z", member_id: "m1",
  product: "  Telkomsel 10.000 ", phone: "0812", modal: 10000, jual: 12000,
});
assert.strictEqual(t.product, "Telkomsel 10.000");
assert.strictEqual(t.profit, 2000);
assert.strictEqual(t.member_id, "m1");
assert.throws(() => buildTransaction({ product: "", modal: 1, jual: 1 }), /Produk/);
assert.throws(() => buildTransaction({ product: "x", modal: -1, jual: 1 }), /modal/);
assert.throws(() => buildTransaction({ product: "x", modal: 1, jual: "abc" }), /jual/);

const t2 = buildTransaction({ date: "2026-01-02T00:00:00Z", product: "XL 25.000", modal: 23000, jual: 25000 });
assert.strictEqual(t2.member_id, null);
assert.strictEqual(poinFor(t2.member_id), 0);

// deposit
const d = buildDeposit({ date: "2026-01-01T00:00:00Z", amount: 100000, note: "BCA" });
assert.strictEqual(d.amount, 100000);
assert.strictEqual(d.note, "BCA");
assert.throws(() => buildDeposit({ amount: 0 }), /deposit/);
assert.throws(() => buildDeposit({ amount: -5 }), /deposit/);

// member
const m = buildMember({ name: "  Budi ", phone: "0812" });
assert.strictEqual(m.name, "Budi");
assert.throws(() => buildMember({ name: "a" }), /minimal/);

// ringkasan
const summary = computeSummary([{ ...t, id: "1" }, { ...t2, id: "2" }], [{ ...d, id: "d1" }]);
assert.deepStrictEqual(summary, {
  count: 2, omzet: 37000, totalModal: 33000, profit: 4000,
  totalDeposit: 100000, saldoModal: 67000, totalPoin: 1,
});

// statistik member
assert.deepStrictEqual(memberStats("m1", [t, t2]), { count: 1, poin: 1, belanja: 12000 });

console.log("OK - semua pengecekan lulus");
