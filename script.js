// Abid School Bags Khata Management System
// Firebase Cloud Database Version

const STORAGE_KEY = "abid_school_bags_khata_v1";

let customers = [];
let selectedCustomerId = null;
let currentFilter = "ALL";
let editingTxId = null;

// Firebase Variables

let auth;
let db;
let ledgerRef;

let revision = 0;
let committed = [];
let saving = false;
let session = 0;

const el = id => document.getElementById(id);

const clone = value => JSON.parse(JSON.stringify(value));

// Cloud Status

function status(message) {

    el("cloudStatus").textContent = message;

}

// Validate Data

function validLedger(data) {

    const safeId = id =>
        typeof id === "string" &&
        /^[a-zA-Z0-9_-]+$/.test(id);

    return Array.isArray(data) &&

        new Set(data.map(c => c?.id)).size === data.length &&

        data.every(c =>

            c &&
            safeId(c.id) &&
            typeof c.name === "string" &&

            [c.phone, c.city].every(v =>
                v == null || typeof v === "string"
            ) &&

            Array.isArray(c.transactions) &&

            new Set(
                c.transactions.map(t => t?.id)
            ).size === c.transactions.length &&

            c.transactions.every(t =>

                t &&
                safeId(t.id) &&
                typeof t.date === "string" &&

                ["GARI", "UDHAR"].includes(t.category) &&

                [t.debit, t.credit, t.bagsQty].every(v =>
                    Number.isFinite(Number(v)) &&
                    Number(v) >= 0
                )

            )

        );

}

// Escape HTML For Security

function escapeHtml(value) {

    return String(value ?? "").replace(/[&<>"']/g, c => ({

        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"

    }[c]));

}

// Load Data From Firebase

async function loadData(user) {

    const token = ++session;

    el("khataApp").style.display = "none";
    el("loginPanel").style.display = "block";

    ledgerRef = null;
    customers = [];
    committed = [];
    revision = 0;
    selectedCustomerId = null;

    if (!user) {

        el("loginStatus").textContent = "Please login.";

        return;

    }

    el("loginStatus").textContent = "Loading cloud data...";

    try {

        const ref = db
            .collection("users")
            .doc(user.uid)
            .collection("khata")
            .doc("ledger");

        const snap = await ref.get({
            source: "server"
        });

        if (token !== session) return;

        const data = snap.exists
            ? snap.data()
            : {
                customers: [],
                revision: 0
            };

        if (!validLedger(data.customers) ||
            !Number.isInteger(data.revision)) {

            throw new Error("Invalid cloud ledger");

        }

        customers = clone(data.customers);
        committed = clone(customers);
        revision = data.revision;

        ledgerRef = ref;

        renderAll();

        el("loginPanel").style.display = "none";
        el("khataApp").style.display = "block";

        status("Cloud connected — saved data loaded");

        if (!snap.exists) {

            status(
                "Empty cloud ledger — Restore your final JSON backup"
            );

        }

    } catch (error) {

        if (token === session) {

            el("loginStatus").textContent =
                "Cloud load failed: " +
                error.message +
                " — Retry / Refresh.";

        }

    }

}

// Initialize Firebase Authentication

document.addEventListener("DOMContentLoaded", () => {

    try {

        firebase.initializeApp(firebaseConfig);

        auth = firebase.auth();

        db = firebase.firestore();

        el("loginForm").addEventListener(
            "submit",
            async e => {

                e.preventDefault();

                el("loginButton").disabled = true;

                el("loginStatus").textContent =
                    "Logging in...";

                try {

                    await auth.setPersistence(
                        firebase.auth.Auth.Persistence.LOCAL
                    );

                    await auth.signInWithEmailAndPassword(

                        el("loginEmail").value.trim(),

                        el("loginPassword").value

                    );

                    el("loginPassword").value = "";

                } catch (error) {

                    el("loginStatus").textContent =
                        "Login failed: " + error.code;

                } finally {

                    el("loginButton").disabled = false;

                }

            }

        );

        auth.onAuthStateChanged(loadData);

    } catch (error) {

        el("loginStatus").textContent =
            "Firebase connection failed. Check internet and configuration.";

        console.error(error);

    }

});

// Logout

async function logoutKhata() {

    if (!saving && auth) {

        try {

            await auth.signOut();

            closeEntryModal();

            closeEditCustomerModal();

        } catch (error) {

            alert("Logout failed: " + error.message);

        }

    }

}

// Automatic Cloud Data Saving

