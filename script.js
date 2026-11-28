const STORAGE_KEY = "abid_school_bags_khata_v1";

let customers = [];
let selectedCustomerId = null;
let currentFilter = "ALL";
let editingTxId = null; // null = New Entry, string = Editing existing entry ID

// Load data permanently from LocalStorage on startup
document.addEventListener("DOMContentLoaded", () => {
  loadData();
  renderAll();
});

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    customers = raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error("Error loading data:", e);
    customers = [];
  }
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(customers));
}

// Normalize text to detect same customer accurately (case/space insensitive)
function normalizeText(str) {
  return (str || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function normalizePhone(phone) {
  return (phone || "").replace(/\D/g, "");
}

// Find existing customer by Name OR Phone so duplicate customer list is NEVER created
function findExistingCustomer(name, phone, excludeCustId = null) {
  const normName = normalizeText(name);
  const normPhone = normalizePhone(phone);

  return customers.find((c) => {
    if (excludeCustId && c.id === excludeCustId) return false;
    const sameName = normName && normalizeText(c.name) === normName;
    const samePhone = normPhone && normPhone.length >= 7 && normalizePhone(c.phone) === normPhone;
    return sameName || samePhone;
  });
}

// Edit Customer Modal Controls
function openEditCustomerModal() {
  if (!selectedCustomerId) return;
  const cust = customers.find((c) => c.id === selectedCustomerId);
  if (!cust) return;

  document.getElementById("editCustNameInput").value = cust.name || "";
  document.getElementById("editCustPhoneInput").value = cust.phone || "";
  document.getElementById("editCustCityInput").value = cust.city || "";

  document.getElementById("editCustomerModal").classList.remove("hidden");
}

function closeEditCustomerModal() {
  document.getElementById("editCustomerModal").classList.add("hidden");
}

function handleSaveCustomerEdit(e) {
  e.preventDefault();
  if (!selectedCustomerId) return;

  const cust = customers.find((c) => c.id === selectedCustomerId);
  if (!cust) return;

  const newName = document.getElementById("editCustNameInput").value.trim();
  const newPhone = document.getElementById("editCustPhoneInput").value.trim();
  const newCity = document.getElementById("editCustCityInput").value.trim();

  if (!newName) {
    alert("Customer ka naam likhna zaroori hai.");
    return;
  }

  // Prevent accidentally matching another customer's exact name/phone
  const duplicate = findExistingCustomer(newName, newPhone, cust.id);
  if (duplicate) {
    alert(`"${duplicate.name}" ke naam ya number se pehle se ek khata maujood hai.`);
    return;
  }

  cust.name = newName;
  cust.phone = newPhone;
  cust.city = newCity;

  saveData();
  closeEditCustomerModal();
  renderAll();
}

// Modal Controls for New Entry
function openEntryModal(category = "GARI", prefillCustomer = null) {
  editingTxId = null;
  document.getElementById("entryForm").reset();
  document.getElementById("custNameInput").disabled = false;
  document.getElementById("entryCategory").value = category;
  document.getElementById("entryDate").value = new Date().toISOString().split("T")[0];
  document.getElementById("matchNotice").classList.add("hidden");
  document.getElementById("saveEntryBtn").textContent = "Save Entry Permanently";

  updateDatalist();
  toggleGariFields();

  if (prefillCustomer) {
    document.getElementById("custNameInput").value = prefillCustomer.name;
    document.getElementById("custPhoneInput").value = prefillCustomer.phone || "";
    document.getElementById("custCityInput").value = prefillCustomer.city || "";
    document.getElementById("matchNotice").classList.remove("hidden");
  }

  document.getElementById("entryModal").classList.remove("hidden");
}

// Modal Controls for Editing an Existing Entry
function openEditEntryModal(txId) {
  const cust = customers.find((c) => c.id === selectedCustomerId);
  if (!cust) return;

  const tx = cust.transactions.find((t) => t.id === txId);
  if (!tx) return;

  editingTxId = txId;
  document.getElementById("entryForm").reset();
  document.getElementById("entryCategory").value = tx.category;
  document.getElementById("entryDate").value = tx.date;

  document.getElementById("custNameInput").value = cust.name;
  document.getElementById("custNameInput").disabled = true; // Keep inside current customer during edit
  document.getElementById("custPhoneInput").value = cust.phone || "";
  document.getElementById("custCityInput").value = cust.city || "";
  document.getElementById("matchNotice").classList.add("hidden");

  document.getElementById("gariNameInput").value = tx.gariName || "";
  document.getElementById("biltyNoInput").value = tx.biltyNo || "";
  document.getElementById("bagsQtyInput").value = tx.bagsQty || "";
  document.getElementById("kirayaNoteInput").value = tx.kirayaNote || "";

  document.getElementById("debitAmountInput").value = tx.debit || "";
  document.getElementById("creditAmountInput").value = tx.credit || "";
  document.getElementById("entryNoteInput").value = tx.note || "";

  toggleGariFields();
  document.getElementById("modalTitle").textContent = "✎ Edit Khata Entry";
  document.getElementById("saveEntryBtn").textContent = "Update Entry";
  document.getElementById("entryModal").classList.remove("hidden");
}

function openEntryModalForCurrent(category) {
  const cust = customers.find((c) => c.id === selectedCustomerId);
  if (cust) openEntryModal(category, cust);
}

function closeEntryModal() {
  editingTxId = null;
  document.getElementById("custNameInput").disabled = false;
  document.getElementById("entryModal").classList.add("hidden");
}

function toggleGariFields() {
  const cat = document.getElementById("entryCategory").value;
  const gariBox = document.getElementById("gariFieldsBox");
  const modalTitle = document.getElementById("modalTitle");

  if (cat === "GARI") {
    gariBox.classList.remove("hidden");
    if (!editingTxId) modalTitle.textContent = "🚚 New Gari Khata Entry";
  } else {
    gariBox.classList.add("hidden");
    if (!editingTxId) modalTitle.textContent = "📒 New Udhar / Wasooli Entry";
  }
}

function updateDatalist() {
  const datalist = document.getElementById("existingCustomersList");
  datalist.innerHTML = customers
    .map((c) => `<option value="${c.name}">${c.phone ? c.phone + " - " : ""}${c.city || ""}</option>`)
    .join("");
}

function autoFillCustomerInfo() {
  if (editingTxId) return;

  const nameVal = document.getElementById("custNameInput").value;
  const phoneVal = document.getElementById("custPhoneInput").value;
  const match = findExistingCustomer(nameVal, phoneVal);
  const notice = document.getElementById("matchNotice");

  if (match) {
    notice.classList.remove("hidden");
    if (!document.getElementById("custPhoneInput").value && match.phone) {
      document.getElementById("custPhoneInput").value = match.phone;
    }
    if (!document.getElementById("custCityInput").value && match.city) {
      document.getElementById("custCityInput").value = match.city;
    }
  } else {
    notice.classList.add("hidden");
  }
}

// Save New or Updated Entry
function handleSaveEntry(e) {
  e.preventDefault();

  const category = document.getElementById("entryCategory").value;
  const date = document.getElementById("entryDate").value;
  const name = document.getElementById("custNameInput").value.trim();
  const phone = document.getElementById("custPhoneInput").value.trim();
  const city = document.getElementById("custCityInput").value.trim();

  const gariName = document.getElementById("gariNameInput").value.trim();
  const biltyNo = document.getElementById("biltyNoInput").value.trim();
  const bagsQty = Number(document.getElementById("bagsQtyInput").value) || 0;
  const kirayaNote = document.getElementById("kirayaNoteInput").value.trim();

  const debit = Number(document.getElementById("debitAmountInput").value) || 0;
  const credit = Number(document.getElementById("creditAmountInput").value) || 0;
  const note = document.getElementById("entryNoteInput").value.trim();

  if (!name) {
    alert("Customer ka naam likhna zaroori hai.");
    return;
  }

  if (category === "GARI" && !gariName) {
    alert("Gari Khata ke liye Gari / Transport ka naam likhein.");
    return;
  }

  if (debit === 0 && credit === 0 && bagsQty === 0) {
    alert("Kam az kam Maal/Udhar amount, Wasooli, ya Bags quantity darj karein.");
    return;
  }

  // Case 1: Editing an existing entry
  if (editingTxId) {
    const cust = customers.find((c) => c.id === selectedCustomerId);
    if (!cust) return;

    const txIndex = cust.transactions.findIndex((t) => t.id === editingTxId);
    if (txIndex === -1) return;

    if (phone) cust.phone = phone;
    if (city) cust.city = city;

    cust.transactions[txIndex] = {
      ...cust.transactions[txIndex],
      category,
      date,
      gariName: category === "GARI" ? gariName : "",
      biltyNo: category === "GARI" ? biltyNo : "",
      bagsQty: category === "GARI" ? bagsQty : 0,
      kirayaNote: category === "GARI" ? kirayaNote : "",
      debit,
      credit,
      note,
    };

    saveData();
    closeEntryModal();
    renderAll();
    return;
  }

  // Case 2: Adding a new entry (Auto-merges into existing customer if found)
  const newTransaction = {
    id: "tx_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    category,
    date,
    gariName: category === "GARI" ? gariName : "",
    biltyNo: category === "GARI" ? biltyNo : "",
    bagsQty: category === "GARI" ? bagsQty : 0,
    kirayaNote: category === "GARI" ? kirayaNote : "",
    debit,
    credit,
    note,
  };

  let targetCustomer = findExistingCustomer(name, phone);

  if (targetCustomer) {
    if (phone && !targetCustomer.phone) targetCustomer.phone = phone;
    if (city && !targetCustomer.city) targetCustomer.city = city;
    targetCustomer.transactions.push(newTransaction);
  } else {
    targetCustomer = {
      id: "cust_" + Date.now(),
      name,
      phone,
      city,
      transactions: [newTransaction],
    };
    customers.unshift(targetCustomer);
  }

  saveData();
  selectedCustomerId = targetCustomer.id;
  closeEntryModal();
  renderAll();
}

// Calculate stats for a single customer
function getCustomerStats(cust) {
  let gariTotal = 0;
  let totalDebit = 0;
  let totalCredit = 0;
  let hasGari = false;

  cust.transactions.forEach((tx) => {
    totalDebit += Number(tx.debit) || 0;
    totalCredit += Number(tx.credit) || 0;
    if (tx.category === "GARI") {
      hasGari = true;
      gariTotal += Number(tx.debit) || 0;
    }
  });

  return {
    gariTotal,
    totalDebit,
    totalCredit,
    balance: totalDebit - totalCredit,
    hasGari,
  };
}

function formatRs(num) {
  return "Rs. " + Number(num || 0).toLocaleString("en-PK");
}

function setFilter(filter, btnEl) {
  currentFilter = filter;
  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
  btnEl.classList.add("active");
  renderCustomerList();
}

function renderAll() {
  renderDashboardSummary();
  renderCustomerList();
  renderCustomerDetail();
}

function renderDashboardSummary() {
  let totalGari = 0;
  let totalGiven = 0;
  let totalReceived = 0;

  customers.forEach((c) => {
    const st = getCustomerStats(c);
    totalGari += st.gariTotal;
    totalGiven += st.totalDebit;
    totalReceived += st.totalCredit;
  });

  document.getElementById("totalCustomers").textContent = customers.length;
  document.getElementById("totalGariAmount").textContent = formatRs(totalGari);
  document.getElementById("totalGiven").textContent = formatRs(totalGiven);
  document.getElementById("totalReceived").textContent = formatRs(totalReceived);
  document.getElementById("netBalance").textContent = formatRs(totalGiven - totalReceived);
}

function renderCustomerList() {
  const listEl = document.getElementById("customerList");
  const query = normalizeText(document.getElementById("searchInput").value);

  const filtered = customers.filter((c) => {
    const st = getCustomerStats(c);
    if (currentFilter === "GARI" && !st.hasGari) return false;
    if (currentFilter === "BAQAYA" && st.balance <= 0) return false;

    if (!query) return true;
    const hay = normalizeText(`${c.name} ${c.phone} ${c.city}`);
    return hay.includes(query);
  });

  if (filtered.length === 0) {
    listEl.innerHTML = `<p style="text-align:center;color:#64748b;padding:24px;font-size:13px;">Koi customer record nahi mila.</p>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((c) => {
      const st = getCustomerStats(c);
      const isActive = c.id === selectedCustomerId ? "active" : "";
      const balColor = st.balance > 0 ? "text-red" : st.balance < 0 ? "text-green" : "";

      return `
        <div class="cust-item ${isActive}" onclick="selectCustomer('${c.id}')">
          <div class="cust-info">
            <h4>
              ${c.name}
              ${st.hasGari ? '<span class="badge badge-navy">GARI</span>' : ""}
            </h4>
            <p>${c.phone || "No Phone"} ${c.city ? "• " + c.city : ""}</p>
          </div>
          <div class="cust-bal">
            <strong class="${balColor}">${formatRs(st.balance)}</strong>
            <span>${st.balance > 0 ? "Baqaya" : st.balance < 0 ? "Advance" : "Clear"}</span>
          </div>
        </div>
      `;
    })
    .join("");
}

function selectCustomer(id) {
  selectedCustomerId = id;
  renderCustomerList();
  renderCustomerDetail();
}

function renderCustomerDetail() {
  const emptyEl = document.getElementById("emptyState");
  const detailEl = document.getElementById("customerDetailView");
  const cust = customers.find((c) => c.id === selectedCustomerId);

  if (!cust) {
    emptyEl.classList.remove("hidden");
    detailEl.classList.add("hidden");
    return;
  }

  emptyEl.classList.add("hidden");
  detailEl.classList.remove("hidden");

  const st = getCustomerStats(cust);
  document.getElementById("detailName").textContent = cust.name;
  document.getElementById("detailMeta").textContent = `${cust.phone || "Phone nahi likha"} • ${cust.city || "City nahi likhi"}`;

  const badge = document.getElementById("detailGariBadge");
  if (st.hasGari) badge.classList.remove("hidden");
  else badge.classList.add("hidden");

  document.getElementById("custGariTotal").textContent = formatRs(st.gariTotal);
  document.getElementById("custGivenTotal").textContent = formatRs(st.totalDebit);
  document.getElementById("custReceivedTotal").textContent = formatRs(st.totalCredit);
  document.getElementById("custNetBalance").textContent = formatRs(st.balance);

  // Sort transactions chronologically to calculate running balance accurately
  const sortedTxs = [...cust.transactions].sort((a, b) => a.date.localeCompare(b.date));
  let runningBalance = 0;

  const tbody = document.getElementById("ledgerTableBody");
  tbody.innerHTML = sortedTxs
    .map((tx) => {
      runningBalance += (Number(tx.debit) || 0) - (Number(tx.credit) || 0);

      let detailsHtml = "";
      if (tx.category === "GARI") {
        detailsHtml += `<strong>🚚 ${tx.gariName}</strong>`;
        if (tx.biltyNo) detailsHtml += ` (Bilty: ${tx.biltyNo})`;
        if (tx.kirayaNote) detailsHtml += `<br><small>${tx.kirayaNote}</small>`;
      }
      if (tx.note) {
        detailsHtml += `${detailsHtml ? "<br>" : ""}<span style="color:#475569">${tx.note}</span>`;
      }

      return `
        <tr>
          <td>${tx.date}</td>
          <td>
            <span class="badge ${tx.category === "GARI" ? "badge-navy" : "badge-orange"}">
              ${tx.category === "GARI" ? "GARI" : "UDHAR"}
            </span>
          </td>
          <td>${detailsHtml || "-"}</td>
          <td>${tx.bagsQty ? tx.bagsQty + " Bags" : "-"}</td>
          <td class="text-orange"><strong>${tx.debit ? formatRs(tx.debit) : "-"}</strong></td>
          <td class="text-green"><strong>${tx.credit ? formatRs(tx.credit) : "-"}</strong></td>
          <td><strong>${formatRs(runningBalance)}</strong></td>
          <td class="no-print" style="white-space:nowrap;">
            <button class="del-row-btn" style="color:#073b7a;margin-right:8px;" title="Edit Entry" onclick="openEditEntryModal('${tx.id}')">✎ Edit</button>
            <button class="del-row-btn" title="Delete Entry" onclick="deleteTransaction('${tx.id}')">✕</button>
          </td>
        </tr>
      `;
    })
    .join("");
}

// Controlled Deletion (Only deletes when explicitly confirmed)
function deleteTransaction(txId) {
  const cust = customers.find((c) => c.id === selectedCustomerId);
  if (!cust) return;

  if (!confirm("Kya aap waqai is entry ko delete karna chahte hain?")) return;

  cust.transactions = cust.transactions.filter((t) => t.id !== txId);
  saveData();
  renderAll();
}

function deleteCurrentCustomer() {
  const cust = customers.find((c) => c.id === selectedCustomerId);
  if (!cust) return;

  if (!confirm(`Kya aap "${cust.name}" ka poora khata hamesha ke liye delete karna chahte hain?`)) return;

  customers = customers.filter((c) => c.id !== selectedCustomerId);
  selectedCustomerId = null;
  saveData();
  renderAll();
}

// WhatsApp Khata Summary
function shareWhatsApp() {
  const cust = customers.find((c) => c.id === selectedCustomerId);
  if (!cust) return;

  const st = getCustomerStats(cust);
  const msg =
    `*Abid School Bags — Khata Statement*%0A` +
    `Customer: *${cust.name}*%0A` +
    `Total Maal / Udhar: ${formatRs(st.totalDebit)}%0A` +
    `Total Wasooli: ${formatRs(st.totalCredit)}%0A` +
    `*Net Baqaya: ${formatRs(st.balance)}*%0A%0A` +
    `Shukriya!`;

  const phone = normalizePhone(cust.phone);
  const formattedPhone = phone.startsWith("0") ? "92" + phone.slice(1) : phone;
  const url = formattedPhone
    ? `https://wa.me/${formattedPhone}?text=${msg}`
    : `https://wa.me/?text=${msg}`;

  window.open(url, "_blank");
}

// Lifetime Backup & Restore (.json file)
function exportBackup() {
  const blob = new Blob([JSON.stringify(customers, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const today = new Date().toISOString().split("T")[0];
  a.href = url;
  a.download = `Abid-School-Bags-Khata-Backup-${today}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const imported = JSON.parse(e.target.result);
      if (!Array.isArray(imported)) throw new Error("Invalid file");

      if (confirm("Kya aap is backup file ka data restore karna chahte hain?")) {
        customers = imported;
        selectedCustomerId = null;
        saveData();
        renderAll();
        alert("Data kamyabi se restore ho gaya!");
      }
    } catch (err) {
      alert("Ghalat backup file! Sirf valid .json backup file select karein.");
    }
  };
  reader.readAsText(file);
  event.target.value = "";
}

/* Print Invoice Function */
function printInvoice() {
  const sizeEl = document.getElementById("printSize");
  const size = sizeEl ? sizeEl.value : "a4";

  document.body.classList.remove("print-a4", "print-80mm", "print-58mm");
  document.body.classList.add("print-" + size);

  window.print();
}

/* Reset Print Size After Printing */
window.addEventListener("afterprint", function () {
  document.body.classList.remove("print-a4", "print-80mm", "print-58mm");
});