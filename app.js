// ==== Logika murni (diuji oleh check.js) ====

function rupiah(n) {
  return "Rp" + Number(n || 0).toLocaleString("id-ID");
}

function poinFor(memberId) {
  return memberId ? 1 : 0; // ponytail: 1 poin / transaksi, ubah di sini kalau aturan berubah
}

function buildProduct(input) {
  const name = (input.name || "").trim();
  const modal = Number(input.modal);
  const jual = Number(input.jual);
  if (name.length < 2) throw new Error("Nama produk minimal 2 karakter.");
  if (!Number.isFinite(modal) || modal < 0) throw new Error("Harga modal tidak valid.");
  if (!Number.isFinite(jual) || jual < 0) throw new Error("Harga jual tidak valid.");
  return { name, modal, jual };
}

function buildTransaction(input) {
  const modal = Number(input.modal);
  const jual = Number(input.jual);
  if (!input.product || !input.product.trim()) throw new Error("Produk wajib diisi.");
  if (!Number.isFinite(modal) || modal < 0) throw new Error("Harga modal tidak valid.");
  if (!Number.isFinite(jual) || jual < 0) throw new Error("Harga jual tidak valid.");
  return {
    date: input.date || new Date().toISOString(),
    member_id: input.member_id || null,
    product: input.product.trim(),
    phone: (input.phone || "").trim(),
    modal,
    jual,
    profit: jual - modal,
  };
}

function buildDeposit(input) {
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Jumlah deposit harus lebih dari 0.");
  return {
    date: input.date || new Date().toISOString(),
    amount,
    note: (input.note || "").trim(),
  };
}

function buildMember(input) {
  const name = (input.name || "").trim();
  if (name.length < 2) throw new Error("Nama member minimal 2 karakter.");
  return { name, phone: (input.phone || "").trim() };
}

function computeSummary(transactions, deposits) {
  const omzet = transactions.reduce((s, t) => s + Number(t.jual || 0), 0);
  const totalModal = transactions.reduce((s, t) => s + Number(t.modal || 0), 0);
  const totalDeposit = deposits.reduce((s, d) => s + Number(d.amount || 0), 0);
  const totalPoin = transactions.reduce((s, t) => s + poinFor(t.member_id), 0);
  return {
    count: transactions.length,
    omzet,
    totalModal,
    profit: omzet - totalModal,
    totalDeposit,
    saldoModal: totalDeposit - totalModal,
    totalPoin,
  };
}

function memberStats(memberId, transactions) {
  const list = transactions.filter((t) => t.member_id === memberId);
  return {
    count: list.length,
    poin: list.reduce((s, t) => s + poinFor(t.member_id), 0),
    belanja: list.reduce((s, t) => s + Number(t.jual || 0), 0),
  };
}

