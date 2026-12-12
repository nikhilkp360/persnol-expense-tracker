(() => {
  const CATEGORY_META = {
    Food: { color: "#10B981", bg: "#ECFDF5", short: "FD" },
    Travel: { color: "#0EA5E9", bg: "#F0F9FF", short: "TR" },
    Shopping: { color: "#6366F1", bg: "#EEF2FF", short: "SH" },
    Bills: { color: "#F59E0B", bg: "#FFFBEB", short: "BL" },
    Education: { color: "#8B5CF6", bg: "#F5F3FF", short: "ED" },
    Salary: { color: "#059669", bg: "#ECFDF5", short: "SL" },
    Other: { color: "#64748B", bg: "#F1F5F9", short: "OT" },
  };

  const state = {
    transactions: [],
    summary: {
      total_income: 0,
      total_expenses: 0,
      current_balance: 0,
      transaction_count: 0,
      expense_by_category: [],
    },
    filters: {
      type: "all",
      category: "all",
      search: "",
    },
    activeCategory: null,
  };

  const els = {
    currentBalanceValue: document.getElementById("currentBalanceValue"),
    balanceStatusText: document.getElementById("balanceStatusText"),
    totalIncomeValue: document.getElementById("totalIncomeValue"),
    totalExpensesValue: document.getElementById("totalExpensesValue"),
    expenseRatioText: document.getElementById("expenseRatioText"),
    headerTxCount: document.getElementById("headerTxCount"),
    headerTxLabel: document.getElementById("headerTxLabel"),
    form: document.getElementById("transactionForm"),
    typeInput: document.getElementById("transactionType"),
    typeButtons: document.querySelectorAll(".type-btn"),
    titleInput: document.getElementById("titleInput"),
    amountInput: document.getElementById("amountInput"),
    dateInput: document.getElementById("dateInput"),
    categorySelect: document.getElementById("categorySelect"),
    formAlert: document.getElementById("formAlert"),
    submitBtn: document.getElementById("submitTransactionBtn"),
    chartContent: document.getElementById("chartContent"),
    chartEmptyState: document.getElementById("chartEmptyState"),
    chartCategoryCount: document.getElementById("chartCategoryCount"),
    donutSvg: document.getElementById("expenseDonutSvg"),
    donutCenterLabel: document.getElementById("donutCenterLabel"),
    donutCenterValue: document.getElementById("donutCenterValue"),
    categoryLegend: document.getElementById("categoryLegend"),
    tableWrap: document.getElementById("tableWrap"),
    tableBody: document.getElementById("transactionsTableBody"),
    historyEmptyState: document.getElementById("historyEmptyState"),
    filterEmptyState: document.getElementById("filterEmptyState"),
    filterPills: document.querySelectorAll(".filter-pill"),
    filterCategorySelect: document.getElementById("filterCategorySelect"),
    searchInput: document.getElementById("searchInput"),
    resetFiltersBtn: document.getElementById("resetFiltersBtn"),
    toastContainer: document.getElementById("toastContainer"),
  };

  function formatCurrency(amount) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  }

  function formatDate(isoDate) {
    const parts = isoDate.split("-");
    if (parts.length !== 3) return isoDate;
    const dateObj = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(dateObj);
  }

  function getCategoryMeta(category) {
    return CATEGORY_META[category] || CATEGORY_META.Other;
  }

  function showToast(message, isError = false) {
    const toast = document.createElement("div");
    toast.className = isError ? "toast is-error" : "toast";

    const dot = document.createElement("span");
    dot.className = "toast-dot";
    const text = document.createElement("span");
    text.textContent = message;

    toast.appendChild(dot);
    toast.appendChild(text);
    els.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 3200);
  }

  function showFormError(message) {
    if (!message) {
      els.formAlert.hidden = true;
      els.formAlert.textContent = "";
      return;
    }
    els.formAlert.textContent = message;
    els.formAlert.hidden = false;
  }

  function renderSummary() {
    const { total_income, total_expenses, current_balance, transaction_count } = state.summary;

    els.currentBalanceValue.textContent = formatCurrency(current_balance);
    els.currentBalanceValue.classList.toggle("is-negative", current_balance < 0);

    if (transaction_count === 0) {
      els.balanceStatusText.textContent = "Ready for your first transaction";
      els.balanceStatusText.classList.remove("is-negative");
    } else if (current_balance >= 0) {
      els.balanceStatusText.textContent = "Healthy positive cash flow";
      els.balanceStatusText.classList.remove("is-negative");
    } else {
      els.balanceStatusText.textContent = "Expenses exceed income";
      els.balanceStatusText.classList.add("is-negative");
    }

    els.totalIncomeValue.textContent = formatCurrency(total_income);
    els.totalExpensesValue.textContent = formatCurrency(total_expenses);

    if (total_income > 0) {
      const ratio = Math.round((total_expenses / total_income) * 100);
      els.expenseRatioText.textContent = `${ratio}% of recorded income spent`;
    } else {
      els.expenseRatioText.textContent = "Total recorded outflows";
    }

    els.headerTxCount.textContent = String(transaction_count);
    els.headerTxLabel.textContent = transaction_count === 1 ? "transaction" : "transactions";
  }

  function setChartHighlight(categoryName) {
    state.activeCategory = categoryName;

    const segments = els.donutSvg.querySelectorAll(".donut-segment");
    segments.forEach((seg) => {
      const segCat = seg.dataset.category;
      const isMatch = !categoryName || segCat === categoryName;
      seg.style.opacity = isMatch ? "1" : "0.35";
      seg.classList.toggle("is-active", Boolean(categoryName && segCat === categoryName));
    });

    const legendItems = els.categoryLegend.querySelectorAll(".legend-item");
    legendItems.forEach((item) => {
      item.classList.toggle("is-active", Boolean(categoryName && item.dataset.category === categoryName));
    });

    if (categoryName) {
      const item = state.summary.expense_by_category.find((c) => c.category === categoryName);
      if (item) {
        els.donutCenterLabel.textContent = item.category;
        els.donutCenterValue.textContent = formatCurrency(item.total);
        return;
      }
    }

    els.donutCenterLabel.textContent = "Total Spent";
    els.donutCenterValue.textContent = formatCurrency(state.summary.total_expenses);
  }

  function renderChart() {
    const categories = state.summary.expense_by_category || [];
    const totalExpenses = state.summary.total_expenses || 0;

    els.chartCategoryCount.textContent =
      categories.length === 1 ? "1 category" : `${categories.length} categories`;

    if (categories.length === 0 || totalExpenses <= 0) {
      els.chartContent.hidden = true;
      els.chartEmptyState.hidden = false;
      els.donutSvg.innerHTML = "";
      els.categoryLegend.innerHTML = "";
      return;
    }

    els.chartContent.hidden = false;
    els.chartEmptyState.hidden = true;
    els.donutCenterLabel.textContent = "Total Spent";
    els.donutCenterValue.textContent = formatCurrency(totalExpenses);

    const svgNS = "http://www.w3.org/2000/svg";
    const radius = 78;
    const circumference = 2 * Math.PI * radius;

    els.donutSvg.innerHTML = "";

    const track = document.createElementNS(svgNS, "circle");
    track.setAttribute("cx", "110");
    track.setAttribute("cy", "110");
    track.setAttribute("r", String(radius));
    track.setAttribute("fill", "none");
    track.setAttribute("stroke", "#F1F5F9");
    track.setAttribute("stroke-width", "24");
    els.donutSvg.appendChild(track);

    let offset = 0;
    const gap = categories.length > 1 ? 4 : 0;

    categories.forEach((item) => {
      const meta = getCategoryMeta(item.category);
      const sliceLength = Math.max(0, (item.total / totalExpenses) * circumference - gap);

      const segment = document.createElementNS(svgNS, "circle");
      segment.setAttribute("cx", "110");
      segment.setAttribute("cy", "110");
      segment.setAttribute("r", String(radius));
      segment.setAttribute("fill", "none");
      segment.setAttribute("stroke", meta.color);
      segment.setAttribute("stroke-width", "24");
      segment.setAttribute("stroke-linecap", "butt");
      segment.setAttribute("stroke-dasharray", `${sliceLength} ${circumference}`);
      segment.setAttribute("stroke-dashoffset", String(-offset));
      segment.setAttribute("class", "donut-segment");
      segment.dataset.category = item.category;

      segment.addEventListener("mouseenter", () => setChartHighlight(item.category));
      segment.addEventListener("mouseleave", () => setChartHighlight(null));

      els.donutSvg.appendChild(segment);
      offset += (item.total / totalExpenses) * circumference;
    });

    els.categoryLegend.innerHTML = "";
    categories.forEach((item) => {
      const meta = getCategoryMeta(item.category);
      const li = document.createElement("li");
      li.className = "legend-item";
      li.dataset.category = item.category;

      li.innerHTML = `
        <div class="legend-top">
          <span class="legend-name">
            <span class="legend-dot" style="background-color: ${meta.color};"></span>
            <span></span>
          </span>
          <span class="legend-meta">
            <span class="legend-amount"></span>
            <span class="legend-pct"></span>
          </span>
        </div>
        <div class="legend-bar-track">
          <div class="legend-bar-fill" style="width: ${Math.min(100, item.percentage)}%; background-color: ${meta.color};"></div>
        </div>
      `;

      li.querySelector(".legend-name span:last-child").textContent = item.category;
      li.querySelector(".legend-amount").textContent = formatCurrency(item.total);
      li.querySelector(".legend-pct").textContent = `${item.percentage.toFixed(1)}%`;

      li.addEventListener("mouseenter", () => setChartHighlight(item.category));
      li.addEventListener("mouseleave", () => setChartHighlight(null));

      els.categoryLegend.appendChild(li);
    });
  }

  function getFilteredTransactions() {
    const search = state.filters.search.trim().toLowerCase();
    return state.transactions.filter((tx) => {
      if (state.filters.type !== "all" && tx.transaction_type !== state.filters.type) {
        return false;
      }
      if (state.filters.category !== "all" && tx.category !== state.filters.category) {
        return false;
      }
      if (search) {
        const hay = `${tx.title} ${tx.category}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
  }

  function renderTransactions() {
    const allCount = state.transactions.length;
    const filtered = getFilteredTransactions();

    els.tableBody.innerHTML = "";

    if (allCount === 0) {
      els.tableWrap.hidden = true;
      els.historyEmptyState.hidden = false;
      els.filterEmptyState.hidden = true;
      return;
    }

    if (filtered.length === 0) {
      els.tableWrap.hidden = true;
      els.historyEmptyState.hidden = true;
      els.filterEmptyState.hidden = false;
      return;
    }

    els.tableWrap.hidden = false;
    els.historyEmptyState.hidden = true;
    els.filterEmptyState.hidden = true;

    filtered.forEach((tx) => {
      const meta = getCategoryMeta(tx.category);
      const tr = document.createElement("tr");
      tr.dataset.id = String(tx.id);

      const isIncome = tx.transaction_type === "income";
      const amountPrefix = isIncome ? "+" : "-";

      tr.innerHTML = `
        <td>
          <div class="tx-title-cell">
            <span class="tx-cat-icon" style="background-color: ${meta.bg}; color: ${meta.color};">${meta.short}</span>
            <span class="tx-title-text"></span>
          </div>
        </td>
        <td>
          <span class="category-badge">
            <span class="category-badge-dot" style="background-color: ${meta.color};"></span>
            <span></span>
          </span>
        </td>
        <td class="date-text"></td>
        <td>
          <span class="type-badge ${isIncome ? "type-badge-income" : "type-badge-expense"}"></span>
        </td>
        <td class="text-right amount-cell ${isIncome ? "amount-income" : "amount-expense"}"></td>
        <td class="text-right">
          <button type="button" class="btn-delete" aria-label="Delete transaction" title="Delete transaction">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6" />
              <path d="M14 11v6" />
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            </svg>
          </button>
        </td>
      `;

      tr.querySelector(".tx-title-text").textContent = tx.title;
      tr.querySelector(".category-badge span:last-child").textContent = tx.category;
      tr.querySelector(".date-text").textContent = formatDate(tx.transaction_date);
      tr.querySelector(".type-badge").textContent = tx.transaction_type;
      tr.querySelector(".amount-cell").textContent = `${amountPrefix}${formatCurrency(tx.amount)}`;

      const deleteBtn = tr.querySelector(".btn-delete");
      deleteBtn.addEventListener("click", () => handleDeleteTransaction(tx.id, deleteBtn));

      els.tableBody.appendChild(tr);
    });
  }

  function renderAll() {
    renderSummary();
    renderChart();
    renderTransactions();
  }

  async function handleCreateTransaction(event) {
    event.preventDefault();
    showFormError("");

    const title = els.titleInput.value.trim();
    const amount = Number.parseFloat(els.amountInput.value);
    const transactionType = els.typeInput.value;
    const category = els.categorySelect.value;
    const transactionDate = els.dateInput.value;

    if (!title) {
      showFormError("Please enter a description for the transaction.");
      els.titleInput.focus();
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      showFormError("Please enter an amount greater than 0.");
      els.amountInput.focus();
      return;
    }

    els.submitBtn.disabled = true;

    try {
      const response = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          amount,
          transaction_type: transactionType,
          category,
          transaction_date: transactionDate,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        showFormError(data.error || "Could not save transaction.");
        return;
      }

      state.transactions.unshift(data.transaction);
      state.transactions.sort((a, b) => {
        if (a.transaction_date !== b.transaction_date) {
          return b.transaction_date.localeCompare(a.transaction_date);
        }
        return b.id - a.id;
      });
      state.summary = data.summary;

      els.titleInput.value = "";
      els.amountInput.value = "";
      renderAll();
      showToast(`${transactionType === "income" ? "Income" : "Expense"} added`);
    } catch (error) {
      showFormError("Network error while saving transaction. Please try again.");
    } finally {
      els.submitBtn.disabled = false;
    }
  }

  async function handleDeleteTransaction(transactionId, buttonEl) {
    buttonEl.disabled = true;
    try {
      const response = await fetch(`/api/transactions/${transactionId}`, {
        method: "DELETE",
      });
      const data = await response.json();
      if (!response.ok) {
        showToast(data.error || "Failed to delete transaction", true);
        buttonEl.disabled = false;
        return;
      }

      state.transactions = state.transactions.filter((tx) => tx.id !== transactionId);
      state.summary = data.summary;
      renderAll();
      showToast("Transaction deleted");
    } catch (error) {
      showToast("Network error while deleting transaction", true);
      buttonEl.disabled = false;
    }
  }

  function setTransactionType(type) {
    els.typeInput.value = type;
    els.typeButtons.forEach((btn) => {
      const active = btn.dataset.type === type;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    if (type === "income" && els.categorySelect.value === "Food") {
      els.categorySelect.value = "Salary";
    } else if (type === "expense" && els.categorySelect.value === "Salary") {
      els.categorySelect.value = "Food";
    }
  }

  function bindEvents() {
    els.typeButtons.forEach((btn) => {
      btn.addEventListener("click", () => setTransactionType(btn.dataset.type));
    });

    els.form.addEventListener("submit", handleCreateTransaction);

    els.filterPills.forEach((pill) => {
      pill.addEventListener("click", () => {
        state.filters.type = pill.dataset.filterType;
        els.filterPills.forEach((p) => p.classList.toggle("active", p === pill));
        renderTransactions();
      });
    });

    els.filterCategorySelect.addEventListener("change", () => {
      state.filters.category = els.filterCategorySelect.value;
      renderTransactions();
    });

    els.searchInput.addEventListener("input", () => {
      state.filters.search = els.searchInput.value;
      renderTransactions();
    });

    els.resetFiltersBtn.addEventListener("click", () => {
      state.filters = { type: "all", category: "all", search: "" };
      els.filterPills.forEach((p) => p.classList.toggle("active", p.dataset.filterType === "all"));
      els.filterCategorySelect.value = "all";
      els.searchInput.value = "";
      renderTransactions();
    });
  }

  function init() {
    const seedEl = document.getElementById("initialStateData");
    if (seedEl) {
      try {
        const parsed = JSON.parse(seedEl.textContent);
        state.transactions = parsed.transactions || [];
        state.summary = parsed.summary || state.summary;
      } catch (err) {
        console.error("Failed to parse initial state:", err);
      }
    }

    bindEvents();
    renderAll();
  }

  init();
})();
