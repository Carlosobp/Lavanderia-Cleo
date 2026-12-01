<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="theme-color" content="#0284c7" />
  <title>Lavandería Cleo — Panel de Control</title>
  <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js"></script>
  <style>
    :root {
      --bg-page: #f1f5f9;
      --bg-card: #ffffff;
      --bg-subtle: #f8fafc;
      --text-main: #0f172a;
      --text-muted: #64748b;
      --accent: #0284c7;
      --accent-dark: #0369a1;
      --accent-soft: #e0f2fe;
      --success: #15803d;
      --success-soft: #dcfce7;
      --warn-bg: #fef2f2;
      --warn-border: #ef4444;
      --warn-text: #b91c1c;
      --border: #e2e8f0;
      --input-bg: #ffffff;
      --input-border: #cbd5e1;
      --grid-line: #e2e8f0;
      --chart-label: #0f172a;
      --wifi-online: #0284c7;
      --wifi-offline: #64748b;
      --wifi-error: #dc2626;
      --radius: 18px;
      --shadow: 0 10px 25px -10px rgba(15, 23, 42, 0.08);
    }

    body.dark-mode {
      --bg-page: #0b1120;
      --bg-card: #111827;
      --bg-subtle: #1e293b;
      --text-main: #f1f5f9;
      --text-muted: #94a3b8;
      --accent: #0ea5e9;
      --accent-dark: #38bdf8;
      --accent-soft: rgba(14, 165, 233, 0.18);
      --success: #4ade80;
      --success-soft: rgba(34, 197, 94, 0.16);
      --warn-bg: rgba(239, 68, 68, 0.14);
      --warn-border: #f87171;
      --warn-text: #fca5a5;
      --border: #283548;
      --input-bg: #0f172a;
      --input-border: #334155;
      --grid-line: #283548;
      --chart-label: #e2e8f0;
      --wifi-online: #38bdf8;
      --wifi-offline: #94a3b8;
      --wifi-error: #f87171;
      --shadow: 0 12px 28px -12px rgba(0, 0, 0, 0.55);
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { -webkit-text-size-adjust: 100%; }

    body {
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background-color: var(--bg-page);
      color: var(--text-main);
      line-height: 1.45;
      padding: clamp(10px, 2.5vw, 22px);
      overflow-x: hidden;
      transition: background-color 0.2s ease, color 0.2s ease;
    }

    .container {
      width: 100%;
      max-width: 1440px;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .top-header {
      background: var(--bg-card);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 16px 20px;
      box-shadow: var(--shadow);
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 12px;
    }

    .brand-group { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1 1 240px; }

    .brand-logo {
      width: 46px; height: 46px; border-radius: 14px;
      background: linear-gradient(135deg, #0284c7, #38bdf8);
      display: flex; align-items: center; justify-content: center;
      color: #ffffff; flex-shrink: 0;
      box-shadow: 0 6px 14px rgba(2, 132, 199, 0.25);
    }

    .brand-title { font-size: clamp(1.35rem, 4.5vw, 2.05rem); font-weight: 800; letter-spacing: -0.02em; }
    .brand-subtitle { font-size: 0.84rem; color: var(--text-muted); }
    .header-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

    .btn {
      border: 1px solid var(--border);
      background: var(--bg-card);
      color: var(--text-main);
      min-height: 36px;
      padding: 7px 13px;
      border-radius: 10px;
      font-size: 0.84rem;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: all 0.15s ease;
    }
    .btn:hover:not(:disabled) { background: var(--bg-subtle); border-color: var(--input-border); }
    .btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .btn-primary { background: var(--accent); border-color: var(--accent); color: #ffffff; }
    .btn-danger { background: #dc2626; border-color: #dc2626; color: #ffffff; }
    .btn-danger-soft { background: var(--warn-bg); border-color: var(--warn-border); color: var(--warn-text); }

    .icon-btn {
      border: 1px solid var(--border);
      background: var(--bg-card);
      color: var(--text-main);
      min-width: 28px; height: 28px; padding: 0 7px; border-radius: 8px;
      display: inline-flex; align-items: center; justify-content: center; gap: 4px;
      font-size: 0.72rem; font-weight: 700; cursor: pointer; flex-shrink: 0;
    }
    .icon-btn:hover:not(:disabled) { background: var(--accent-soft); border-color: var(--accent); color: var(--accent-dark); }
    .icon-btn:disabled { opacity: 0.35; cursor: not-allowed; }

    .daily-sales-banner {
      background: linear-gradient(120deg, #0c4a6e 0%, #0284c7 100%);
      color: #ffffff; border-radius: var(--radius); padding: 18px 22px; box-shadow: var(--shadow);
      display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 14px;
    }
    body.dark-mode .daily-sales-banner { background: linear-gradient(120deg, #082f49 0%, #0369a1 100%); }
    .daily-label { font-size: 0.86rem; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.92; font-weight: 600; }
    .daily-amount { font-size: clamp(1.85rem, 6vw, 2.75rem); font-weight: 800; letter-spacing: -0.02em; margin-top: 2px; }
    .daily-breakdown { display: flex; gap: 10px; flex-wrap: wrap; width: 100%; }
    @media (min-width: 640px) { .daily-breakdown { width: auto; } }
    .daily-pill {
      background: rgba(255, 255, 255, 0.16); border: 1px solid rgba(255, 255, 255, 0.25);
      border-radius: 12px; padding: 10px 14px; flex: 1 1 150px; display: flex; flex-direction: column; gap: 2px;
    }
    .daily-pill strong { font-size: 1.15rem; font-weight: 800; }
    .daily-pill span { font-size: 0.78rem; opacity: 0.92; }

    .panels-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; align-items: stretch; }
    @media (min-width: 1080px) { .panels-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; } }

    .panel {
      background: var(--bg-card); border: 1px solid var(--border); border-radius: var(--radius);
      padding: 18px; box-shadow: var(--shadow); display: flex; flex-direction: column; gap: 12px;
      min-width: 0; min-height: 410px;
    }
    .panel-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
    .panel-title { font-size: 1.04rem; font-weight: 700; }
    .panel-desc { font-size: 0.8rem; color: var(--text-muted); margin-top: 2px; }
    .legend-mini { display: flex; gap: 12px; flex-wrap: wrap; font-size: 0.75rem; color: var(--text-muted); margin-top: 6px; }
    .legend-mini span { display: inline-flex; align-items: center; gap: 5px; }
    .dot { width: 9px; height: 9px; border-radius: 50%; display: inline-block; }
    .chart-box { position: relative; flex: 1 1 auto; min-height: 310px; height: 330px; width: 100%; }

    .period-switcher {
      display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));
      background: var(--bg-subtle); border: 1px solid var(--border); border-radius: 11px; padding: 3px; gap: 4px;
    }
    @media (min-width: 480px) { .period-switcher { display: inline-flex; flex-wrap: wrap; gap: 2px; } }
    .period-btn {
      border: none; background: transparent; color: var(--text-muted); min-height: 34px;
      padding: 6px 10px; border-radius: 8px; font-size: 0.8rem; font-weight: 600; cursor: pointer;
    }
    .period-btn.active { background: var(--accent); color: #ffffff; }

    .period-summary {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      background: var(--bg-subtle); border-radius: 12px; padding: 10px 14px; font-size: 0.85rem; flex-wrap: wrap;
    }
    .period-summary-left { display: inline-flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .period-nav-group { display: inline-flex; align-items: center; gap: 4px; }
    .period-summary strong { font-size: 1rem; color: var(--accent-dark); white-space: nowrap; }

    .vending-sections { display: flex; flex-direction: column; gap: 14px; overflow-y: auto; max-height: 580px; padding-right: 2px; }
    .vending-subsection {
      border: 1px solid var(--border); background: var(--bg-subtle); border-radius: 14px;
      padding: 12px; display: flex; flex-direction: column; gap: 10px;
    }
    .subsection-header {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      border-bottom: 1px solid var(--border); padding-bottom: 7px; flex-wrap: wrap;
    }
    .subsection-title-group { display: inline-flex; align-items: center; gap: 7px; min-width: 0; }
    .subsection-title { font-size: 0.86rem; font-weight: 800; color: var(--accent-dark); text-transform: uppercase; letter-spacing: 0.03em; }
    .subsection-right { display: inline-flex; align-items: center; gap: 6px; }

    .wifi-status-wrap { position: relative; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; cursor: help; }
    .wifi-icon.status-online { color: var(--wifi-online); }
    .wifi-icon.status-offline { color: var(--wifi-offline); }
    .wifi-icon.status-error { color: var(--wifi-error); }

    .wifi-tooltip {
      position: fixed; z-index: 1200; max-width: 240px; padding: 7px 10px; border-radius: 9px;
      background: #0f172a; color: #f8fafc; border: 1px solid rgba(148, 163, 184, 0.35);
      font-size: 0.74rem; line-height: 1.35; box-shadow: 0 12px 24px -6px rgba(0, 0, 0, 0.45);
      pointer-events: none; opacity: 0; transform: translateY(4px); transition: opacity 0.14s ease, transform 0.14s ease;
    }
    .wifi-tooltip.visible { opacity: 1; transform: translateY(0); }

    .vending-edit-panel { background: var(--bg-card); border: 1px solid var(--border); border-radius: 11px; padding: 10px; display: flex; flex-direction: column; gap: 8px; }
    .sim-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
    .sim-field { display: flex; flex-direction: column; gap: 3px; }
    .sim-field.full-width { grid-column: 1 / -1; }
    .sim-field label { font-size: 0.71rem; font-weight: 700; color: var(--text-muted); }
    .sim-field input, .sim-field select {
      width: 100%; min-height: 32px; padding: 5px 8px; border: 1px solid var(--input-border);
      border-radius: 8px; font-size: 0.8rem; color: var(--text-main); background: var(--input-bg);
    }

    .inline-edit-row { display: flex; align-items: center; gap: 6px; width: 100%; flex-wrap: wrap; }
    .inline-input { flex: 1 1 140px; min-height: 30px; padding: 4px 8px; border: 1px solid var(--input-border); border-radius: 8px; font-size: 0.82rem; color: var(--text-main); background: var(--input-bg); }

    .sub-alert-banner {
      background: var(--warn-bg); border: 1px solid var(--warn-border); border-left: 4px solid var(--warn-border);
      color: var(--warn-text); padding: 8px 10px; border-radius: 10px; font-size: 0.77rem; font-weight: 600; display: flex; gap: 7px;
    }
    .sub-ok-banner { background: var(--success-soft); border: 1px solid var(--success); color: var(--success); padding: 7px 10px; border-radius: 10px; font-size: 0.77rem; font-weight: 600; }
    .sub-empty-banner {
      background: var(--bg-card); border: 1px dashed var(--border); color: var(--text-muted);
      padding: 8px 10px; border-radius: 10px; font-size: 0.76rem;
      display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
    }

    .category-block { display: flex; flex-direction: column; gap: 6px; padding-top: 2px; }
    .category-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .category-label-group { display: inline-flex; align-items: center; gap: 6px; }
    .category-label { font-size: 0.78rem; font-weight: 700; }
    .category-actions { display: inline-flex; align-items: center; gap: 5px; flex-wrap: wrap; }

    .inventory-list { display: flex; flex-direction: column; gap: 6px; }
    .inv-item { border: 1px solid var(--border); background: var(--bg-card); border-radius: 11px; padding: 8px 10px; display: flex; flex-direction: column; gap: 5px; }
    .inv-item.low-stock { border-color: var(--warn-border); background: var(--warn-bg); }
    .inv-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .inv-name { font-weight: 700; font-size: 0.84rem; }
    .inv-price { font-size: 0.73rem; color: var(--text-muted); }
    .inv-right-group { display: inline-flex; align-items: center; gap: 6px; }
    .stock-badge { font-size: 0.74rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: var(--accent-soft); color: var(--accent-dark); white-space: nowrap; }
    .low-stock .stock-badge { background: rgba(239, 68, 68, 0.22); color: var(--warn-text); }
    .inv-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.73rem; color: var(--text-muted); }
    .inv-low-tag { color: var(--warn-text); font-weight: 700; }

    .product-edit-form { border-top: 1px dashed var(--border); padding-top: 8px; margin-top: 2px; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
    .product-edit-field { display: flex; flex-direction: column; gap: 2px; }
    .product-edit-field.full-width { grid-column: 1 / -1; }
    .product-edit-field label { font-size: 0.69rem; font-weight: 700; color: var(--text-muted); }
    .product-edit-field input { width: 100%; min-height: 30px; padding: 4px 7px; border: 1px solid var(--input-border); border-radius: 7px; font-size: 0.78rem; color: var(--text-main); background: var(--input-bg); }
    .product-edit-actions { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 2px; }
    .edit-save-group { display: inline-flex; gap: 5px; }
    .mini-btn { min-height: 28px; padding: 3px 8px; font-size: 0.72rem; border-radius: 7px; }

    .modal-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.6); display: none; align-items: center; justify-content: center; padding: 16px; z-index: 999; }
    .modal-backdrop.open { display: flex; }
    .modal-card { width: 100%; max-width: 480px; max-height: 90vh; overflow-y: auto; background: var(--bg-card); border: 1px solid var(--border); border-radius: 16px; padding: 20px; display: flex; flex-direction: column; gap: 12px; }
    .modal-card.danger-border { border-color: var(--warn-border); }
    .modal-title { font-size: 1.05rem; font-weight: 800; display: flex; align-items: center; gap: 8px; }
    .modal-title.danger-title { color: var(--warn-text); }
    .modal-body { font-size: 0.86rem; line-height: 1.45; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; flex-wrap: wrap; }
    .footer-note { text-align: center; font-size: 0.78rem; color: var(--text-muted); padding-bottom: 10px; }
  </style>
</head>
<body>
  <div class="container">
    <header class="top-header">
      <div class="brand-group">
        <div class="brand-logo" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="2" width="18" height="20" rx="3" />
            <circle cx="8" cy="6" r="1" fill="currentColor" stroke="none" />
            <circle cx="12" cy="6" r="1" fill="currentColor" stroke="none" />
            <circle cx="12" cy="14" r="5" />
          </svg>
        </div>
        <div>
          <h1 class="brand-title">Lavandería Cleo</h1>
          <p class="brand-subtitle">Conectado a Cloudflare D1 · Segmentación y reportes en tiempo real</p>
        </div>
      </div>

      <div class="header-actions">
        <a class="btn" href="/api/reports?format=csv">📊 Exportar reporte (CSV)</a>
        <button class="btn" id="themeToggleBtn" type="button" aria-pressed="false">
          <span id="themeIcon">🌙</span>
          <span id="themeLabel">Modo nocturno</span>
        </button>
        <button class="btn" id="refreshBtn" type="button">Actualizar D1</button>
      </div>
    </header>

    <section class="daily-sales-banner" aria-label="Ventas del día">
      <div>
        <div class="daily-label">Ventas del día</div>
        <div class="daily-amount" id="dailyTotalDisplay">0,00 €</div>
      </div>
      <div class="daily-breakdown">
        <div class="daily-pill">
          <strong id="dailyLaundryDisplay">0,00 €</strong>
          <span>Lavadoras y secadoras</span>
        </div>
        <div class="daily-pill">
          <strong id="dailyVendingDisplay">0,00 €</strong>
          <span>Máquinas expendedoras</span>
        </div>
      </div>
    </section>

    <main class="panels-grid">
      <section class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Ventas del mes por máquina</h2>
            <p class="panel-desc">Total mensual en € desde D1</p>
            <div class="legend-mini">
              <span><i class="dot" style="background:#0284c7;"></i>Lavadora</span>
              <span><i class="dot" style="background:#0ea5e9;"></i>Secadora</span>
              <span><i class="dot" style="background:#10b981;"></i>Vending</span>
            </div>
          </div>
        </div>
        <div class="chart-box"><canvas id="monthlyByMachineChart"></canvas></div>
      </section>

      <section class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Evolución de ventas</h2>
            <p class="panel-desc">Selecciona el rango temporal</p>
          </div>
        </div>
        <div class="period-switcher">
          <button class="period-btn active" data-period="week" type="button">Semana</button>
          <button class="period-btn" data-period="month" type="button">Mes</button>
          <button class="period-btn" data-period="year" type="button">Año</button>
          <button class="period-btn" data-period="all" type="button">Desde el inicio</button>
        </div>
        <div class="period-summary">
          <div class="period-summary-left">
            <span id="periodLabelText">Acumulado — Semana</span>
            <div class="period-nav-group" id="periodNavGroup" style="display:none;">
              <button class="icon-btn" id="prevPeriodBtn" type="button" title="Anterior" aria-label="Anterior">←</button>
              <button class="icon-btn" id="nextPeriodBtn" type="button" title="Siguiente" aria-label="Siguiente">→</button>
            </div>
          </div>
          <strong id="periodTotalValue">0,00 €</strong>
        </div>
        <div class="chart-box"><canvas id="timelineSalesChart"></canvas></div>
      </section>

      <section class="panel">
        <div class="panel-header">
          <div>
            <h2 class="panel-title">Inventario Vending</h2>
            <p class="panel-desc">Máx. 60 productos por vending machine</p>
          </div>
          <button class="icon-btn" id="addVendingMachineBtn" type="button" title="Agregar nueva vending machine">+</button>
        </div>
        <div class="vending-sections" id="vendingSectionsContainer"></div>
      </section>
    </main>

    <p class="footer-note" id="syncStatusNote">Sincronizando con Cloudflare D1...</p>
  </div>

  <div class="wifi-tooltip" id="wifiTooltip" role="tooltip"></div>

  <div class="modal-backdrop" id="addVendingModal">
    <div class="modal-card">
      <div class="modal-title"><span>📡</span><span>Nueva Vending Machine</span></div>
      <form id="addVendingForm" class="sim-grid">
        <div class="sim-field full-width">
          <label for="newVendingName">Nombre de la vending machine</label>
          <input id="newVendingName" type="text" required />
        </div>
        <div class="sim-field">
          <label for="newVendingConnType">Tipo de conexión</label>
          <select id="newVendingConnType">
            <option value="SIM 4G / LTE-M" selected>SIM 4G / LTE-M</option>
            <option value="SIM IoT / NB-IoT">SIM IoT / NB-IoT</option>
            <option value="Ethernet / IP local">Ethernet / IP local</option>
          </select>
        </div>
        <div class="sim-field">
          <label for="newVendingSimStatus">Estado de conexión</label>
          <select id="newVendingSimStatus">
            <option value="En línea" selected>En línea</option>
            <option value="Fuera de línea">Fuera de línea</option>
            <option value="Error de conexión">Error de conexión</option>
          </select>
        </div>
        <div class="sim-field"><label for="newVendingIccid">ICCID de la SIM</label><input id="newVendingIccid" type="text" /></div>
        <div class="sim-field"><label for="newVendingImei">ID / IMEI del módem</label><input id="newVendingImei" type="text" /></div>
        <div class="sim-field full-width"><label for="newVendingApn">APN de datos</label><input id="newVendingApn" type="text" /></div>
        <div class="sim-field full-width">
          <label for="newVendingCategory">Categoría inicial (opcional)</label>
          <input id="newVendingCategory" type="text" value="Categoría" />
        </div>
        <div class="modal-actions full-width">
          <button class="btn" id="cancelAddVendingBtn" type="button">Cancelar</button>
          <button class="btn btn-primary" type="submit">Guardar en D1</button>
        </div>
      </form>
    </div>
  </div>

  <div class="modal-backdrop" id="deleteVendingModal">
    <div class="modal-card danger-border">
      <div class="modal-title danger-title"><span>⚠️</span><span>Advertencia: eliminar vending machine</span></div>
      <p class="modal-body" id="deleteModalMessage"></p>
      <div class="modal-actions">
        <button class="btn" id="cancelDeleteVendingBtn" type="button">Cancelar</button>
        <button class="btn btn-danger" id="confirmDeleteVendingBtn" type="button">Eliminar permanentemente</button>
      </div>
    </div>
  </div>

  <script>
    const THEME_KEY = "lavanderia_cleo_theme_v1";
    const MAX_SUBSECTIONS = 4;
    const MAX_PRODUCTS_PER_VENDING = 60;

    let state = {
      meta: { currentMonth: "2026-12", selectedMonth: "2026-12", currentYear: 2026, selectedYear: 2026 },
      dailySales: { laundry: 0, vending: 0 },
      monthlyMachineSales: [],
      periods: {
        week: { title: "Acumulado — Semana", labels: ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"], values: [] },
        month: { title: "Acumulado — Mes", labels: ["Sem 1", "Sem 2", "Sem 3", "Sem 4"], values: [] },
        year: { title: "Acumulado — Año", labels: ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"], values: [] },
        all: { title: "Acumulado — Desde el inicio", labels: [], values: [] }
      },
      vendings: []
    };

    let activePeriod = "week";
    let selectedMonthStr = null;
    let selectedYearNum = null;
    let machineChart = null;
    let timelineChart = null;
    let editingVendingId = null;
    let editingCategoryKey = null;
    let editingProductKey = null;
    let pendingDeleteVendingId = null;
    let isDarkMode = localStorage.getItem(THEME_KEY) === "dark";

    const MONTH_NAMES_ES = [
      "enero", "febrero", "marzo", "abril", "mayo", "junio",
      "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
    ];

    function formatMonthTitle(yyyyMm) {
      if (!yyyyMm || !/^\d{4}-\d{2}$/.test(yyyyMm)) return "Acumulado - Mes";
      const [y, m] = yyyyMm.split("-");
      const name = MONTH_NAMES_ES[Number(m) - 1] || m;
      return `Acumulado - Mes (${name} ${y})`;
    }

    function applyThemeUI() {
      document.body.classList.toggle("dark-mode", isDarkMode);
      document.getElementById("themeIcon").textContent = isDarkMode ? "☀️" : "🌙";
      document.getElementById("themeLabel").textContent = isDarkMode ? "Modo claro" : "Modo nocturno";
    }

    function getCssVar(name) {
      return getComputedStyle(document.body).getPropertyValue(name).trim();
    }

    const eurFormatter = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
    function formatEUR(v) { return eurFormatter.format(Number(v) || 0); }
    function escapeHtml(text) {
      return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    }

    const pencilSvg = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>`;
    const wifiSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1.2" fill="currentColor" stroke="none"/></svg>`;

    function getWifiStatusMeta(status) {
      if (status === "Error de conexión") {
        return { cssClass: "status-error", tooltip: "Error de conexión: fallo al establecer o mantener el enlace de red." };
      }
      if (status === "Fuera de línea") {
        return { cssClass: "status-offline", tooltip: "Fuera de línea: la máquina no está configurada o está apagada." };
      }
      return { cssClass: "status-online", tooltip: "En línea: la conexión es correcta y el enlace está activo." };
    }

    const wifiTooltipEl = document.getElementById("wifiTooltip");
    document.addEventListener("mouseover", (e) => {
      const trigger = e.target.closest(".wifi-status-wrap");
      if (!trigger) return;
      wifiTooltipEl.textContent = trigger.getAttribute("data-tooltip") || "";
      wifiTooltipEl.classList.add("visible");
      const rect = trigger.getBoundingClientRect();
      const tipRect = wifiTooltipEl.getBoundingClientRect();
      wifiTooltipEl.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - tipRect.width - 8))}px`;
      wifiTooltipEl.style.top = `${rect.top - tipRect.height - 8 < 8 ? rect.bottom + 8 : rect.top - tipRect.height - 8}px`;
    });
    document.addEventListener("mouseout", (e) => {
      const trigger = e.target.closest(".wifi-status-wrap");
      if (trigger && !trigger.contains(e.relatedTarget)) wifiTooltipEl.classList.remove("visible");
    });

    async function apiCall(path, options = {}) {
      const res = await fetch(path, {
        headers: { "Content-Type": "application/json" },
        ...options
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Error HTTP ${res.status}`);
      }
      return res.json();
    }

    async function loadDashboardFromD1() {
      const note = document.getElementById("syncStatusNote");
      try {
        note.textContent = "Sincronizando con Cloudflare D1...";
        const params = new URLSearchParams();
        if (selectedMonthStr) params.set("month", selectedMonthStr);
        if (selectedYearNum) params.set("year", String(selectedYearNum));
        const qs = params.toString() ? `?${params.toString()}` : "";

        state = await apiCall(`/api/dashboard${qs}`);
        selectedMonthStr = state.meta?.selectedMonth || selectedMonthStr;
        selectedYearNum = state.meta?.selectedYear || selectedYearNum;
        renderAll();
        note.textContent = `Conectado a Cloudflare D1 · Última sincronización: ${new Date().toLocaleTimeString("es-ES")}`;
      } catch (err) {
        note.textContent = `Error al conectar con D1: ${err.message}`;
      }
    }

    function renderDailySales() {
      const l = Number(state.dailySales.laundry) || 0;
      const v = Number(state.dailySales.vending) || 0;
      document.getElementById("dailyTotalDisplay").textContent = formatEUR(l + v);
      document.getElementById("dailyLaundryDisplay").textContent = formatEUR(l);
      document.getElementById("dailyVendingDisplay").textContent = formatEUR(v);
    }

    function drawRoundedRect(ctx, x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }

    function drawMachineBadgeIcon(ctx, type, x, y, size = 14) {
      ctx.save();
      ctx.translate(x, y);
      const strokeColor = type === "Lavadora" ? "#0369a1" : type === "Secadora" ? "#0284c7" : "#047857";
      const fillBg = isDarkMode
        ? (type === "Lavadora" ? "#0c4a6e" : type === "Secadora" ? "#075985" : "#064e3b")
        : (type === "Lavadora" ? "#e0f2fe" : type === "Secadora" ? "#f0f9ff" : "#d1fae5");

      ctx.fillStyle = fillBg;
      ctx.strokeStyle = isDarkMode ? "#7dd3fc" : strokeColor;
      ctx.lineWidth = 1.25;
      drawRoundedRect(ctx, 0, 0, size, size, 3);
      ctx.fill();
      ctx.stroke();

      if (type === "Lavadora") {
        ctx.beginPath();
        ctx.arc(size / 2, size * 0.62, size * 0.23, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = isDarkMode ? "#7dd3fc" : strokeColor;
        ctx.fillRect(size * 0.22, size * 0.16, size * 0.14, size * 0.1);
        ctx.fillRect(size * 0.44, size * 0.16, size * 0.14, size * 0.1);
      } else if (type === "Secadora") {
        ctx.beginPath();
        ctx.arc(size / 2, size * 0.62, size * 0.22, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(size * 0.26, size * 0.22);
        ctx.lineTo(size * 0.74, size * 0.22);
        ctx.stroke();
      } else {
        ctx.strokeRect(size * 0.25, size * 0.2, size * 0.5, size * 0.42);
        ctx.beginPath();
        ctx.moveTo(size * 0.25, size * 0.76);
        ctx.lineTo(size * 0.75, size * 0.76);
        ctx.stroke();
      }
      ctx.restore();
    }

    function getMachineDisplayName(machine, idx = 0) {
      if (machine?.displayName) return machine.displayName;
      const num = String(machine?.numText || "").match(/\d+/)?.[0] || String(idx + 1);
      if (machine?.type === "Lavadora") return `Lavadora ${num}`;
      if (machine?.type === "Secadora") return `Secadora ${num}`;
      return machine?.fullLabel || machine?.numText || `Máquina ${idx + 1}`;
    }

    const machineAxisIconPlugin = {
      id: "machineAxisIconPlugin",
      afterDraw(chart) {
        const yScale = chart.scales.y;
        if (!yScale) return;
        const ctx = chart.ctx;
        const machines = state.monthlyMachineSales || [];
        const iconSize = 14;

        ctx.save();
        ctx.font = "700 11px system-ui, -apple-system, sans-serif";
        ctx.textBaseline = "middle";
        ctx.fillStyle = getCssVar("--chart-label") || "#0f172a";

        machines.forEach((machine, index) => {
          const labelText = getMachineDisplayName(machine, index);
          const yCenter = yScale.getPixelForValue(index);
          const iconX = yScale.left + 2;
          const iconY = yCenter - iconSize / 2;
          drawMachineBadgeIcon(ctx, machine.type, iconX, iconY, iconSize);
          ctx.fillText(labelText, iconX + iconSize + 6, yCenter + 0.5);
        });
        ctx.restore();
      }
    };

    function renderMachineChart() {
      const ctx = document.getElementById("monthlyByMachineChart").getContext("2d");
      const labels = state.monthlyMachineSales.map((m, idx) => getMachineDisplayName(m, idx));
      const values = state.monthlyMachineSales.map((m) => Number(m.amount.toFixed(2)));
      const colors = state.monthlyMachineSales.map((m) =>
        m.type === "Lavadora" ? "#0284c7" : m.type === "Secadora" ? "#0ea5e9" : "#10b981"
      );

      if (machineChart) {
        machineChart.data.labels = labels;
        machineChart.data.datasets[0].data = values;
        machineChart.data.datasets[0].backgroundColor = colors;
        machineChart.update();
        return;
      }

      machineChart = new Chart(ctx, {
        type: "bar",
        data: { labels, datasets: [{ data: values, backgroundColor: colors, borderRadius: 6, maxBarThickness: 20 }] },
        options: {
          indexAxis: "y",
          responsive: true,
          maintainAspectRatio: false,
          layout: { padding: { left: 2, right: 6 } },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                title: (items) => {
                  const idx = items[0]?.dataIndex ?? 0;
                  const m = state.monthlyMachineSales[idx];
                  return getMachineDisplayName(m, idx);
                },
                label: (c) => ` ${formatEUR(c.parsed.x)}`
              }
            }
          },
          scales: {
            x: {
              beginAtZero: true,
              grid: { color: getCssVar("--grid-line") },
              ticks: { callback: (val) => `${val} €` }
            },
            y: {
              afterFit: (scale) => { scale.width = 135; },
              grid: { display: false },
              ticks: { color: "transparent" }
            }
          }
        },
        plugins: [machineAxisIconPlugin]
      });
    }

    function updatePeriodTitleAndNav() {
      const labelEl = document.getElementById("periodLabelText");
      const navEl = document.getElementById("periodNavGroup");
      const prevBtn = document.getElementById("prevPeriodBtn");
      const nextBtn = document.getElementById("nextPeriodBtn");

      if (activePeriod === "month") {
        const curM = state.meta?.currentMonth || "2026-12";
        const selM = selectedMonthStr || curM;
        labelEl.textContent = formatMonthTitle(selM);
        navEl.style.display = "inline-flex";
        prevBtn.disabled = false;
        nextBtn.disabled = selM >= curM;
      } else if (activePeriod === "year") {
        const curY = Number(state.meta?.currentYear) || 2026;
        const selY = Number(selectedYearNum) || curY;
        labelEl.textContent = `Acumulado - Año (${selY})`;
        navEl.style.display = "inline-flex";
        prevBtn.disabled = false;
        nextBtn.disabled = selY >= curY;
      } else {
        labelEl.textContent = state.periods[activePeriod]?.title || "Acumulado";
        navEl.style.display = "none";
      }
    }

    function renderTimelineChart() {
      updatePeriodTitleAndNav();
      const periodData = state.periods[activePeriod] || { labels: [], values: [] };
      const validValues = (periodData.values || []).filter((v) => v !== null && v !== undefined);
      const total = validValues.reduce((a, b) => a + (Number(b) || 0), 0);
      document.getElementById("periodTotalValue").textContent = formatEUR(total);
      document.querySelectorAll(".period-btn").forEach((b) => b.classList.toggle("active", b.dataset.period === activePeriod));

      const ctx = document.getElementById("timelineSalesChart").getContext("2d");
      if (timelineChart) {
        timelineChart.data.labels = periodData.labels;
        timelineChart.data.datasets[0].data = periodData.values;
        timelineChart.update();
        return;
      }

      timelineChart = new Chart(ctx, {
        type: "line",
        data: {
          labels: periodData.labels,
          datasets: [{
            data: periodData.values,
            borderColor: "#0284c7",
            backgroundColor: "rgba(2, 132, 199, 0.14)",
            fill: true,
            tension: 0.3,
            spanGaps: false
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            y: { beginAtZero: true, grid: { color: getCssVar("--grid-line") } },
            x: { grid: { display: false } }
          }
        }
      });
    }

    function stepMonth(delta) {
      const curM = state.meta?.currentMonth || "2026-12";
      const base = selectedMonthStr || curM;
      const [yStr, mStr] = base.split("-");
      const d = new Date(Date.UTC(Number(yStr), Number(mStr) - 1 + delta, 1));
      const candidate = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
      if (delta > 0 && candidate > curM) return;
      selectedMonthStr = candidate;
      loadDashboardFromD1();
    }

    function stepYear(delta) {
      const curY = Number(state.meta?.currentYear) || 2026;
      const base = Number(selectedYearNum) || curY;
      const candidate = base + delta;
      if (delta > 0 && candidate > curY) return;
      selectedYearNum = candidate;
      loadDashboardFromD1();
    }

    function renderVendingInventory() {
      const container = document.getElementById("vendingSectionsContainer");
      if (!state.vendings.length) {
        container.innerHTML = `<div class="vending-subsection"><p class="inv-price">No hay vending machines en D1. Pulsa <strong>+</strong> para crear una.</p></div>`;
        return;
      }

      container.innerHTML = state.vendings.map((vending) => {
        const categories = vending.categories || [];
        const allItems = categories.flatMap((c) => c.items || []);
        const lowItems = allItems.filter((i) => i.stock <= i.minStock);
        const isEditingVending = editingVendingId === vending.id;
        const sim = vending.simConfig || {};
        const wifiMeta = getWifiStatusMeta(sim.simStatus);

        let statusBannerHtml = "";
        if (!categories.length) {
          statusBannerHtml = `
            <div class="sub-empty-banner">
              <span>Sin categorías ni productos configurados.</span>
              <button class="btn mini-btn" type="button" onclick="addSubsectionToVending('${vending.id}')">+ Categoría</button>
            </div>
          `;
        } else if (lowItems.length) {
          statusBannerHtml = `<div class="sub-alert-banner"><span>⚠️</span><span><strong>¡Rellenar!</strong> Stock bajo en: ${lowItems.map((i) => `${escapeHtml(i.name)} (${i.stock} u.)`).join(", ")}.</span></div>`;
        } else {
          statusBannerHtml = `<div class="sub-ok-banner">Inventario por encima del mínimo.</div>`;
        }

        return `
          <div class="vending-subsection">
            <div class="subsection-header">
              <div class="subsection-title-group">
                <span class="wifi-status-wrap" data-tooltip="${escapeHtml(wifiMeta.tooltip)}">
                  <span class="wifi-icon ${wifiMeta.cssClass}">${wifiSvg}</span>
                </span>
                <h3 class="subsection-title">${escapeHtml(vending.name)}</h3>
              </div>
              <div class="subsection-right">
                <span class="inv-price">${allItems.length} / ${MAX_PRODUCTS_PER_VENDING} prod.</span>
                <button class="icon-btn" type="button" onclick="${isEditingVending ? "cancelEditVending()" : `startEditVending('${vending.id}')`}">${pencilSvg}</button>
              </div>
            </div>

            ${isEditingVending ? `
              <div class="vending-edit-panel">
                <div class="sim-grid">
                  <div class="sim-field full-width">
                    <label>Nombre</label>
                    <input id="v-name-${vending.id}" type="text" value="${escapeHtml(vending.name)}" />
                  </div>
                  <div class="sim-field">
                    <label>Tipo de conexión</label>
                    <select id="v-conn-${vending.id}">
                      <option value="SIM 4G / LTE-M" ${sim.connType === "SIM 4G / LTE-M" ? "selected" : ""}>SIM 4G / LTE-M</option>
                      <option value="SIM IoT / NB-IoT" ${sim.connType === "SIM IoT / NB-IoT" ? "selected" : ""}>SIM IoT / NB-IoT</option>
                      <option value="Ethernet / IP local" ${sim.connType === "Ethernet / IP local" ? "selected" : ""}>Ethernet / IP local</option>
                    </select>
                  </div>
                  <div class="sim-field">
                    <label>Estado de conexión</label>
                    <select id="v-status-${vending.id}">
                      <option value="En línea" ${sim.simStatus === "En línea" ? "selected" : ""}>En línea</option>
                      <option value="Fuera de línea" ${sim.simStatus === "Fuera de línea" ? "selected" : ""}>Fuera de línea</option>
                      <option value="Error de conexión" ${sim.simStatus === "Error de conexión" ? "selected" : ""}>Error de conexión</option>
                    </select>
                  </div>
                  <div class="sim-field"><label>ICCID SIM</label><input id="v-iccid-${vending.id}" type="text" value="${escapeHtml(sim.iccid)}" /></div>
                  <div class="sim-field"><label>ID / IMEI</label><input id="v-imei-${vending.id}" type="text" value="${escapeHtml(sim.imei)}" /></div>
                  <div class="sim-field full-width"><label>APN</label><input id="v-apn-${vending.id}" type="text" value="${escapeHtml(sim.apn)}" /></div>
                </div>
                <div class="product-edit-actions">
                  <button class="btn btn-danger-soft mini-btn" type="button" onclick="openDeleteVendingModal('${vending.id}')">Eliminar</button>
                  <div class="edit-save-group">
                    <button class="btn mini-btn" type="button" onclick="cancelEditVending()">Cancelar</button>
                    <button class="btn btn-primary mini-btn" type="button" onclick="saveEditVending('${vending.id}')">Guardar</button>
                  </div>
                </div>
              </div>
            ` : ""}

            ${statusBannerHtml}

            ${categories.map((cat) => {
              const isEditingCat = editingCategoryKey === `${vending.id}::${cat.id}`;
              return `
                <div class="category-block">
                  ${isEditingCat ? `
                    <div class="inline-edit-row">
                      <input id="cat-name-${cat.id}" class="inline-input" type="text" value="${escapeHtml(cat.name)}" />
                      <button class="btn btn-primary mini-btn" type="button" onclick="saveEditCategory('${cat.id}')">Guardar</button>
                      <button class="btn mini-btn" type="button" onclick="cancelEditCategory()">Cancelar</button>
                    </div>
                  ` : `
                    <div class="category-header">
                      <div class="category-label-group">
                        <span class="category-label">${escapeHtml(cat.name)}</span>
                        <button class="icon-btn" type="button" onclick="startEditCategory('${vending.id}', '${cat.id}')">${pencilSvg}</button>
                      </div>
                      <div class="category-actions">
                        <button class="btn mini-btn" type="button" ${allItems.length >= MAX_PRODUCTS_PER_VENDING ? "disabled" : ""} onclick="addProductToCategory('${cat.id}')">+ Producto</button>
                        <button class="icon-btn" type="button" ${categories.length >= MAX_SUBSECTIONS ? "disabled" : ""} onclick="addSubsectionToVending('${vending.id}')">+ Categoría</button>
                      </div>
                    </div>
                  `}
                  <div class="inventory-list">
                    ${(cat.items || []).map((item) => {
                      const isLow = item.stock <= item.minStock;
                      const isEditingProd = editingProductKey === item.id;
                      return `
                        <div class="inv-item ${isLow ? "low-stock" : ""}">
                          <div class="inv-top">
                            <div>
                              <div class="inv-name">${escapeHtml(item.name)}</div>
                              <div class="inv-price">${formatEUR(item.price)}</div>
                            </div>
                            <div class="inv-right-group">
                              <span class="stock-badge">${item.stock} u.</span>
                              <button class="icon-btn" type="button" onclick="startEditProduct('${item.id}')">${pencilSvg}</button>
                            </div>
                          </div>
                          <div class="inv-meta">
                            <span>Mínimo: ${item.minStock} u.</span>
                            ${isLow ? `<span class="inv-low-tag">⚠️ Ir a rellenar</span>` : `<span>OK</span>`}
                          </div>
                          ${isEditingProd ? `
                            <div class="product-edit-form">
                              <div class="product-edit-field full-width"><label>Nombre</label><input id="p-name-${item.id}" type="text" value="${escapeHtml(item.name)}" /></div>
                              <div class="product-edit-field"><label>Precio (€)</label><input id="p-price-${item.id}" type="number" step="0.05" value="${item.price}" /></div>
                              <div class="product-edit-field"><label>Stock</label><input id="p-stock-${item.id}" type="number" value="${item.stock}" /></div>
                              <div class="product-edit-field"><label>Mínimo</label><input id="p-min-${item.id}" type="number" value="${item.minStock}" /></div>
                              <div class="product-edit-actions">
                                <button class="btn btn-danger-soft mini-btn" type="button" onclick="deleteProduct('${item.id}')">Eliminar</button>
                                <div class="edit-save-group">
                                  <button class="btn mini-btn" type="button" onclick="cancelEditProduct()">Cancelar</button>
                                  <button class="btn btn-primary mini-btn" type="button" onclick="saveEditProduct('${item.id}')">Guardar</button>
                                </div>
                              </div>
                            </div>
                          ` : ""}
                        </div>
                      `;
                    }).join("")}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `;
      }).join("");
    }

    function renderAll() {
      renderDailySales();
      renderMachineChart();
      renderTimelineChart();
      renderVendingInventory();
    }

    function startEditVending(id) { editingVendingId = id; renderVendingInventory(); }
    function cancelEditVending() { editingVendingId = null; renderVendingInventory(); }
    async function saveEditVending(id) {
      await apiCall(`/api/vendings/${encodeURIComponent(id)}`, {
        method: "PUT",
        body: JSON.stringify({
          name: document.getElementById(`v-name-${id}`).value.trim(),
          simConfig: {
            connType: document.getElementById(`v-conn-${id}`).value,
            simStatus: document.getElementById(`v-status-${id}`).value,
            iccid: document.getElementById(`v-iccid-${id}`).value.trim(),
            imei: document.getElementById(`v-imei-${id}`).value.trim(),
            apn: document.getElementById(`v-apn-${id}`).value.trim()
          }
        })
      });
      editingVendingId = null;
      await loadDashboardFromD1();
    }

    function openDeleteVendingModal(id) {
      const v = state.vendings.find((x) => x.id === id);
      if (!v) return;
      pendingDeleteVendingId = id;
      document.getElementById("deleteModalMessage").innerHTML = `Estás a punto de eliminar <strong>«${escapeHtml(v.name)}»</strong> de D1. Este cambio es permanente.`;
      document.getElementById("deleteVendingModal").classList.add("open");
    }

    document.getElementById("cancelDeleteVendingBtn").addEventListener("click", () => {
      pendingDeleteVendingId = null;
      document.getElementById("deleteVendingModal").classList.remove("open");
    });

    document.getElementById("confirmDeleteVendingBtn").addEventListener("click", async () => {
      if (!pendingDeleteVendingId) return;
      await apiCall(`/api/vendings/${encodeURIComponent(pendingDeleteVendingId)}`, { method: "DELETE" });
      pendingDeleteVendingId = null;
      editingVendingId = null;
      document.getElementById("deleteVendingModal").classList.remove("open");
      await loadDashboardFromD1();
    });

    function startEditCategory(vId, cId) { editingCategoryKey = `${vId}::${cId}`; renderVendingInventory(); }
    function cancelEditCategory() { editingCategoryKey = null; renderVendingInventory(); }
    async function saveEditCategory(cId) {
      await apiCall(`/api/categories/${encodeURIComponent(cId)}`, {
        method: "PUT",
        body: JSON.stringify({ name: document.getElementById(`cat-name-${cId}`).value.trim() })
      });
      editingCategoryKey = null;
      await loadDashboardFromD1();
    }

    async function addSubsectionToVending(vId) {
      await apiCall(`/api/vendings/${encodeURIComponent(vId)}/categories`, { method: "POST" });
      await loadDashboardFromD1();
    }

    async function addProductToCategory(cId) {
      await apiCall(`/api/categories/${encodeURIComponent(cId)}/products`, { method: "POST" });
      await loadDashboardFromD1();
    }

    function startEditProduct(pId) { editingProductKey = pId; renderVendingInventory(); }
    function cancelEditProduct() { editingProductKey = null; renderVendingInventory(); }
    async function saveEditProduct(pId) {
      await apiCall(`/api/products/${encodeURIComponent(pId)}`, {
        method: "PUT",
        body: JSON.stringify({
          name: document.getElementById(`p-name-${pId}`).value.trim(),
          price: Number(document.getElementById(`p-price-${pId}`).value),
          stock: Number(document.getElementById(`p-stock-${pId}`).value),
          minStock: Number(document.getElementById(`p-min-${pId}`).value)
        })
      });
      editingProductKey = null;
      await loadDashboardFromD1();
    }

    async function deleteProduct(pId) {
      await apiCall(`/api/products/${encodeURIComponent(pId)}`, { method: "DELETE" });
      editingProductKey = null;
      await loadDashboardFromD1();
    }

    document.getElementById("addVendingMachineBtn").addEventListener("click", () => {
      const n = state.vendings.length + 1;
      const suffix = String(n).padStart(3, "0");
      document.getElementById("newVendingName").value = `Vending #${n}`;
      document.getElementById("newVendingIccid").value = `8934070192837465${suffix}`;
      document.getElementById("newVendingImei").value = `358912094411${suffix}`;
      document.getElementById("newVendingApn").value = "cleo-m2m.iot.es";
      document.getElementById("addVendingModal").classList.add("open");
    });

    document.getElementById("cancelAddVendingBtn").addEventListener("click", () => {
      document.getElementById("addVendingModal").classList.remove("open");
    });

    document.getElementById("addVendingForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const catVal = document.getElementById("newVendingCategory").value.trim();
      await apiCall("/api/vendings", {
        method: "POST",
        body: JSON.stringify({
          name: document.getElementById("newVendingName").value.trim(),
          simConfig: {
            connType: document.getElementById("newVendingConnType").value,
            simStatus: document.getElementById("newVendingSimStatus").value,
            iccid: document.getElementById("newVendingIccid").value.trim(),
            imei: document.getElementById("newVendingImei").value.trim(),
            apn: document.getElementById("newVendingApn").value.trim()
          },
          createInitialCategory: Boolean(catVal),
          categoryName: catVal || "Categoría",
          product: { name: "Producto 1", price: 1.5, stock: 6, minStock: 4 }
        })
      });
      document.getElementById("addVendingModal").classList.remove("open");
      await loadDashboardFromD1();
    });

    document.getElementById("themeToggleBtn").addEventListener("click", () => {
      isDarkMode = !isDarkMode;
      localStorage.setItem(THEME_KEY, isDarkMode ? "dark" : "light");
      applyThemeUI();
      renderMachineChart();
      renderTimelineChart();
    });

    document.querySelectorAll(".period-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        activePeriod = btn.dataset.period;
        renderTimelineChart();
      });
    });

    document.getElementById("prevPeriodBtn").addEventListener("click", () => {
      if (activePeriod === "month") stepMonth(-1);
      if (activePeriod === "year") stepYear(-1);
    });

    document.getElementById("nextPeriodBtn").addEventListener("click", () => {
      if (activePeriod === "month") stepMonth(1);
      if (activePeriod === "year") stepYear(1);
    });

    document.getElementById("refreshBtn").addEventListener("click", loadDashboardFromD1);

    applyThemeUI();
    loadDashboardFromD1();
  </script>
</body>
</html>