// ==== Aplikasi browser (Supabase) ====
function initApp() {
  const $ = (id) => document.getElementById(id);
  const cfg = window.APP_CONFIG || {};

  if (!cfg.supabaseUrl || cfg.supabaseUrl.indexOf("PASTE") === 0) {
    document.body.innerHTML =
      '<p style="font-family:system-ui;padding:40px;line-height:1.6">' +
      "Config belum diisi. Buka <b>config.js</b> dan tempel <b>supabaseUrl</b> + <b>supabaseAnonKey</b> " +
      "dari dashboard Supabase (Project Settings &gt; API).</p>";
    return;
  }

  const db = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);
  const state = { products: [], members: [], transactions: [], deposits: [] };
  let editingId = null;
  let loadPromise = null;

  const dtLocal = (d = new Date()) => {
    const p = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const fmtDate = (iso) => new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
  const toISO = (localVal) => (localVal ? new Date(localVal).toISOString() : new Date().toISOString());
  const memberName = (id) => (state.members.find((m) => m.id === id) || {}).name || "-";
  const productById = (id) => state.products.find((p) => p.id === id) || null;

  function showAuth() { $("authView").hidden = false; $("app").hidden = true; }
  function showApp() { $("authView").hidden = true; $("app").hidden = false; }

  // --- Render ---
  function renderBalance() {
    const s = computeSummary(state.transactions, state.deposits);
    const neg = s.saldoModal < 0 ? "color:var(--bad)" : "";
    $("balanceChip").innerHTML = `Saldo modal: <strong style="${neg}">${rupiah(s.saldoModal)}</strong>`;
  }

  function renderProductSelect() {
    const sel = $("trxProduct");
    const current = sel.value;
    const opts = state.products
      .map((p) => `<option value="${p.id}">${p.name} · ${rupiah(p.jual)}</option>`)
      .join("");
    sel.innerHTML = `<option value="">-- Pilih produk --</option>${opts}`;
    if (state.products.some((p) => p.id === current)) sel.value = current;
  }

  function renderMemberSelect() {
    const sel = $("trxMember");
    const current = sel.value;
    sel.innerHTML = `<option value="">Non-member</option>` +
      state.members.map((m) => `<option value="${m.id}">${m.name}</option>`).join("");
    if (state.members.some((m) => m.id === current)) sel.value = current;
  }

  function renderProducts() {
    const box = $("prodList");
    if (!state.products.length) { box.innerHTML = `<p class="empty">Belum ada produk. Tambah dulu di atas.</p>`; return; }
    box.innerHTML = state.products.map((p) => {
      const profit = Number(p.jual) - Number(p.modal);
      return `<div class="row">
        <div>
          <div class="main">${p.name}</div>
          <div class="sub">Modal ${rupiah(p.modal)} · Jual ${rupiah(p.jual)}</div>
        </div>
        <div class="spacer"></div>
        <span class="pill ${profit < 0 ? "loss" : "profit"}">+${rupiah(profit)}</span>
        <button class="btn-ghost" data-edit-prod="${p.id}">Edit</button>
        <button class="btn-danger" data-del-prod="${p.id}">Hapus</button>
      </div>`;
    }).join("");
  }

  function renderTransactions() {
    const box = $("trxList");
    if (!state.transactions.length) { box.innerHTML = `<p class="empty">Belum ada transaksi.</p>`; return; }
    const sorted = state.transactions.slice().sort((a, b) => new Date(b.date) - new Date(a.date));
    box.innerHTML = sorted.map((t) => {
      const profit = Number(t.jual) - Number(t.modal);
      const profitCls = profit < 0 ? "loss" : "profit";
      const poin = poinFor(t.member_id);
      return `<div class="row">
        <div>
          <div class="main">${t.product}</div>
          <div class="sub">${fmtDate(t.date)}${t.phone ? " · " + t.phone : ""} · ${t.member_id ? "Member: " + memberName(t.member_id) : "Non-member"}</div>
        </div>
        <div class="spacer"></div>
        <span class="sub">Modal ${rupiah(t.modal)}</span>
        <span class="amount">${rupiah(t.jual)}</span>
        <span class="pill ${profitCls}">+${rupiah(profit)}</span>
        ${poin ? `<span class="pill poin">+${poin} poin</span>` : ""}
        <button class="btn-danger" data-del-trx="${t.id}">Hapus</button>
      </div>`;
    }).join("");
  }

  function renderDeposits() {
    const box = $("depList");
    if (!state.deposits.length) { box.innerHTML = `<p class="empty">Belum ada deposit.</p>`; return; }
    const sorted = state.deposits.slice().sort((a, b) => new Date(b.date) - new Date(a.date));
    box.innerHTML = sorted.map((d) => `<div class="row">
      <div>
        <div class="main">Deposit ${rupiah(d.amount)}</div>
        <div class="sub">${fmtDate(d.date)}${d.note ? " · " + d.note : ""}</div>
      </div>
      <div class="spacer"></div>
      <button class="btn-danger" data-del-dep="${d.id}">Hapus</button>
    </div>`).join("");
  }

  function renderMembers() {
    const box = $("memList");
    if (!state.members.length) { box.innerHTML = `<p class="empty">Belum ada member.</p>`; return; }
    box.innerHTML = state.members.map((m) => {
      const st = memberStats(m.id, state.transactions);
      return `<div class="row">
        <div>
          <div class="main">${m.name}</div>
          <div class="sub">${m.phone || "tanpa no. HP"}</div>
        </div>
        <div class="spacer"></div>
        <span class="sub">${st.count} transaksi</span>
        <span class="sub">${rupiah(st.belanja)}</span>
        <span class="pill poin">${st.poin} poin</span>
        <button class="btn-danger" data-del-mem="${m.id}">Hapus</button>
      </div>`;
    }).join("");
  }

  function renderStats() {
    const s = computeSummary(state.transactions, state.deposits);
    const card = (label, value, cls = "") => `<div class="stat"><div class="label">${label}</div><div class="value ${cls}">${value}</div></div>`;
    $("stats").innerHTML = [
      card("Omzet (harga jual)", rupiah(s.omzet)),
      card("Modal terpakai", rupiah(s.totalModal)),
      card("Keuntungan", rupiah(s.profit), s.profit < 0 ? "neg" : "pos"),
      card("Total deposit", rupiah(s.totalDeposit)),
      card("Saldo modal tersisa", rupiah(s.saldoModal), s.saldoModal < 0 ? "neg" : ""),
      card("Jumlah transaksi", s.count),
      card("Jumlah produk", state.products.length),
      card("Total member", state.members.length),
      card("Total poin keluar", s.totalPoin),
    ].join("");
  }

  function renderAll() {
    renderBalance();
    renderProductSelect();
    renderMemberSelect();
    renderProducts();
    renderTransactions();
    renderDeposits();
    renderMembers();
    renderStats();
  }

  function updatePreview() {
    const modal = Number($("trxModal").value) || 0;
    const jual = Number($("trxJual").value) || 0;
    const poin = poinFor($("trxMember").value);
    $("trxPreview").innerHTML = `Keuntungan: <strong>${rupiah(jual - modal)}</strong> · Poin: <strong>${poin}</strong>`;
  }

  function fillFromProduct() {
    const p = productById($("trxProduct").value);
    if (p) {
      $("trxModal").value = p.modal;
      $("trxJual").value = p.jual;
    }
    updatePreview();
  }

  function resetProductForm() {
    editingId = null;
    $("prodName").value = "";
    $("prodModal").value = "";
    $("prodJual").value = "";
    $("prodError").textContent = "";
    $("prodFormTitle").textContent = "Tambah Produk";
    $("prodSubmit").textContent = "Simpan Produk";
    $("prodCancel").hidden = true;
  }

  function startEditProduct(id) {
    const p = productById(id);
    if (!p) return;
    editingId = id;
    $("prodName").value = p.name;
    $("prodModal").value = p.modal;
    $("prodJual").value = p.jual;
    $("prodError").textContent = "";
    $("prodFormTitle").textContent = "Edit Produk";
    $("prodSubmit").textContent = "Simpan Perubahan";
    $("prodCancel").hidden = false;
    $("prodName").focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // --- Data dengan perlindungan JWT ---
async function loadAll() {
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      const fetchAll = () => Promise.all([
        db.from("products").select("*").order("name"),
        db.from("members").select("*").order("name"),
        db.from("transactions").select("*"),
        db.from("deposits").select("*"),
      ]);

      let [p, m, t, d] = await fetchAll();

      let dataError = p.error || m.error || t.error || d.error;

      // Jika JWT kedaluwarsa, minta token baru
      if (
        dataError &&
        /jwt expired/i.test(dataError.message || "")
      ) {
        const {
          data,
          error: refreshError
        } = await db.auth.refreshSession();

        // Jika sesi tidak bisa diperbarui
        if (refreshError || !data.session) {
          await db.auth.signOut({ scope: "local" });

          showAuth();

          $("loginError").textContent =
            "Sesi login berakhir. Silakan masuk kembali.";

          return;
        }

        // Coba muat ulang data dengan token baru
        [p, m, t, d] = await fetchAll();

        dataError = p.error || m.error || t.error || d.error;
      }

      if (dataError) throw dataError;

      state.products = p.data || [];
      state.members = m.data || [];
      state.transactions = t.data || [];
      state.deposits = d.data || [];

      renderAll();

    } catch (err) {
      alert("Gagal memuat data: " + err.message);
    }
  })();

  try {
    return await loadPromise;
  } finally {
    loadPromise = null;
  }
}

  // --- Events ---
  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("loginBtn");
    btn.disabled = true;
    btn.textContent = "Memuat...";
    const { error } = await db.auth.signInWithPassword({
      email: $("loginEmail").value.trim(),
      password: $("loginPass").value,
    });
    btn.disabled = false;
    btn.textContent = "Masuk";
    if (error) { $("loginError").textContent = "Gagal masuk: " + error.message; return; }
    $("loginError").textContent = "";
    $("loginPass").value = "";
    showApp();
    loadAll();
  });

  $("logoutBtn").onclick = async () => {
    await db.auth.signOut();
    showAuth();
  };

  $("refreshBtn").onclick = loadAll;

  $("trxProduct").addEventListener("change", fillFromProduct);
  $("trxMember").addEventListener("change", updatePreview);
  $("trxModal").addEventListener("input", updatePreview);
  $("trxJual").addEventListener("input", updatePreview);

  $("prodCancel").onclick = resetProductForm;

  $("productForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const p = buildProduct({
        name: $("prodName").value, modal: $("prodModal").value, jual: $("prodJual").value,
      });
      const query = editingId
        ? db.from("products").update(p).eq("id", editingId)
        : db.from("products").insert(p);
      const { error } = await query;
      if (error) throw error;
      resetProductForm();
      await loadAll();
    } catch (err) {
      $("prodError").textContent = err.message;
    }
  });

  $("trxForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const product = productById($("trxProduct").value);
      if (!product) throw new Error("Pilih produk dulu (tambah di tab Produk).");
      const t = buildTransaction({
        date: toISO($("trxDate").value),
        member_id: $("trxMember").value || null,
        product: product.name,
        phone: $("trxPhone").value,
        modal: $("trxModal").value,
        jual: $("trxJual").value,
      });
      const { error } = await db.from("transactions").insert({
        date: t.date, member_id: t.member_id, product: t.product,
        phone: t.phone, modal: t.modal, jual: t.jual,
      });
      if (error) throw error;
      $("trxProduct").value = "";
      $("trxPhone").value = "";
      $("trxModal").value = "";
      $("trxJual").value = "";
      $("trxError").textContent = "";
      updatePreview();
      await loadAll();
    } catch (err) {
      $("trxError").textContent = err.message;
    }
  });

  $("depForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const d = buildDeposit({
        date: toISO($("depDate").value),
        amount: $("depAmount").value,
        note: $("depNote").value,
      });
      const { error } = await db.from("deposits").insert(d);
      if (error) throw error;
      $("depAmount").value = "";
      $("depNote").value = "";
      $("depError").textContent = "";
      await loadAll();
    } catch (err) {
      $("depError").textContent = err.message;
    }
  });

  $("memberForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const m = buildMember({ name: $("memName").value, phone: $("memPhone").value });
      const { error } = await db.from("members").insert(m);
      if (error) throw error;
      $("memName").value = "";
      $("memPhone").value = "";
      $("memError").textContent = "";
      await loadAll();
    } catch (err) {
      $("memError").textContent = err.message;
    }
  });

  $("prodList").addEventListener("click", async (e) => {
    const editId = e.target.dataset.editProd;
    if (editId) { startEditProduct(editId); return; }
    const id = e.target.dataset.delProd;
    if (!id || !confirm("Hapus produk ini? (Transaksi lama tetap tersimpan.)")) return;
    if (editingId === id) resetProductForm();
    const { error } = await db.from("products").delete().eq("id", id);
    if (error) { alert(error.message); return; }
    await loadAll();
  });

  $("trxList").addEventListener("click", async (e) => {
    const id = e.target.dataset.delTrx;
    if (!id || !confirm("Hapus transaksi ini?")) return;
    const { error } = await db.from("transactions").delete().eq("id", id);
    if (error) { alert(error.message); return; }
    await loadAll();
  });

  $("depList").addEventListener("click", async (e) => {
    const id = e.target.dataset.delDep;
    if (!id || !confirm("Hapus deposit ini?")) return;
    const { error } = await db.from("deposits").delete().eq("id", id);
    if (error) { alert(error.message); return; }
    await loadAll();
  });

  $("memList").addEventListener("click", async (e) => {
    const id = e.target.dataset.delMem;
    if (!id) return;
    if (state.transactions.some((t) => t.member_id === id)) {
      alert("Member ini punya transaksi, tidak bisa dihapus.");
      return;
    }
    if (!confirm("Hapus member ini?")) return;
    const { error } = await db.from("members").delete().eq("id", id);
    if (error) { alert(error.message); return; }
    await loadAll();
  });

  document.querySelectorAll(".tab").forEach((t) => {
    t.onclick = () => {
      document.querySelectorAll(".tab").forEach((x) => x.classList.toggle("active", x === t));
      document.querySelectorAll(".view").forEach((v) => (v.hidden = v.id !== t.dataset.tab));
      renderAll();
    };
  });

  $("exportBtn").onclick = () => {
    const data = JSON.stringify({ exportedAt: new Date().toISOString(), ...state }, null, 2);
    const url = URL.createObjectURL(new Blob([data], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `kasir-pulsa-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // --- Boot ---
  $("trxDate").value = dtLocal();
  $("depDate").value = dtLocal();
  updatePreview();
  db.auth.getSession().then(({ data }) => {
    if (data.session) { showApp(); loadAll(); } else { showAuth(); }
  });
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initApp);
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    rupiah, poinFor, buildProduct, buildTransaction, buildDeposit,
    buildMember, computeSummary, memberStats,
  };
}