async function saveData() {

    if (!ledgerRef || saving) {

        customers = clone(committed);

        renderAll();

        return false;

    }

    const next = clone(customers);

    const expected = revision;

    const ref = ledgerRef;

    const token = session;

    saving = true;

    el("khataApp").inert = true;

    status("Saving to cloud...");

    try {

        if (!validLedger(next)) {

            throw new Error("Invalid data");

        }

        // Prevent exceeding Firestore document size limit

        const dataSize = new TextEncoder()
            .encode(JSON.stringify(next)).length;

        if (dataSize > 700000) {

            throw new Error(
                "Ledger too large — contact developer for database migration"
            );

        }

        // Protect data from accidental concurrent overwrites

        await db.runTransaction(async tx => {

            const snap = await tx.get(ref);

            const serverRevision = snap.exists
                ? snap.data().revision
                : 0;

            if (serverRevision !== expected) {

                throw new Error(
                    "Data changed on another device. Refresh before retrying."
                );

            }

            tx.set(ref, {

                customers: next,

                revision: expected + 1,

                updatedAt:
                    firebase.firestore.FieldValue.serverTimestamp()

            });

        });

        if (token !== session) return false;

        revision = expected + 1;

        committed = clone(next);

        status("Saved to cloud ✓");

        return true;

    } catch (error) {

        if (token === session) {

            customers = clone(committed);

            renderAll();

            status("Not saved — refresh before retrying");

            alert(
                "Cloud save confirm nahi hui: " +
                error.message +
                "\nRefresh karke record check karein."
            );

        }

        return false;

    } finally {

        saving = false;

        el("khataApp").inert = false;

    }

}

// Normalize Text

