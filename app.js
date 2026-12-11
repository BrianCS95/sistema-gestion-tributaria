/* ==========================================================================
   Sistema de Gestión Tributaria Inteligente
   Lógica interactiva: Dashboard, Tabla RCV/F200/F400, Flujos Make y Análisis IA
   ========================================================================== */

(() => {
  "use strict";

  // --------------------------------------------------------------------------
  // Utilidades de fechas y formato
  // --------------------------------------------------------------------------
  const todayLocal = () => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  };

  const toISODate = (dateObj) => {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };

  const addDaysISO = (daysOffset) => {
    const d = todayLocal();
    d.setDate(d.getDate() + daysOffset);
    return toISODate(d);
  };

  const daysUntil = (isoDate) => {
    if (!isoDate) return 0;
    const [y, m, d] = isoDate.split("-").map(Number);
    const target = new Date(y, m - 1, d);
    const diffMs = target.getTime() - todayLocal().getTime();
    return Math.round(diffMs / (1000 * 60 * 60 * 24));
  };

  const formatDateEs = (isoDate) => {
    if (!isoDate) return "-";
    const [y, m, d] = isoDate.split("-");
    return `${d}/${m}/${y}`;
  };

  const formatPeriodLabel = () => {
    const months = [
      "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
      "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
    ];
    const now = new Date();
    return `${months[now.getMonth()]} ${now.getFullYear()}`;
  };

  const escapeHtml = (str) =>
    String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");

  // --------------------------------------------------------------------------
  // Datos iniciales de demostración (contexto tributario Bolivia: NIT, RCV, F200, F400)
  // --------------------------------------------------------------------------
  const initialTaxpayers = [
    {
      id: 1,
      nit: "1028473010",
      name: "Comercializadora Andina S.R.L.",
      regime: "Régimen General - Comercio",
      dueDate: addDaysISO(-1),
      rcv: "Vencido",
      f200: "Pendiente",
      f400: "Pendiente",
      sales: 148500,
      purchases: 82000,
      notes: "Vencimiento superado sin envío de RCV ni formularios mensuales."
    },
    {
      id: 2,
      nit: "2491038012",
      name: "Constructora Horizonte Ltda.",
      regime: "Régimen General - Industria",
      dueDate: addDaysISO(2),
      rcv: "Observado",
      f200: "Pendiente",
      f400: "Presentado",
      sales: 210000,
      purchases: 154000,
      notes: "RCV presenta 2 facturas de compras observadas por NIT receptor."
    },
    {
      id: 3,
      nit: "3849102014",
      name: "Servicios Logísticos del Sur S.A.",
      regime: "Régimen General - Servicios",
      dueDate: addDaysISO(4),
      rcv: "Presentado",
      f200: "Presentado",
      f400: "Presentado",
      sales: 94000,
      purchases: 31000,
      notes: "Obligaciones del periodo validadas sin inconsistencias."
    },
    {
      id: 4,
      nit: "4192837015",
      name: "Farmacia Salud Total S.R.L.",
      regime: "Régimen General - Comercio",
      dueDate: addDaysISO(5),
      rcv: "Presentado",
      f200: "En Revisión",
      f400: "Pendiente",
      sales: 76300,
      purchases: 52100,
      notes: "Pendiente de conciliación de débito fiscal antes del envío del F-200."
    },
    {
      id: 5,
      nit: "5029381017",
      name: "Consultora TechNova Bolivia",
      regime: "Régimen General - Servicios",
      dueDate: addDaysISO(7),
      rcv: "Pendiente",
      f200: "Pendiente",
      f400: "Pendiente",
      sales: 45000,
      purchases: 11200,
      notes: "Aún en plazo; pendiente de cierre de libro de ventas."
    },
    {
      id: 6,
      nit: "6382910018",
      name: "Distribuidora Valle Verde S.R.L.",
      regime: "Régimen General - Comercio",
      dueDate: addDaysISO(8),
      rcv: "Presentado",
      f200: "Presentado",
      f400: "Presentado",
      sales: 132000,
      purchases: 98400,
      notes: "Declaraciones presentadas y pagadas oportunamente."
    },
    {
      id: 7,
      nit: "7182934011",
      name: "Ing. Carlos Mendoza Quispe",
      regime: "Profesional Independiente",
      dueDate: addDaysISO(1),
      rcv: "Pendiente",
      f200: "Pendiente",
      f400: "En Revisión",
      sales: 18500,
      purchases: 4200,
      notes: "Vencimiento mañana; requiere envío prioritario para evitar multas."
    },
    {
      id: 8,
      nit: "8940123019",
      name: "Alimentos del Altiplano S.A.",
      regime: "Régimen General - Industria",
      dueDate: addDaysISO(9),
      rcv: "Presentado",
      f200: "Presentado",
      f400: "Pendiente",
      sales: 186000,
      purchases: 119000,
      notes: "RCV e IVA declarados; falta generar boleta de pago F-400 IT."
    }
  ];

  // Estado global de la aplicación
  const state = {
    taxpayers: [...initialTaxpayers],
    nextId: initialTaxpayers.length + 1,
    aiHistory: [],
    lastReportText: "",
    lastAnalysisPayload: null,
    webhooks: {
      flow1: localStorage.getItem("sgt_webhook_flow1") || "",
      flow2: localStorage.getItem("sgt_webhook_flow2") || ""
    }
  };

  // Ciclos de estados al hacer clic en una píldora de la tabla
  const STATUS_CYCLES = {
    rcv: ["Presentado", "Pendiente", "Observado", "Vencido"],
    f200: ["Presentado", "Pendiente", "En Revisión", "Vencido"],
    f400: ["Presentado", "Pendiente", "En Revisión", "Vencido"]
  };

  // --------------------------------------------------------------------------
  // Cálculo de prioridad y score de riesgo tributario
  // --------------------------------------------------------------------------
  function evaluateTaxRisk(data) {
    const daysLeft =
      typeof data.daysLeft === "number" && !Number.isNaN(data.daysLeft)
        ? data.daysLeft
        : daysUntil(data.dueDate);

    const statuses = [data.rcv, data.f200, data.f400];
    const overdueCount = statuses.filter((s) => s === "Vencido").length;
    const pendingCount = statuses.filter(
      (s) => s === "Pendiente" || s === "Observado" || s === "En Revisión"
    ).length;
    const presentedCount = statuses.filter((s) => s === "Presentado").length;

    let score = 10;

    // Penalización por estados vencidos o pendientes
    score += overdueCount * 28;
    score += pendingCount * 14;
    if (data.rcv === "Observado") score += 14;

    // Penalización por cercanía al vencimiento cuando hay algo sin presentar
    if (presentedCount < 3) {
      if (daysLeft < 0) score += 32;
      else if (daysLeft <= 2) score += 24;
      else if (daysLeft <= 5) score += 12;
    }

    // Revisión de proporción compras/ventas (crédito fiscal elevado)
    const sales = Number(data.sales) || 0;
    const purchases = Number(data.purchases) || 0;
    const highCreditRatio = sales > 0 && purchases > sales * 0.95;
    if (highCreditRatio) score += 10;

    score = Math.max(5, Math.min(99, score));

    let priority = "BAJA";
    if (score >= 65 || overdueCount >= 1 || (daysLeft <= 2 && pendingCount >= 2)) {
      priority = "ALTA";
    } else if (score >= 35 || pendingCount >= 1) {
      priority = "MEDIA";
    }

    // Construcción de observaciones técnicas
    const observations = [];
    if (daysLeft < 0 && presentedCount < 3) {
      observations.push(
        `El plazo de vencimiento (${formatDateEs(data.dueDate)}) expiró hace ${Math.abs(daysLeft)} día(s) con obligaciones sin regularizar.`
      );
    } else if (daysLeft <= 2 && presentedCount < 3) {
      observations.push(
        `Vencimiento inminente en ${daysLeft === 0 ? "hoy" : `${daysLeft} día(s)`} (${formatDateEs(data.dueDate)}); alto riesgo de mora.`
      );
    } else {
      observations.push(
        `Fecha de vencimiento programada para el ${formatDateEs(data.dueDate)} (${daysLeft >= 0 ? `en ${daysLeft} días` : `hace ${Math.abs(daysLeft)} días`}).`
      );
    }

    if (data.rcv !== "Presentado") {
      observations.push(
        `El Registro de Compras y Ventas (RCV) figura como "${data.rcv}", lo que condiciona el arrastre automático hacia el Formulario 200.`
      );
    }
    if (data.f200 !== "Presentado" || data.f400 !== "Presentado") {
      observations.push(
        `Estado de declaraciones mensuales: F-200 IVA (${data.f200}) y F-400 IT (${data.f400}).`
      );
    }
    if (highCreditRatio) {
      observations.push(
        `Las compras con factura (Bs ${purchases.toLocaleString("es-BO")}) superan el 95% de las ventas (Bs ${sales.toLocaleString("es-BO")}); posible revisión de respaldo del crédito fiscal.`
      );
    } else if (sales > 0) {
      const estimatedIva = Math.max(0, Math.round((sales - purchases) * 0.13));
      const estimatedIt = Math.round(sales * 0.03);
      observations.push(
        `Estimación referencial del periodo: IVA neto aprox. Bs ${estimatedIva.toLocaleString("es-BO")} e IT (3%) aprox. Bs ${estimatedIt.toLocaleString("es-BO")}.`
      );
    }

    if (data.notes && data.notes.trim()) {
      observations.push(`Nota registrada: "${data.notes.trim()}".`);
    }

    // Construcción de recomendaciones accionables
    const recommendations = [];
    if (priority === "ALTA") {
      recommendations.push(
        "Priorizar el envío inmediato del RCV en el SIAT en Línea para habilitar la declaración jurada sin inconsistencias."
      );
      recommendations.push(
        daysLeft < 0
          ? "Calcular mantenimiento de valor, intereses y multa por Incumplimiento a Deberes Formales (IDF) antes de generar la boleta de pago."
          : "Generar y pagar los Formularios 200 (IVA) y 400 (IT) hoy mismo para evitar sanciones por presentación fuera de término."
      );
      recommendations.push(
        "Activar alerta inmediata al responsable contable y gerencia vía Escenario 1 de Make."
      );
    } else if (priority === "MEDIA") {
      recommendations.push(
        "Completar la revisión y conciliación de facturas pendientes en el RCV antes de las 48 horas previas al vencimiento."
      );
      recommendations.push(
        "Validar los saldos de crédito fiscal y emitir los Formularios 200 y 400 dentro de la ventana preventiva."
      );
      if (highCreditRatio) {
        recommendations.push(
          "Verificar medios fehacientes de pago y vinculación con la actividad gravada para compras de mayor cuantía."
        );
      }
    } else {
      recommendations.push(
        "Mantener el archivo digital de constancias de envío (RCV, F-200 y F-400) y respaldos de pago bancarizados."
      );
      recommendations.push(
        "Programar la verificación automática del siguiente periodo fiscal mediante Make sin acciones correctivas urgentes."
      );
    }

    return {
      priority,
      score,
      observations,
      recommendations
    };
  }

  function computeTaxpayerPriority(tp) {
    return evaluateTaxRisk({
      dueDate: tp.dueDate,
      rcv: tp.rcv,
      f200: tp.f200,
      f400: tp.f400,
      sales: tp.sales,
      purchases: tp.purchases
    }).priority;
  }

  // --------------------------------------------------------------------------
  // Referencias DOM
  // --------------------------------------------------------------------------
  const dom = {
    periodLabel: document.getElementById("currentPeriodLabel"),
    kpiTotal: document.getElementById("kpiTotalTaxpayers"),
    kpiPending: document.getElementById("kpiPendingObligations"),
    kpiRate: document.getElementById("kpiComplianceRate"),
    kpiBar: document.getElementById("kpiComplianceBar"),
    kpiHigh: document.getElementById("kpiHighPriority"),
    obligationBars: document.getElementById("obligationBars"),
    donutWrapper: document.getElementById("priorityDonutWrapper"),
    priorityLegend: document.getElementById("priorityLegend"),
    tableBody: document.getElementById("taxpayerTableBody"),
    emptyTable: document.getElementById("emptyTableState"),
    searchInput: document.getElementById("searchInput"),
    filterPriority: document.getElementById("filterPriority"),
    filterStatus: document.getElementById("filterStatus"),
    btnResetFilters: document.getElementById("btnResetFilters"),
    btnAddTaxpayer: document.getElementById("btnAddTaxpayer"),
    btnSimulateSync: document.getElementById("btnSimulateSync"),
    btnRunFlow1: document.getElementById("btnRunFlow1"),
    flow1Console: document.getElementById("flow1Console"),
    flow2Console: document.getElementById("flow2Console"),
    // Formulario IA
    aiForm: document.getElementById("aiAnalysisForm"),
    aiName: document.getElementById("aiName"),
    aiNit: document.getElementById("aiNit"),
    aiDueDate: document.getElementById("aiDueDate"),
    aiDaysLeft: document.getElementById("aiDaysLeft"),
    aiRcv: document.getElementById("aiRcv"),
    aiF200: document.getElementById("aiF200"),
    aiF400: document.getElementById("aiF400"),
    aiObligation: document.getElementById("aiObligation"),
    aiObligationHint: document.getElementById("aiObligationHint"),
    aiSales: document.getElementById("aiSales"),
    aiPurchases: document.getElementById("aiPurchases"),
    aiNotes: document.getElementById("aiNotes"),
    aiPlaceholder: document.getElementById("aiPlaceholder"),
    aiOutput: document.getElementById("aiOutput"),
    aiMakeReceipt: document.getElementById("aiMakeReceipt"),
    makeReceiptTaxpayer: document.getElementById("makeReceiptTaxpayer"),
    makeReceiptTitle: document.getElementById("makeReceiptTitle"),
    makeReceiptBadge: document.getElementById("makeReceiptBadge"),
    makeReceiptMessage: document.getElementById("makeReceiptMessage"),
    makeReceiptFields: document.getElementById("makeReceiptFields"),
    btnResendMake: document.getElementById("btnResendMake"),
    outTaxpayerTitle: document.getElementById("outTaxpayerTitle"),
    outResultHeadline: document.getElementById("outResultHeadline"),
    outPriorityBadge: document.getElementById("outPriorityBadge"),
    outRiskScore: document.getElementById("outRiskScore"),
    outRiskBar: document.getElementById("outRiskBar"),
    outObservations: document.getElementById("outObservations"),
    outRecommendations: document.getElementById("outRecommendations"),
    btnCopyReport: document.getElementById("btnCopyReport"),
    btnSendToWebhook: document.getElementById("btnSendToWebhook"),
    aiHistoryList: document.getElementById("aiHistoryList"),
    historyCountBadge: document.getElementById("historyCountBadge"),
    // Modals y navegación
    modalTaxpayer: document.getElementById("modalTaxpayer"),
    formNewTaxpayer: document.getElementById("formNewTaxpayer"),
    modalMake: document.getElementById("modalMake"),
    formMakeConfig: document.getElementById("formMakeConfig"),
    btnMakeConfig: document.getElementById("btnMakeConfig"),
    makeStatusDot: document.getElementById("makeStatusDot"),
    makeModeLabel: document.getElementById("makeModeLabel"),
    webhookFlow1: document.getElementById("webhookFlow1"),
    webhookFlow2: document.getElementById("webhookFlow2"),
    btnClearWebhooks: document.getElementById("btnClearWebhooks"),
    btnMenuToggle: document.getElementById("btnMenuToggle"),
    navLinks: document.getElementById("navLinks"),
    toastContainer: document.getElementById("toastContainer")
  };

  // --------------------------------------------------------------------------
  // Notificaciones Toast
  // --------------------------------------------------------------------------
  function showToast(message) {
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(6px)";
      toast.style.transition = "0.2s ease";
      setTimeout(() => toast.remove(), 220);
    }, 3200);
  }

  // --------------------------------------------------------------------------
  // Renderizado del Panel Principal (KPIs + Gráficos SVG)
  // --------------------------------------------------------------------------
  function renderDashboard() {
    const total = state.taxpayers.length;
    let totalObligations = total * 3;
    let presentedTotal = 0;
    let pendingTotal = 0;
    const prioCounts = { ALTA: 0, MEDIA: 0, BAJA: 0 };

    const obStats = {
      RCV: { label: "RCV (Registro Compras y Ventas)", ok: 0, pending: 0, late: 0 },
      F200: { label: "Formulario 200 (IVA)", ok: 0, pending: 0, late: 0 },
      F400: { label: "Formulario 400 (IT)", ok: 0, pending: 0, late: 0 }
    };

    state.taxpayers.forEach((tp) => {
      const prio = computeTaxpayerPriority(tp);
      prioCounts[prio] += 1;

      [
        ["RCV", tp.rcv],
        ["F200", tp.f200],
        ["F400", tp.f400]
      ].forEach(([key, status]) => {
        if (status === "Presentado") {
          presentedTotal += 1;
          obStats[key].ok += 1;
        } else if (status === "Vencido") {
          pendingTotal += 1;
          obStats[key].late += 1;
        } else {
          pendingTotal += 1;
          obStats[key].pending += 1;
        }
      });
    });

    const compliancePct = totalObligations > 0
      ? Math.round((presentedTotal / totalObligations) * 100)
      : 0;

    dom.kpiTotal.textContent = total;
    dom.kpiPending.textContent = pendingTotal;
    dom.kpiRate.textContent = `${compliancePct}%`;
    dom.kpiBar.style.width = `${compliancePct}%`;
    dom.kpiHigh.textContent = prioCounts.ALTA;

    // Barras de cumplimiento por obligación
    dom.obligationBars.innerHTML = Object.values(obStats)
      .map((item) => {
        const okPct = total ? (item.ok / total) * 100 : 0;
        const pendPct = total ? (item.pending / total) * 100 : 0;
        const latePct = total ? (item.late / total) * 100 : 0;
        return `
          <div class="ob-row">
            <div class="ob-row-header">
              <span>${escapeHtml(item.label)}</span>
              <span>${item.ok}/${total} presentados</span>
            </div>
            <div class="ob-track" role="img" aria-label="${escapeHtml(item.label)}: ${item.ok} presentados, ${item.pending} pendientes, ${item.late} vencidos">
              <div class="ob-seg-ok" style="width:${okPct}%"></div>
              <div class="ob-seg-pending" style="width:${pendPct}%"></div>
              <div class="ob-seg-late" style="width:${latePct}%"></div>
            </div>
            <div class="ob-sub">
              <span>Presentados: <strong>${item.ok}</strong></span>
              <span>Pendientes/Rev.: <strong>${item.pending}</strong></span>
              <span>Vencidos: <strong>${item.late}</strong></span>
            </div>
          </div>
        `;
      })
      .join("");

    // Gráfico Donut SVG de prioridades
    renderPriorityDonut(prioCounts, total);
  }

  function renderPriorityDonut(counts, total) {
    const r = 56;
    const c = 2 * Math.PI * r;
    const segments = [
      { key: "ALTA", label: "Prioridad ALTA", count: counts.ALTA, color: "#dc2626" },
      { key: "MEDIA", label: "Prioridad MEDIA", count: counts.MEDIA, color: "#f59e0b" },
      { key: "BAJA", label: "Prioridad BAJA", count: counts.BAJA, color: "#0ea5e9" }
    ];

    let offset = 0;
    const circles = segments
      .map((seg) => {
        if (!total || seg.count === 0) return "";
        const length = (seg.count / total) * c;
        const svgCircle = `
          <circle
            cx="78" cy="78" r="${r}"
            fill="transparent"
            stroke="${seg.color}"
            stroke-width="20"
            stroke-dasharray="${length} ${c - length}"
            stroke-dashoffset="${-offset}"
            transform="rotate(-90 78 78)"
          />
        `;
        offset += length;
        return svgCircle;
      })
      .join("");

    dom.donutWrapper.innerHTML = `
      <svg width="156" height="156" viewBox="0 0 156 156" aria-label="Distribución de prioridades">
        <circle cx="78" cy="78" r="${r}" fill="transparent" stroke="#e2e8f0" stroke-width="20" />
        ${circles}
      </svg>
      <div class="donut-center">
        <strong>${total}</strong>
        <span>Contribuyentes</span>
      </div>
    `;

    dom.priorityLegend.innerHTML = segments
      .map(
        (seg) => `
          <li class="legend-item">
            <span class="legend-left">
              <span class="legend-swatch" style="background:${seg.color}"></span>
              <span>${seg.label}</span>
            </span>
            <strong>${seg.count}</strong>
          </li>
        `
      )
      .join("");
  }

  // --------------------------------------------------------------------------
  // Renderizado de la Tabla de Contribuyentes
  // --------------------------------------------------------------------------
  function statusClass(status) {
    if (status === "Presentado") return "status-presentado";
    if (status === "Pendiente") return "status-pendiente";
    if (status === "Vencido") return "status-vencido";
    return "status-revision";
  }

  function renderDueHint(isoDate, allDone) {
    if (allDone) return `<span class="due-hint safe">Cumplido</span>`;
    const d = daysUntil(isoDate);
    if (d < 0) return `<span class="due-hint overdue">Vencido (${Math.abs(d)} d)</span>`;
    if (d === 0) return `<span class="due-hint overdue">Vence hoy</span>`;
    if (d <= 3) return `<span class="due-hint soon">En ${d} día(s)</span>`;
    return `<span class="due-hint safe">En ${d} días</span>`;
  }

  function renderTable() {
    const q = dom.searchInput.value.trim().toLowerCase();
    const prioFilter = dom.filterPriority.value;
    const statusFilter = dom.filterStatus.value;

    const filtered = state.taxpayers.filter((tp) => {
      const matchesText =
        tp.name.toLowerCase().includes(q) || tp.nit.toLowerCase().includes(q);
      if (!matchesText) return false;

      const prio = computeTaxpayerPriority(tp);
      if (prioFilter !== "TODAS" && prio !== prioFilter) return false;

      const isAllDone =
        tp.rcv === "Presentado" && tp.f200 === "Presentado" && tp.f400 === "Presentado";
      if (statusFilter === "AL_DIA" && !isAllDone) return false;
      if (statusFilter === "PENDIENTES" && isAllDone) return false;

      return true;
    });

    if (filtered.length === 0) {
      dom.tableBody.innerHTML = "";
      dom.emptyTable.classList.remove("hidden");
      return;
    }

    dom.emptyTable.classList.add("hidden");

    dom.tableBody.innerHTML = filtered
      .map((tp) => {
        const prio = computeTaxpayerPriority(tp);
        const allDone =
          tp.rcv === "Presentado" && tp.f200 === "Presentado" && tp.f400 === "Presentado";

        return `
          <tr data-id="${tp.id}">
            <td>
              <div class="taxpayer-cell">
                <strong>${escapeHtml(tp.name)}</strong>
                <span class="taxpayer-sub">NIT: ${escapeHtml(tp.nit)} · ${escapeHtml(tp.regime)}</span>
              </div>
            </td>
            <td data-label="Vencimiento">
              <div>
                <span class="due-date">${formatDateEs(tp.dueDate)}</span>
                ${renderDueHint(tp.dueDate, allDone)}
              </div>
            </td>
            <td data-label="RCV">
              <button type="button" class="status-pill ${statusClass(tp.rcv)}" data-cycle="rcv" data-id="${tp.id}" title="Clic para cambiar estado">
                ${escapeHtml(tp.rcv)}
              </button>
            </td>
            <td data-label="Formulario 200 IVA">
              <button type="button" class="status-pill ${statusClass(tp.f200)}" data-cycle="f200" data-id="${tp.id}" title="Clic para cambiar estado">
                ${escapeHtml(tp.f200)}
              </button>
            </td>
            <td data-label="Formulario 400 IT">
              <button type="button" class="status-pill ${statusClass(tp.f400)}" data-cycle="f400" data-id="${tp.id}" title="Clic para cambiar estado">
                ${escapeHtml(tp.f400)}
              </button>
            </td>
            <td data-label="Prioridad">
              <span class="priority-badge prio-${prio}">${prio}</span>
            </td>
            <td data-label="Acciones" class="text-right">
              <button type="button" class="action-btn" data-analyze-id="${tp.id}">
                Analizar IA
              </button>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  // Delegación de eventos en la tabla
  dom.tableBody.addEventListener("click", (e) => {
    const cycleBtn = e.target.closest("[data-cycle]");
    if (cycleBtn) {
      const id = Number(cycleBtn.dataset.id);
      const field = cycleBtn.dataset.cycle;
      const tp = state.taxpayers.find((item) => item.id === id);
      if (!tp) return;

      const options = STATUS_CYCLES[field];
      const nextIdx = (options.indexOf(tp[field]) + 1) % options.length;
      tp[field] = options[nextIdx];

      renderDashboard();
      renderTable();
      showToast(`${tp.name}: ${field.toUpperCase()} actualizado a "${tp[field]}".`);
      return;
    }

    const analyzeBtn = e.target.closest("[data-analyze-id]");
    if (analyzeBtn) {
      const id = Number(analyzeBtn.dataset.analyzeId);
      const tp = state.taxpayers.find((item) => item.id === id);
      if (!tp) return;
      loadTaxpayerIntoAI(tp);
    }
  });

  function loadTaxpayerIntoAI(tp) {
    dom.aiName.value = tp.name;
    dom.aiNit.value = tp.nit;
    dom.aiDueDate.value = tp.dueDate;
    dom.aiDaysLeft.value = daysUntil(tp.dueDate);
    dom.aiRcv.value = tp.rcv;
    dom.aiF200.value = tp.f200;
    dom.aiF400.value = tp.f400;
    dom.aiObligation.value =
      tp.f200 === "Presentado" && tp.f400 !== "Presentado"
        ? "Formulario 400"
        : "Formulario 200";
    dom.aiSales.value = tp.sales || 0;
    dom.aiPurchases.value = tp.purchases || 0;
    dom.aiNotes.value = tp.notes || "";
    updateObligationHint();

    document.getElementById("analisis-ia").scrollIntoView({ behavior: "smooth" });
    runAiAnalysis();
  }

  // --------------------------------------------------------------------------
  // Simulación de Automatización 1 en Make
  // --------------------------------------------------------------------------
  async function runMakeFlow1() {
    const pendingList = state.taxpayers.filter((tp) => {
      const notDone =
        tp.rcv !== "Presentado" || tp.f200 !== "Presentado" || tp.f400 !== "Presentado";
      return notDone && daysUntil(tp.dueDate) <= 5;
    });

    dom.flow1Console.innerHTML = `<span class="console-muted">[Make] Iniciando Escenario 1: Lectura de ${state.taxpayers.length} contribuyentes...</span>`;

    await new Promise((r) => setTimeout(r, 450));
    dom.flow1Console.innerHTML += `<span class="console-muted">[Router] Detectados ${pendingList.length} contribuyente(s) con vencimiento próximo o atrasado.</span>`;

    // Si hay Webhook real de Make configurado, enviar carga útil
    if (state.webhooks.flow1) {
      try {
        await fetch(state.webhooks.flow1, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scenario: "Automatizacion_1_Alertas_Tributarias",
            timestamp: new Date().toISOString(),
            alertsCount: pendingList.length,
            taxpayers: pendingList.map((t) => ({
              nit: t.nit,
              name: t.name,
              dueDate: t.dueDate,
              rcv: t.rcv,
              f200: t.f200,
              f400: t.f400
            }))
          })
        });
        dom.flow1Console.innerHTML += `<span class="console-ok">[Webhook Make] Petición enviada correctamente a Make (${pendingList.length} alertas).</span>`;
        showToast("Escenario 1 enviado al Webhook de Make.");
      } catch (err) {
        dom.flow1Console.innerHTML += `<span class="console-ok">[Modo Demo] Simulación completada (CORS o red en webhook: ${escapeHtml(err.message)}).</span>`;
        showToast("Simulación de Escenario 1 completada.");
      }
      return;
    }

    await new Promise((r) => setTimeout(r, 450));
    const namesPreview = pendingList.slice(0, 2).map((t) => t.name).join(", ");
    dom.flow1Console.innerHTML += `<span class="console-ok">[OK] Notificaciones generadas para: ${escapeHtml(namesPreview || "Ninguno pendiente")} ${pendingList.length > 2 ? `y ${pendingList.length - 2} más` : ""}.</span>`;
    showToast(`Flujo 1 ejecutado: ${pendingList.length} alertas preventivas generadas.`);
  }

  // --------------------------------------------------------------------------
  // Sección Análisis Tributario con IA (Escenario 2 Make)
  // --------------------------------------------------------------------------
  const AI_PRESETS = {
    alto: {
      name: "Comercializadora Andina S.R.L.",
      nit: "1028473010",
      dueDate: addDaysISO(-1),
      daysLeft: -1,
      rcv: "Vencido",
      f200: "Pendiente",
      f400: "Pendiente",
      sales: 148500,
      purchases: 82000,
      notes: "Fecha límite superada sin envío de RCV. Gerencia solicita regularización urgente."
    },
    medio: {
      name: "Constructora Horizonte Ltda.",
      nit: "2491038012",
      dueDate: addDaysISO(3),
      daysLeft: 3,
      rcv: "Observado",
      f200: "En Revisión",
      f400: "Presentado",
      sales: 120000,
      purchases: 116500,
      notes: "Crédito fiscal elevado respecto a ventas; 2 facturas con observación en RCV."
    },
    bajo: {
      name: "Servicios Logísticos del Sur S.A.",
      nit: "3849102014",
      dueDate: addDaysISO(7),
      daysLeft: 7,
      rcv: "Presentado",
      f200: "Presentado",
      f400: "Presentado",
      sales: 94000,
      purchases: 31000,
      notes: "RCV, Formulario 200 y Formulario 400 presentados y conciliados dentro de plazo."
    }
  };

  function applyAiPreset(key) {
    const p = AI_PRESETS[key];
    if (!p) return;
    dom.aiName.value = p.name;
    dom.aiNit.value = p.nit;
    dom.aiDueDate.value = p.dueDate;
    dom.aiDaysLeft.value = p.daysLeft;
    dom.aiRcv.value = p.rcv;
    dom.aiF200.value = p.f200;
    dom.aiF400.value = p.f400;
    dom.aiObligation.value =
      p.f200 === "Presentado" && p.f400 !== "Presentado"
        ? "Formulario 400"
        : "Formulario 200";
    dom.aiSales.value = p.sales;
    dom.aiPurchases.value = p.purchases;
    dom.aiNotes.value = p.notes;
    updateObligationHint();
    runAiAnalysis();
  }

  function updateObligationHint() {
    if (!dom.aiObligation || !dom.aiObligationHint) return;
    const obligation = dom.aiObligation.value;
    const statusValue =
      obligation === "Formulario 400" ? dom.aiF400.value : dom.aiF200.value;
    dom.aiObligationHint.textContent = `Se enviará "${obligation}" con estado "${statusValue}".`;
  }

  function readAiFormContext() {
    const obligacion =
      dom.aiObligation.value === "Formulario 400"
        ? "Formulario 400"
        : "Formulario 200";
    const estado =
      obligacion === "Formulario 400" ? dom.aiF400.value : dom.aiF200.value;

    return {
      contribuyente: dom.aiName.value.trim(),
      nit: dom.aiNit.value.trim(),
      obligacion,
      fecha_vencimiento: dom.aiDueDate.value,
      estado,
      dias_restantes: Number(dom.aiDaysLeft.value),
      // Campos de contexto para evaluación local cuando no hay webhook conectado
      name: dom.aiName.value.trim() || "Contribuyente de Prueba",
      dueDate: dom.aiDueDate.value || addDaysISO(2),
      daysLeft: Number(dom.aiDaysLeft.value),
      rcv: dom.aiRcv.value,
      f200: dom.aiF200.value,
      f400: dom.aiF400.value,
      sales: Number(dom.aiSales.value) || 0,
      purchases: Number(dom.aiPurchases.value) || 0,
      notes: dom.aiNotes.value.trim()
    };
  }

  function buildMakeWebhookPayload(formCtx) {
    return {
      contribuyente: formCtx.contribuyente,
      nit: formCtx.nit,
      obligacion: formCtx.obligacion,
      fecha_vencimiento: formCtx.fecha_vencimiento,
      estado: formCtx.estado,
      dias_restantes: formCtx.dias_restantes
    };
  }

  function parseRemoteMakeAnalysis(remote) {
    if (!remote || typeof remote !== "object") return null;
    const rawPrio = remote.priority || remote.prioridad;
    const observations = remote.observations || remote.observaciones;
    const recommendations = remote.recommendations || remote.recomendaciones;
    if (!rawPrio) return null;

    const normalizedPrio = String(rawPrio).toUpperCase();
    if (!["ALTA", "MEDIA", "BAJA"].includes(normalizedPrio)) return null;

    return {
      priority: normalizedPrio,
      score: Number(remote.score ?? remote.riesgo ?? remote.puntaje) || (normalizedPrio === "ALTA" ? 85 : normalizedPrio === "MEDIA" ? 55 : 20),
      observations: Array.isArray(observations)
        ? observations
        : observations
          ? [String(observations)]
          : ["Análisis recibido desde Make."],
      recommendations: Array.isArray(recommendations)
        ? recommendations
        : recommendations
          ? [String(recommendations)]
          : ["Revisar el registro generado en Google Sheets."]
    };
  }

  async function sendToMakeFlow2(makePayload, formCtx) {
    dom.flow2Console.innerHTML = `<span class="console-muted">[Make] Enviando ${escapeHtml(makePayload.obligacion)} de ${escapeHtml(makePayload.contribuyente)} al webhook...</span>`;

    try {
      const res = await fetch(state.webhooks.flow2, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(makePayload)
      });

      const responseText = (await res.text()).trim();

      if (!res.ok) {
        renderMakeReceipt({
          ok: false,
          makePayload,
          responseText: `HTTP ${res.status}${responseText ? `: ${responseText}` : ""}`
        });
        dom.flow2Console.innerHTML += `<span class="console-muted">[Error Make] El webhook devolvió HTTP ${res.status}.</span>`;
        showToast(`Error al enviar a Make (HTTP ${res.status}).`);
        return;
      }

      let parsedRemote = null;
      if (responseText) {
        try {
          parsedRemote = parseRemoteMakeAnalysis(JSON.parse(responseText));
        } catch (_) {
          parsedRemote = null;
        }
      }

      if (parsedRemote) {
        dom.flow2Console.innerHTML += `<span class="console-ok">[Webhook Make] Respuesta recibida (${parsedRemote.priority}).</span>`;
        renderAiResult(formCtx, parsedRemote);
        addHistoryEntry({
          name: makePayload.contribuyente,
          nit: makePayload.nit,
          priority: parsedRemote.priority,
          score: parsedRemote.score
        });
        showToast(`Respuesta real de Make recibida (${parsedRemote.priority}).`);
        return;
      }

      // Respuesta estándar de Make sin módulo Webhook Response (ej. "Accepted")
      const ackText = responseText || "Accepted";
      renderMakeReceipt({
        ok: true,
        makePayload,
        responseText: ackText
      });
      addHistoryEntry({
        isMakeReceipt: true,
        name: makePayload.contribuyente,
        nit: makePayload.nit,
        obligacion: makePayload.obligacion,
        estado: makePayload.estado,
        responseText: ackText
      });
      dom.flow2Console.innerHTML += `<span class="console-ok">[Webhook Make] Recepción confirmada ("${escapeHtml(ackText)}"). Registro enviado a Google Sheets.</span>`;
      showToast(`Datos recibidos correctamente por Make (${ackText}).`);
    } catch (err) {
      renderMakeReceipt({
        ok: false,
        makePayload,
        responseText: err.message
      });
      dom.flow2Console.innerHTML += `<span class="console-muted">[Error de conexión Make] ${escapeHtml(err.message)}.</span>`;
      showToast("No se pudo conectar con el webhook de Make.");
    }
  }

  async function runAiAnalysis() {
    const formCtx = readAiFormContext();
    const makePayload = buildMakeWebhookPayload(formCtx);

    // Si hay un webhook real de Make configurado, enviar siempre los datos reales sin simular análisis
    if (state.webhooks.flow2) {
      await sendToMakeFlow2(makePayload, formCtx);
      return;
    }

    dom.flow2Console.innerHTML = `<span class="console-muted">[Modo Demo] Evaluando localmente a ${escapeHtml(formCtx.name)} (sin webhook Make configurado)...</span>`;
    const result = evaluateTaxRisk(formCtx);
    dom.flow2Console.innerHTML += `<span class="console-ok">[Modo Demo] Prioridad calculada: ${result.priority} (Índice ${result.score}/100).</span>`;

    renderAiResult(formCtx, result);
    addHistoryEntry({
      name: formCtx.name,
      nit: formCtx.nit,
      priority: result.priority,
      score: result.score
    });
  }

  function renderMakeReceipt({ ok, makePayload, responseText }) {
    dom.aiPlaceholder.classList.add("hidden");
    dom.aiOutput.classList.add("hidden");
    dom.aiMakeReceipt.classList.remove("hidden");

    dom.makeReceiptTaxpayer.textContent = `${makePayload.contribuyente} · NIT ${makePayload.nit}`;
    dom.makeReceiptTitle.textContent = ok
      ? "Envío recibido correctamente por Make"
      : "No se pudo completar el envío a Make";

    dom.makeReceiptBadge.textContent = ok
      ? responseText.toUpperCase()
      : "ERROR";
    dom.makeReceiptBadge.className = `priority-pill-lg ${ok ? "prio-BAJA" : "prio-ALTA"}`;

    dom.makeReceiptMessage.textContent = ok
      ? `El webhook de Make respondió "${responseText}". El escenario ejecutará Make AI Agent, JSON Parse y Google Sheets (Add a Row) con los datos enviados. Como el escenario no cuenta con un módulo Webhook Response, no se muestra un diagnóstico simulado en esta pantalla.`
      : `Ocurrió un problema al transmitir los datos al webhook de Make (${responseText}). Verifique la URL configurada y vuelva a intentarlo.`;

    const fields = [
      ["contribuyente", makePayload.contribuyente],
      ["nit", makePayload.nit],
      ["obligacion", makePayload.obligacion],
      ["fecha_vencimiento", makePayload.fecha_vencimiento],
      ["estado", makePayload.estado],
      ["dias_restantes", String(makePayload.dias_restantes)]
    ];

    dom.makeReceiptFields.innerHTML = fields
      .map(([key, val]) => `<li><strong>${escapeHtml(key)}:</strong> ${escapeHtml(val)}</li>`)
      .join("");
  }

  function renderAiResult(payload, result) {
    dom.aiPlaceholder.classList.add("hidden");
    dom.aiMakeReceipt.classList.add("hidden");
    dom.aiOutput.classList.remove("hidden");

    dom.outTaxpayerTitle.textContent = `${payload.name} · NIT ${payload.nit}`;
    dom.outResultHeadline.textContent =
      result.priority === "ALTA"
        ? "Atención Tributaria Urgente"
        : result.priority === "MEDIA"
          ? "Seguimiento Preventivo Requerido"
          : "Situación Tributaria Controlada";

    dom.outPriorityBadge.textContent = `PRIORIDAD ${result.priority}`;
    dom.outPriorityBadge.className = `priority-pill-lg prio-${result.priority}`;

    dom.outRiskScore.textContent = `${result.score} / 100`;
    dom.outRiskBar.style.width = `${result.score}%`;
    dom.outRiskBar.style.background =
      result.priority === "ALTA"
        ? "#dc2626"
        : result.priority === "MEDIA"
          ? "#f59e0b"
          : "#0ea5e9";

    dom.outObservations.innerHTML = result.observations
      .map((obs) => `<li>${escapeHtml(obs)}</li>`)
      .join("");

    dom.outRecommendations.innerHTML = result.recommendations
      .map((rec) => `<li>${escapeHtml(rec)}</li>`)
      .join("");

    state.lastAnalysisPayload = { payload, result };
    state.lastReportText = [
      `INFORME DE ANÁLISIS TRIBUTARIO INTELIGENTE`,
      `Contribuyente: ${payload.name} (NIT: ${payload.nit})`,
      `Prioridad: ${result.priority} | Índice de Riesgo: ${result.score}/100`,
      `Estados -> RCV: ${payload.rcv} | F-200 IVA: ${payload.f200} | F-400 IT: ${payload.f400}`,
      ``,
      `Observaciones:`,
      ...result.observations.map((o) => `- ${o}`),
      ``,
      `Recomendaciones:`,
      ...result.recommendations.map((r) => `- ${r}`)
    ].join("\n");
  }

  function addHistoryEntry(entry) {
    const timeStr = new Date().toLocaleTimeString("es-BO", {
      hour: "2-digit",
      minute: "2-digit"
    });
    state.aiHistory.unshift({
      ...entry,
      time: timeStr
    });
    if (state.aiHistory.length > 6) state.aiHistory.pop();

    dom.historyCountBadge.textContent = `${state.aiHistory.length} evaluación(es)`;
    dom.aiHistoryList.innerHTML = state.aiHistory
      .map((h) =>
        h.isMakeReceipt
          ? `
            <div class="history-item">
              <div class="history-top">
                <strong>${escapeHtml(h.name)}</strong>
                <span class="badge badge-sky">MAKE (${escapeHtml(h.responseText)})</span>
              </div>
              <small>NIT: ${escapeHtml(h.nit)} · ${escapeHtml(h.obligacion)} (${escapeHtml(h.estado)}) · ${h.time}</small>
            </div>
          `
          : `
            <div class="history-item">
              <div class="history-top">
                <strong>${escapeHtml(h.name)}</strong>
                <span class="priority-badge prio-${h.priority}">${h.priority}</span>
              </div>
              <small>NIT: ${escapeHtml(h.nit)} · Riesgo ${h.score}/100 · ${h.time}</small>
            </div>
          `
      )
      .join("");
  }

  // --------------------------------------------------------------------------
  // Modales y configuración Make
  // --------------------------------------------------------------------------
  function openModal(modalEl) {
    modalEl.classList.remove("hidden");
  }

  function closeModal(modalEl) {
    modalEl.classList.add("hidden");
  }

  function updateMakeBadge() {
    const hasWebhook = Boolean(state.webhooks.flow1 || state.webhooks.flow2);
    dom.makeStatusDot.classList.toggle("live", hasWebhook);
    dom.makeModeLabel.textContent = hasWebhook ? "Make Conectado" : "Modo Demo Make";
  }

  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = document.getElementById(btn.dataset.closeModal);
      if (target) closeModal(target);
    });
  });

  [dom.modalTaxpayer, dom.modalMake].forEach((backdrop) => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
  });

  dom.btnAddTaxpayer.addEventListener("click", () => {
    document.getElementById("newDueDate").value = addDaysISO(4);
    openModal(dom.modalTaxpayer);
  });

  dom.formNewTaxpayer.addEventListener("submit", (e) => {
    e.preventDefault();
    const newTp = {
      id: state.nextId++,
      nit: document.getElementById("newNit").value.trim(),
      name: document.getElementById("newName").value.trim(),
      regime: document.getElementById("newRegime").value,
      dueDate: document.getElementById("newDueDate").value,
      rcv: document.getElementById("newRcv").value,
      f200: document.getElementById("newF200").value,
      f400: document.getElementById("newF400").value,
      sales: 65000,
      purchases: 28000,
      notes: "Registrado en demostración en vivo."
    };

    state.taxpayers.unshift(newTp);
    dom.formNewTaxpayer.reset();
    closeModal(dom.modalTaxpayer);
    renderDashboard();
    renderTable();
    showToast(`Contribuyente "${newTp.name}" agregado correctamente.`);
  });

  dom.btnMakeConfig.addEventListener("click", () => {
    dom.webhookFlow1.value = state.webhooks.flow1;
    dom.webhookFlow2.value = state.webhooks.flow2;
    openModal(dom.modalMake);
  });

  dom.formMakeConfig.addEventListener("submit", (e) => {
    e.preventDefault();
    state.webhooks.flow1 = dom.webhookFlow1.value.trim();
    state.webhooks.flow2 = dom.webhookFlow2.value.trim();
    localStorage.setItem("sgt_webhook_flow1", state.webhooks.flow1);
    localStorage.setItem("sgt_webhook_flow2", state.webhooks.flow2);
    updateMakeBadge();
    closeModal(dom.modalMake);
    showToast("Configuración de Webhooks Make guardada.");
  });

  dom.btnClearWebhooks.addEventListener("click", () => {
    state.webhooks.flow1 = "";
    state.webhooks.flow2 = "";
    localStorage.removeItem("sgt_webhook_flow1");
    localStorage.removeItem("sgt_webhook_flow2");
    dom.webhookFlow1.value = "";
    dom.webhookFlow2.value = "";
    updateMakeBadge();
    closeModal(dom.modalMake);
    showToast("Modo Simulación Académica activado.");
  });

  // --------------------------------------------------------------------------
  // Eventos generales
  // --------------------------------------------------------------------------
  dom.searchInput.addEventListener("input", renderTable);
  dom.filterPriority.addEventListener("change", renderTable);
  dom.filterStatus.addEventListener("change", renderTable);

  dom.btnResetFilters.addEventListener("click", () => {
    dom.searchInput.value = "";
    dom.filterPriority.value = "TODAS";
    dom.filterStatus.value = "TODOS";
    renderTable();
  });

  dom.btnSimulateSync.addEventListener("click", () => {
    renderDashboard();
    renderTable();
    showToast("Indicadores del panel sincronizados con la base tributaria.");
  });

  dom.btnRunFlow1.addEventListener("click", runMakeFlow1);

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => applyAiPreset(btn.dataset.preset));
  });

  dom.aiDueDate.addEventListener("change", () => {
    if (dom.aiDueDate.value) {
      dom.aiDaysLeft.value = daysUntil(dom.aiDueDate.value);
    }
  });

  dom.aiObligation.addEventListener("change", updateObligationHint);
  dom.aiF200.addEventListener("change", updateObligationHint);
  dom.aiF400.addEventListener("change", updateObligationHint);

  dom.aiForm.addEventListener("submit", (e) => {
    e.preventDefault();
    runAiAnalysis();
  });

  dom.btnCopyReport.addEventListener("click", async () => {
    if (!state.lastReportText) return;
    try {
      await navigator.clipboard.writeText(state.lastReportText);
      showToast("Informe copiado al portapapeles.");
    } catch {
      showToast("No se pudo copiar automáticamente en este navegador.");
    }
  });

  async function handleRealMakeSend() {
    if (!state.webhooks.flow2) {
      showToast("Configure primero la URL del Webhook 2 de Make.");
      dom.webhookFlow1.value = state.webhooks.flow1;
      dom.webhookFlow2.value = state.webhooks.flow2;
      openModal(dom.modalMake);
      return;
    }
    if (!dom.aiForm.reportValidity()) return;
    const formCtx = readAiFormContext();
    await sendToMakeFlow2(buildMakeWebhookPayload(formCtx), formCtx);
  }

  dom.btnSendToWebhook.addEventListener("click", handleRealMakeSend);
  dom.btnResendMake.addEventListener("click", handleRealMakeSend);

  // Menú móvil
  dom.btnMenuToggle.addEventListener("click", () => {
    const isOpen = dom.navLinks.classList.toggle("open");
    dom.btnMenuToggle.setAttribute("aria-expanded", String(isOpen));
  });

  dom.navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      dom.navLinks.classList.remove("open");
      dom.btnMenuToggle.setAttribute("aria-expanded", "false");
    });
  });

  // --------------------------------------------------------------------------
  // Inicialización
  // --------------------------------------------------------------------------
  function init() {
    dom.periodLabel.textContent = formatPeriodLabel();
    dom.aiDueDate.value = addDaysISO(2);
    updateObligationHint();
    updateMakeBadge();
    renderDashboard();
    renderTable();
  }

  init();
})();