function normalizeText(str) {

    return (str || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");

}

// Normalize Phone

function normalizePhone(phone) {

    return (phone || "").replace(/\D/g, "");

}

// Find Existing Customer

function findExistingCustomer(
    name,
    phone,
    excludeCustId = null
) {

    const normName = normalizeText(name);

    const normPhone = normalizePhone(phone);

    return customers.find(c => {

        if (excludeCustId && c.id === excludeCustId) {

            return false;

        }

        const sameName = normName &&
            normalizeText(c.name) === normName;

        const samePhone = normPhone &&
            normPhone.length >= 7 &&
            normalizePhone(c.phone) === normPhone;

        return sameName || samePhone;

    });

}

// Edit Customer Modal

function openEditCustomerModal() {

    if (!selectedCustomerId) return;

    const cust = customers.find(
        c => c.id === selectedCustomerId
    );

    if (!cust) return;

    el("editCustNameInput").value = cust.name || "";

    el("editCustPhoneInput").value = cust.phone || "";

    el("editCustCityInput").value = cust.city || "";

    el("editCustomerModal").classList.remove("hidden");

}

// Close Edit Customer Modal

function closeEditCustomerModal() {

    el("editCustomerModal").classList.add("hidden");

}

// Save Customer Edit

async function handleSaveCustomerEdit(e) {

    e.preventDefault();

    if (saving || !ledgerRef || !selectedCustomerId) return;

    const cust = customers.find(
        c => c.id === selectedCustomerId
    );

    if (!cust) return;

    const newName = el("editCustNameInput").value.trim();

    const newPhone = el("editCustPhoneInput").value.trim();

    const newCity = el("editCustCityInput").value.trim();

    if (!newName) {

        alert("Customer ka naam likhna zaroori hai.");

        return;

    }

    const duplicate = findExistingCustomer(

        newName,

        newPhone,

        cust.id

    );

    if (duplicate) {

        alert(
            `"${duplicate.name}" ke naam ya number se pehle se ek khata maujood hai.`
        );

        return;

    }

    cust.name = newName;

    cust.phone = newPhone;

    cust.city = newCity;

    if (!(await saveData())) return;

    closeEditCustomerModal();

    renderAll();

}

// Open New Entry Modal

function openEntryModal(
    category = "GARI",
    prefillCustomer = null
) {

    editingTxId = null;

    el("entryForm").reset();

    el("custNameInput").disabled = false;

    el("entryCategory").value = category;

    const today = new Date();

    const localDate = new Date(
        today.getTime() -
        today.getTimezoneOffset() * 60000
    );

    el("entryDate").value =
        localDate.toISOString().split("T")[0];

    el("matchNotice").classList.add("hidden");

    el("saveEntryBtn").textContent =
        "Save Entry Permanently";

    updateDatalist();

    toggleGariFields();

    if (prefillCustomer) {

        el("custNameInput").value =
            prefillCustomer.name;

        el("custPhoneInput").value =
            prefillCustomer.phone || "";

        el("custCityInput").value =
            prefillCustomer.city || "";

        el("matchNotice").classList.remove("hidden");

    }

    el("entryModal").classList.remove("hidden");

}

// Edit Existing Entry

function openEditEntryModal(txId) {

    const cust = customers.find(
        c => c.id === selectedCustomerId
    );

    if (!cust) return;

    const tx = cust.transactions.find(
        t => t.id === txId
    );

    if (!tx) return;

    editingTxId = txId;

    el("entryForm").reset();

    el("entryCategory").value = tx.category;

    el("entryDate").value = tx.date;

    el("custNameInput").value = cust.name;

    el("custNameInput").disabled = true;

    el("custPhoneInput").value = cust.phone || "";

    el("custCityInput").value = cust.city || "";

    el("matchNotice").classList.add("hidden");

    el("gariNameInput").value = tx.gariName || "";

    el("biltyNoInput").value = tx.biltyNo || "";

    el("bagsQtyInput").value = tx.bagsQty || "";

    el("kirayaNoteInput").value = tx.kirayaNote || "";

    el("debitAmountInput").value = tx.debit || "";

    el("creditAmountInput").value = tx.credit || "";

    el("entryNoteInput").value = tx.note || "";

    toggleGariFields();

    el("modalTitle").textContent =
        "✎ Edit Khata Entry";

    el("saveEntryBtn").textContent = "Update Entry";

    el("entryModal").classList.remove("hidden");

}

// Open Entry For Current Customer

function openEntryModalForCurrent(category) {

    const cust = customers.find(
        c => c.id === selectedCustomerId
    );

    if (cust) {

        openEntryModal(category, cust);

    }

}

// Close Entry Modal

function closeEntryModal() {

    editingTxId = null;

    el("custNameInput").disabled = false;

    el("entryModal").classList.add("hidden");

}

// Toggle Gari Fields

function toggleGariFields() {

    const cat = el("entryCategory").value;

    const gariBox = el("gariFieldsBox");

    const modalTitle = el("modalTitle");

    if (cat === "GARI") {

        gariBox.classList.remove("hidden");

        if (!editingTxId) {

            modalTitle.textContent =
                "🚚 New Gari Khata Entry";

        }

    } else {

        gariBox.classList.add("hidden");

        if (!editingTxId) {

            modalTitle.textContent =
                "📒 New Udhar / Wasooli Entry";

        }

    }

}

// Update Customer Suggestions

function updateDatalist() {

    const datalist = el("existingCustomersList");

    datalist.innerHTML = customers

        .map(c =>

            `<option value="${escapeHtml(c.name)}">

                ${escapeHtml(c.phone ? c.phone + " - " : "")}

                ${escapeHtml(c.city || "")}

            </option>`

        )

        .join("");

}

// Automatically Fill Customer Information

function autoFillCustomerInfo() {

    if (editingTxId) return;

    const nameVal = el("custNameInput").value;

    const phoneVal = el("custPhoneInput").value;

    const match = findExistingCustomer(
        nameVal,
        phoneVal
    );

    const notice = el("matchNotice");

    if (match) {

        notice.classList.remove("hidden");

        if (!el("custPhoneInput").value && match.phone) {

            el("custPhoneInput").value = match.phone;

        }

        if (!el("custCityInput").value && match.city) {

            el("custCityInput").value = match.city;

        }

    } else {

        notice.classList.add("hidden");

    }

}

// Save New Or Updated Entry

async function handleSaveEntry(e) {

    e.preventDefault();

    if (saving || !ledgerRef) return;

    const category = el("entryCategory").value;

    const date = el("entryDate").value;

    const name = el("custNameInput").value.trim();

    const phone = el("custPhoneInput").value.trim();

    const city = el("custCityInput").value.trim();

    const gariName = el("gariNameInput").value.trim();

    const biltyNo = el("biltyNoInput").value.trim();

    const bagsQty = category === "GARI"
        ? Number(el("bagsQtyInput").value) || 0
        : 0;

    const kirayaNote = el("kirayaNoteInput").value.trim();

    const debit = Number(el("debitAmountInput").value) || 0;

    const credit = Number(el("creditAmountInput").value) || 0;

    const note = el("entryNoteInput").value.trim();

    if (!name) {

        alert("Customer ka naam likhna zaroori hai.");

        return;

    }

    if (category === "GARI" && !gariName) {

        alert(
            "Gari Khata ke liye Gari / Transport ka naam likhein."
        );

        return;

    }

    if ([debit, credit, bagsQty].some(
        value => !Number.isFinite(value) || value < 0
    )) {

        alert("Amount aur quantity valid honi chahiye.");

        return;

    }

    if (debit === 0 && credit === 0 && bagsQty === 0) {

        alert(
            "Kam az kam Maal/Udhar amount, Wasooli, ya Bags quantity darj karein."
        );

        return;

    }

    // Edit Existing Transaction

    if (editingTxId) {

        const cust = customers.find(
            c => c.id === selectedCustomerId
        );

        if (!cust) return;

        const txIndex = cust.transactions.findIndex(
            t => t.id === editingTxId
        );

        if (txIndex === -1) return;

        if (phone) cust.phone = phone;

        if (city) cust.city = city;

        cust.transactions[txIndex] = {

            ...cust.transactions[txIndex],

            category,

            date,

            gariName: category === "GARI" ? gariName : "",

            biltyNo: category === "GARI" ? biltyNo : "",

            bagsQty,

            kirayaNote: category === "GARI" ? kirayaNote : "",

            debit,

            credit,

            note

        };

        if (!(await saveData())) return;

        closeEntryModal();

        renderAll();

        return;

    }

    // Create New Transaction

    const newTransaction = {

        id: "tx_" + crypto.randomUUID(),

        category,

        date,

        gariName: category === "GARI" ? gariName : "",

        biltyNo: category === "GARI" ? biltyNo : "",

        bagsQty,

        kirayaNote: category === "GARI" ? kirayaNote : "",

        debit,

        credit,

        note

    };

    let targetCustomer = findExistingCustomer(
        name,
        phone
    );

    if (targetCustomer) {

        if (phone && !targetCustomer.phone) {

            targetCustomer.phone = phone;

        }

        if (city && !targetCustomer.city) {

            targetCustomer.city = city;

        }

        targetCustomer.transactions.push(newTransaction);

    } else {

        targetCustomer = {

            id: "cust_" + crypto.randomUUID(),

            name,

            phone,

            city,

            transactions: [newTransaction]

        };

        customers.unshift(targetCustomer);

    }

    if (!(await saveData())) return;

    selectedCustomerId = targetCustomer.id;

    closeEntryModal();

    renderAll();

}

// Calculate Customer Statistics

function getCustomerStats(cust) {

    let gariTotal = 0;

    let totalDebit = 0;

    let totalCredit = 0;

    let hasGari = false;

    cust.transactions.forEach(tx => {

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

        hasGari

    };

}

// Format Pakistani Rupees

function formatRs(num) {

    return "Rs. " +
        Number(num || 0).toLocaleString("en-PK");

}

// Customer Filters

function setFilter(filter, btnEl) {

    currentFilter = filter;

    document.querySelectorAll(".tab-btn")
        .forEach(b => b.classList.remove("active"));

    btnEl.classList.add("active");

    renderCustomerList();

}

// Render Complete Software

function renderAll() {

    renderDashboardSummary();

    renderCustomerList();

    renderCustomerDetail();

}

// Dashboard Summary

function renderDashboardSummary() {

    let totalGari = 0;

    let totalGiven = 0;

    let totalReceived = 0;

    customers.forEach(c => {

        const st = getCustomerStats(c);

        totalGari += st.gariTotal;

        totalGiven += st.totalDebit;

        totalReceived += st.totalCredit;

    });

    el("totalCustomers").textContent = customers.length;

    el("totalGariAmount").textContent = formatRs(totalGari);

    el("totalGiven").textContent = formatRs(totalGiven);

    el("totalReceived").textContent = formatRs(totalReceived);

    el("netBalance").textContent =
        formatRs(totalGiven - totalReceived);

}

// Render Customer List

function renderCustomerList() {

    const listEl = el("customerList");

    const query = normalizeText(
        el("searchInput").value
    );

    const filtered = customers.filter(c => {

        const st = getCustomerStats(c);

        if (currentFilter === "GARI" && !st.hasGari) {

            return false;

        }

        if (currentFilter === "BAQAYA" && st.balance <= 0) {

            return false;

        }

        if (!query) return true;

        const hay = normalizeText(
            `${c.name} ${c.phone} ${c.city}`
        );

        return hay.includes(query);

    });

    if (filtered.length === 0) {

        listEl.innerHTML = `
            <p style="
                text-align:center;
                color:#64748b;
                padding:24px;
                font-size:13px;
            ">
                Koi customer record nahi mila.
            </p>
        `;

        return;

    }

    listEl.innerHTML = filtered.map(c => {

        const st = getCustomerStats(c);

        const isActive =
            c.id === selectedCustomerId ? "active" : "";

        const balColor =
            st.balance > 0
                ? "text-red"
                : st.balance < 0
                    ? "text-green"
                    : "";

        return `

            <div class="cust-item ${isActive}"
                onclick="selectCustomer('${c.id}')">

                <div class="cust-info">

                    <h4>

                        ${escapeHtml(c.name)}

                        ${st.hasGari
                            ? '<span class="badge badge-navy">GARI</span>'
                            : ""}

                    </h4>

                    <p>

                        ${escapeHtml(c.phone || "No Phone")}

                        ${escapeHtml(c.city ? "• " + c.city : "")}

                    </p>

                </div>

                <div class="cust-bal">

                    <strong class="${balColor}">
                        ${formatRs(st.balance)}
                    </strong>

                    <span>

                        ${st.balance > 0
                            ? "Baqaya"
                            : st.balance < 0
                                ? "Advance"
                                : "Clear"}

                    </span>

                </div>

            </div>

        `;

    }).join("");

}

// Select Customer

function selectCustomer(id) {

    selectedCustomerId = id;

    renderCustomerList();

    renderCustomerDetail();

}

// Render Customer Ledger

function renderCustomerDetail() {

    const emptyEl = el("emptyState");

    const detailEl = el("customerDetailView");

    const cust = customers.find(
        c => c.id === selectedCustomerId
    );

    if (!cust) {

        emptyEl.classList.remove("hidden");

        detailEl.classList.add("hidden");

        return;

    }

    emptyEl.classList.add("hidden");

    detailEl.classList.remove("hidden");

    const st = getCustomerStats(cust);

    el("detailName").textContent = cust.name;

    el("detailMeta").textContent =
        `${cust.phone || "Phone nahi likha"} • ${cust.city || "City nahi likhi"}`;

    const badge = el("detailGariBadge");

    if (st.hasGari) {

        badge.classList.remove("hidden");

    } else {

        badge.classList.add("hidden");

    }

    el("custGariTotal").textContent =
        formatRs(st.gariTotal);

    el("custGivenTotal").textContent =
        formatRs(st.totalDebit);

    el("custReceivedTotal").textContent =
        formatRs(st.totalCredit);

    el("custNetBalance").textContent =
        formatRs(st.balance);

    // Sort Transactions By Date

    const sortedTxs = [...cust.transactions].sort(
        (a, b) => a.date.localeCompare(b.date)
    );

    let runningBalance = 0;

    const tbody = el("ledgerTableBody");

    tbody.innerHTML = sortedTxs.map(tx => {

        runningBalance +=
            (Number(tx.debit) || 0) -
            (Number(tx.credit) || 0);

        let detailsHtml = "";

        if (tx.category === "GARI") {

            detailsHtml +=
                `<strong>🚚 ${escapeHtml(tx.gariName)}</strong>`;

            if (tx.biltyNo) {

                detailsHtml +=
                    ` (Bilty: ${escapeHtml(tx.biltyNo)})`;

            }

            if (tx.kirayaNote) {

                detailsHtml +=
                    `<br><small>${escapeHtml(tx.kirayaNote)}</small>`;

            }

        }

        if (tx.note) {

            detailsHtml +=
                `${detailsHtml ? "<br>" : ""}
                <span style="color:#475569">
                    ${escapeHtml(tx.note)}
                </span>`;

        }

        return `

            <tr>

                <td>${escapeHtml(tx.date)}</td>

                <td>

                    <span class="badge ${
                        tx.category === "GARI"
                            ? "badge-navy"
                            : "badge-orange"
                    }">

                        ${tx.category === "GARI"
                            ? "GARI"
                            : "UDHAR"}

                    </span>

                </td>

                <td>${detailsHtml || "-"}</td>

                <td>
                    ${tx.bagsQty
                        ? Number(tx.bagsQty) + " Bags"
                        : "-"}
                </td>

                <td class="text-orange">

                    <strong>
                        ${tx.debit ? formatRs(tx.debit) : "-"}
                    </strong>

                </td>

                <td class="text-green">

                    <strong>
                        ${tx.credit ? formatRs(tx.credit) : "-"}
                    </strong>

                </td>

                <td>

                    <strong>
                        ${formatRs(runningBalance)}
                    </strong>

                </td>

                <td class="no-print"
                    style="white-space:nowrap;">

                    <button class="del-row-btn"
                        style="color:#073b7a;margin-right:8px;"
                        title="Edit Entry"
                        onclick="openEditEntryModal('${tx.id}')">

                        ✎ Edit

                    </button>

                    <button class="del-row-btn"
                        title="Delete Entry"
                        onclick="deleteTransaction('${tx.id}')">

                        ✕

                    </button>

                </td>

            </tr>

        `;

    }).join("");

}

// Delete Transaction

async function deleteTransaction(txId) {

    if (saving || !ledgerRef) return;

    const cust = customers.find(
        c => c.id === selectedCustomerId
    );

    if (!cust) return;

    if (!confirm(
        "Kya aap waqai is entry ko delete karna chahte hain?"
    )) return;

    cust.transactions = cust.transactions.filter(
        t => t.id !== txId
    );

    if (!(await saveData())) return;

    renderAll();

}

// Delete Complete Customer Khata

async function deleteCurrentCustomer() {

    if (saving || !ledgerRef) return;

    const cust = customers.find(
        c => c.id === selectedCustomerId
    );

    if (!cust) return;

    if (!confirm(
        `Kya aap "${cust.name}" ka poora khata hamesha ke liye delete karna chahte hain?`
    )) return;

    customers = customers.filter(
        c => c.id !== selectedCustomerId
    );

    selectedCustomerId = null;

    if (!(await saveData())) return;

    renderAll();

}

// WhatsApp Khata Summary

function shareWhatsApp() {

    const cust = customers.find(
        c => c.id === selectedCustomerId
    );

    if (!cust) return;

    const st = getCustomerStats(cust);

    const msg =

        `*Abid School Bags — Khata Statement*\n` +

        `Customer: *${cust.name}*\n` +

        `Total Maal / Udhar: ${formatRs(st.totalDebit)}\n` +

        `Total Wasooli: ${formatRs(st.totalCredit)}\n` +

        `*Net Baqaya: ${formatRs(st.balance)}*\n\n` +

        `Shukriya!`;

    const phone = normalizePhone(cust.phone);

    const formattedPhone = phone.startsWith("0")
        ? "92" + phone.slice(1)
        : phone;

    const url = formattedPhone

        ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(msg)}`

        : `https://wa.me/?text=${encodeURIComponent(msg)}`;

    window.open(url, "_blank", "noopener,noreferrer");

}

// Manual Backup Option

function exportBackup() {

    if (!ledgerRef || saving) return;

    const blob = new Blob(

        [JSON.stringify(customers, null, 2)],

        { type: "application/json" }

    );

    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");

    const today = new Date()
        .toISOString()
        .split("T")[0];

    a.href = url;

    a.download =
        `Abid-School-Bags-Khata-Backup-${today}.json`;

    a.click();

    URL.revokeObjectURL(url);

}

// Restore Old JSON Backup To Firebase

function importBackup(event) {

    if (saving || !ledgerRef) return;

    const file = event.target.files[0];

    if (!file) return;

    const restoreSession = session;

    const reader = new FileReader();

    reader.onload = async function(e) {

        if (restoreSession !== session || saving || !ledgerRef) {
            return;
        }

        try {

            const imported = JSON.parse(e.target.result);

            if (!validLedger(imported)) {

                throw new Error("Invalid backup file");

            }

            if (confirm(

                "Restore se mojooda cloud khata replace ho jayega. " +

                "Kya aap confirm karte hain?"

            )) {

                customers = imported;

                selectedCustomerId = null;

                if (!(await saveData())) return;

                renderAll();

                alert(
                    "Data kamyabi se Firebase Cloud mein restore ho gaya!"
                );

            }

        } catch (error) {

            alert(
                "Ghalat backup file! Sirf valid .json backup file select karein."
            );

        }

    };

    reader.readAsText(file);

    event.target.value = "";

}

// Print Invoice Function

function printInvoice() {

    const sizeEl = el("printSize");

    const size = sizeEl ? sizeEl.value : "a4";

    document.body.classList.remove(

        "print-a4",

        "print-80mm",

        "print-58mm"

    );

    document.body.classList.add("print-" + size);

    window.print();

}

// Reset Print Size After Printing

window.addEventListener("afterprint", function() {

    document.body.classList.remove(

        "print-a4",

        "print-80mm",

        "print-58mm"

    );

});