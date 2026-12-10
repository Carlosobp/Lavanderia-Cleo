// ======================================================================
// Lavandería Cleo — Worker (API + D1)
// ======================================================================

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      const { pathname, searchParams } = url;
      const method = request.method;
      let match;

      // --- Lectura ---
      if (pathname === "/api/dashboard" && method === "GET") return await handleDashboard(env);
      if (pathname === "/api/inventory" && method === "GET") return await handleInventory(env);
      if (pathname === "/api/reports" && method === "GET") return await handleReports(searchParams, env);

      // --- Máquinas ---
      if (pathname === "/api/machines" && method === "POST") return await createMachine(request, env);

      match = pathname.match(/^\/api\/machines\/([^/]+)\/(retire|restore)$/);
      if (match && method === "POST") {
        return await setMachineRetired(decodeURIComponent(match[1]), match[2] === "retire", env);
      }

      match = pathname.match(/^\/api\/machines\/([^/]+)$/);
      if (match && method === "PUT") return await updateMachine(decodeURIComponent(match[1]), request, env);
      if (match && method === "DELETE") return await deleteMachine(decodeURIComponent(match[1]), request, env);

      // --- Productos de vending ---
      match = pathname.match(/^\/api\/vending\/([^/]+)\/products$/);
      if (match && method === "POST") return await createProduct(decodeURIComponent(match[1]), request, env);

      // --- Categorías de vending ---
      match = pathname.match(/^\/api\/vending\/([^/]+)\/categories$/);
      if (match && method === "POST") return await createCategory(decodeURIComponent(match[1]), request, env);

      match = pathname.match(/^\/api\/categories\/([^/]+)$/);
      if (match && method === "PUT") return await updateCategory(decodeURIComponent(match[1]), request, env);
      if (match && method === "DELETE") return await deleteCategory(decodeURIComponent(match[1]), env);

      match = pathname.match(/^\/api\/products\/([^/]+)\/adjust$/);
      if (match && method === "POST") return await adjustProduct(decodeURIComponent(match[1]), request, env);

      match = pathname.match(/^\/api\/products\/([^/]+)$/);
      if (match && method === "PUT") return await updateProduct(decodeURIComponent(match[1]), request, env);
      if (match && method === "DELETE") return await deleteProduct(decodeURIComponent(match[1]), request, env);

      return new Response("Not Found", { status: 404 });
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      return jsonResponse({ error: err.message }, status);
    }
  }
};

// ======================================================================
// Utilidades generales
// ======================================================================

const MAX_SLOTS = 60;      // casillas (productos distintos) por máquina vending
const SLOT_CAPACITY = 10;  // unidades máximas por casilla

const TYPE_BY_DIGIT = { "0": "Lavadora", "1": "Secadora", "2": "Vending" };
const NUM_PREFIX = { Lavadora: "L#", Secadora: "S#", Vending: "#" };
const TYPE_ORDER = { Lavadora: 1, Secadora: 2, Vending: 3 };
const CONN_STATUSES = ["En línea", "Fuera de línea", "Error de conexión"];
const DEC_REASONS = ["Caducado", "Dañado", "Ajuste de inventario"];
const MONTH_NAMES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const MONTH_COLS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" }
  });
}

function csvCell(val) {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function readJson(request) {
  try {
    return await request.json();
  } catch (_) {
    throw new HttpError(400, "El cuerpo de la petición no es JSON válido.");
  }
}

function toInt(value) {
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
}

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;

// Usuario autenticado por Cloudflare Access (vacío mientras no haya login)
function userEmail(request) {
  return request.headers.get("Cf-Access-Authenticated-User-Email") || null;
}

// Lista blanca de caracteres para nombres: letras (con acentos), números,
// espacios y . , ' & ( ) - / # + %. Las consultas usan parámetros (bind),
// así que esto es una capa extra de defensa, no la única.
const SAFE_NAME = /^[\p{L}\p{N} .,'&()\-\/#+%]+$/u;

function cleanName(value, maxLength, label, optional = false) {
  const name = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!name) {
    if (optional) return "";
    throw new HttpError(400, `${label} no puede estar vacío.`);
  }
  if (name.length > maxLength) {
    throw new HttpError(400, `${label} no puede tener más de ${maxLength} caracteres.`);
  }
  if (!SAFE_NAME.test(name)) {
    throw new HttpError(400, `${label} contiene caracteres no permitidos. Usa solo letras, números, espacios y . , ' & ( ) - / # + %`);
  }
  return name;
}

function cleanConnStatus(value) {
  const status = String(value || "En línea");
  if (!CONN_STATUSES.includes(status)) throw new HttpError(400, "Estado de conexión no válido.");
  return status;
}

// ======================================================================
// Zona horaria de Madrid
// Las fechas se guardan en UTC. España usa UTC+1 en invierno y UTC+2 en
// verano (del último domingo de marzo al último domingo de octubre, 01:00 UTC).
// ======================================================================

function lastSundayUtc(year, monthIndex) {
  const d = new Date(Date.UTC(year, monthIndex + 1, 0)); // último día del mes
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  d.setUTCHours(1, 0, 0, 0);
  return d.getTime();
}

function madridOffsetHours(utcMs) {
  const year = new Date(utcMs).getUTCFullYear();
  return utcMs >= lastSundayUtc(year, 2) && utcMs < lastSundayUtc(year, 9) ? 2 : 1;
}

// Fecha y hora local de Madrid para un instante UTC
function madridParts(utcMs = Date.now()) {
  const local = new Date(utcMs + madridOffsetHours(utcMs) * 3600000);
  return {
    y: local.getUTCFullYear(),
    m: local.getUTCMonth() + 1,
    d: local.getUTCDate(),
    hh: local.getUTCHours(),
    mi: local.getUTCMinutes(),
    ss: local.getUTCSeconds()
  };
}

// Medianoche local de Madrid (y-m-d 00:00:00) expresada en UTC
function madridMidnightUtcMs(y, m, d) {
  const naive = Date.UTC(y, m - 1, d);
  return naive - madridOffsetHours(naive - 2 * 3600000) * 3600000;
}

const pad = (n) => String(n).padStart(2, "0");

function toSqlUtc(ms) {
  return new Date(ms).toISOString().slice(0, 19).replace("T", " ");
}

function ymd(p) {
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

// "2026-12-10 15:30:00" (UTC) -> "10/12/2026 16:30" (Madrid)
function formatMadrid(sqlUtc) {
  const ms = Date.parse(String(sqlUtc).replace(" ", "T") + "Z");
  if (Number.isNaN(ms)) return String(sqlUtc || "");
  const p = madridParts(ms);
  return `${pad(p.d)}/${pad(p.m)}/${p.y} ${pad(p.hh)}:${pad(p.mi)}`;
}

// Expresión SQL que convierte una columna UTC a hora de Madrid
function madridSql(col) {
  return `datetime(${col}, CASE
    WHEN ${col} >= date(strftime('%Y', ${col}) || '-03-25', 'weekday 0') || ' 01:00:00'
     AND ${col} <  date(strftime('%Y', ${col}) || '-10-25', 'weekday 0') || ' 01:00:00'
    THEN '+2 hours' ELSE '+1 hours' END)`;
}

// ======================================================================
// Dashboard (ventas)
// Lee el resumen mensual (sales_monthly) en lugar de recorrer todas las
// ventas, y solo consulta sales_events para el último mes y medio.
// ======================================================================

async function handleDashboard(env) {
  const db = env.DB;
  const now = madridParts();
  const currentMonth = `${now.y}-${pad(now.m)}`;
  const todayStr = ymd(now);

  // Desde el día 1 del mes actual o desde hace 6 días, lo que sea anterior
  const weekStartMs = madridMidnightUtcMs(now.y, now.m, now.d) - 6 * 86400000;
  const monthStartMs = madridMidnightUtcMs(now.y, now.m, 1);
  const rangeStart = toSqlUtc(Math.min(weekStartMs, monthStartMs) - 2 * 86400000);

  const [machinesRes, monthlyRes, recentRes] = await db.batch([
    db.prepare(`
      SELECT id, name, machine_type, COALESCE(conn_status, 'En línea') AS conn_status,
             retired_at, COALESCE(sort_order, 0) AS sort_order
      FROM machines
    `),
    db.prepare(`SELECT month, machine_id, total_eur, operations FROM sales_monthly`),
    db.prepare(`
      SELECT
        date(${madridSql("s.occurred_at")}) AS day,
        COALESCE(s.machine_type, m.machine_type) AS machine_type,
        SUM(s.amount_eur) AS total
      FROM sales_events s
      LEFT JOIN machines m ON m.id = s.machine_id
      WHERE s.occurred_at >= ?
      GROUP BY day, COALESCE(s.machine_type, m.machine_type)
    `).bind(rangeStart)
  ]);

  // --- Totales por máquina y series largas desde el resumen mensual ---
  const perMachine = new Map();
  const perMonth = new Map();
  const perYear = new Map();
  let totalHistoricalEur = 0;
  let firstYear = now.y;

  for (const r of monthlyRes.results || []) {
    const total = Number(r.total_eur || 0);
    const ops = Number(r.operations || 0);
    if (ops <= 0 && Math.abs(total) < 0.005) continue;

    const pm = perMachine.get(r.machine_id) || { total: 0, ops: 0, month: 0 };
    pm.total += total;
    pm.ops += ops;
    if (r.month === currentMonth) pm.month += total;
    perMachine.set(r.machine_id, pm);

    perMonth.set(r.month, (perMonth.get(r.month) || 0) + total);
    const y = Number(String(r.month).slice(0, 4));
    perYear.set(y, (perYear.get(y) || 0) + total);
    if (y < firstYear) firstYear = y;
    totalHistoricalEur += total;
  }

  const machines = (machinesRes.results || [])
    .map((m) => {
      const pm = perMachine.get(m.id) || { total: 0, ops: 0, month: 0 };
      return {
        machine_id: m.id,
        machine_name: m.name,
        machine_type: m.machine_type,
        conn_status: m.conn_status,
        retired: !!m.retired_at,
        retired_at: m.retired_at,
        lifecycle_status: m.retired_at ? "Retirada" : "Activa",
        month_eur: round2(pm.month),
        total_eur: round2(pm.total),
        total_operations: pm.ops,
        sort_order: m.sort_order
      };
    })
    .sort((a, b) =>
      (TYPE_ORDER[a.machine_type] || 4) - (TYPE_ORDER[b.machine_type] || 4) ||
      a.sort_order - b.sort_order ||
      String(a.machine_id).localeCompare(String(b.machine_id))
    );

  const allSeries = [];
  for (let y = firstYear; y <= now.y; y++) {
    allSeries.push({ label: String(y), value: round2(perYear.get(y)) });
  }

  const yearSeries = [];
  for (let m = 1; m <= now.m; m++) {
    yearSeries.push({ label: MONTH_NAMES[m - 1], value: round2(perMonth.get(`${now.y}-${pad(m)}`)) });
  }

  // --- Hoy, semana y mes desde las ventas recientes ---
  const perDay = new Map();
  let laundryAndDryers = 0;
  let vendingToday = 0;
  for (const r of recentRes.results || []) {
    const total = Number(r.total || 0);
    perDay.set(r.day, (perDay.get(r.day) || 0) + total);
    if (r.day === todayStr) {
      if (r.machine_type === "Vending") vendingToday += total;
      else laundryAndDryers += total;
    }
  }

  const weekSeries = [];
  for (let i = 6; i >= 0; i--) {
    const p = madridParts(madridMidnightUtcMs(now.y, now.m, now.d) - i * 86400000 + 12 * 3600000);
    const key = ymd(p);
    weekSeries.push({ label: key, value: round2(perDay.get(key)) });
  }

  const monthSeries = [];
  for (let d = 1; d <= now.d; d++) {
    monthSeries.push({ label: pad(d), value: round2(perDay.get(`${currentMonth}-${pad(d)}`)) });
  }

  return jsonResponse({
    today: {
      total: round2(laundryAndDryers + vendingToday),
      laundryAndDryers: round2(laundryAndDryers),
      vending: round2(vendingToday)
    },
    totalHistoricalEur: round2(totalHistoricalEur),
    monthlyByMachine: machines,
    series: { week: weekSeries, month: monthSeries, year: yearSeries, all: allSeries },
    period: { firstYear, currentYear: now.y, currentMonth: now.m, today: todayStr }
  });
}

// ======================================================================
// Inventario (consulta ligera, se recarga tras cada cambio de stock)
// ======================================================================

async function handleInventory(env) {
  const db = env.DB;

  const [invRes, catRes] = await db.batch([
    db.prepare(`
      SELECT
        m.id AS machine_id,
        m.name AS machine_name,
        COALESCE(m.conn_status, 'En línea') AS conn_status,
        vp.id AS product_id,
        vp.name AS product_name,
        vp.price_eur,
        vp.stock_units AS stock,
        vp.min_stock_units AS min_stock,
        vp.max_stock_units AS max_stock,
        vp.category_id,
        vc.name AS category_name
      FROM machines m
      LEFT JOIN vending_products vp ON vp.vending_id = m.id
      LEFT JOIN vending_categories vc ON vc.id = vp.category_id
      WHERE m.machine_type = 'Vending' AND m.retired_at IS NULL
      ORDER BY COALESCE(m.sort_order, 0) ASC, m.id ASC, COALESCE(vc.sort_order, 0) ASC, vp.name ASC, vp.id ASC
    `),
    db.prepare(`
      SELECT id, vending_id, name
      FROM vending_categories
      ORDER BY vending_id ASC, COALESCE(sort_order, 0) ASC, name ASC
    `)
  ]);

  const map = new Map();
  for (const r of invRes.results || []) {
    if (!map.has(r.machine_id)) {
      map.set(r.machine_id, {
        machine_id: r.machine_id,
        machine_name: r.machine_name,
        conn_status: r.conn_status,
        categories: [],
        items: []
      });
    }
    if (r.product_id) {
      map.get(r.machine_id).items.push({
        product_id: r.product_id,
        product_name: r.product_name,
        price_eur: Number(r.price_eur || 0),
        stock: Number(r.stock || 0),
        min_stock: Number(r.min_stock || 0),
        max_stock: Number(r.max_stock || SLOT_CAPACITY),
        category_id: r.category_id,
        category_name: r.category_name || ""
      });
    }
  }
  for (const c of catRes.results || []) {
    if (map.has(c.vending_id)) map.get(c.vending_id).categories.push({ id: c.id, name: c.name });
  }

  return jsonResponse({ vending: Array.from(map.values()) });
}

// ======================================================================
// Reportes
// ======================================================================

function buildReportResponse(title, filename, headers, rows, format) {
  if (format === "json") return jsonResponse({ title, filename, headers, rows });

  const lines = [headers.join(",")];
  for (const r of rows) lines.push(r.map((cell) => csvCell(cell)).join(","));

  return new Response("\uFEFF" + lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`
    }
  });
}

function parseYear(value, fallback) {
  const y = toInt(value);
  return y && y >= 2000 && y <= 2100 ? y : fallback;
}

async function loadMachinesForReport(db) {
  const res = await db.prepare(`
    SELECT id, name, machine_type, COALESCE(conn_status, 'En línea') AS conn_status,
           retired_at, COALESCE(sort_order, 0) AS sort_order
    FROM machines
  `).all();
  return (res.results || []).sort((a, b) =>
    (TYPE_ORDER[a.machine_type] || 4) - (TYPE_ORDER[b.machine_type] || 4) ||
    a.sort_order - b.sort_order ||
    String(a.id).localeCompare(String(b.id))
  );
}

async function handleReports(searchParams, env) {
  const db = env.DB;
  const now = madridParts();
  const mode = (searchParams.get("mode") || "total").toLowerCase();
  const format = (searchParams.get("format") || "csv").toLowerCase();

  if (mode === "inventory") return await inventoryReport(searchParams, env, format);

  const machines = await loadMachinesForReport(db);
  const baseHeaders = ["maquina", "tipo", "estado", "conexion", "operaciones"];
  const baseCols = (m, ops) => [m.name, m.machine_type, m.retired_at ? "Retirada" : "Activa", m.conn_status, ops];

  if (mode === "month") {
    const y = parseYear(searchParams.get("year"), now.y);
    const mo = Math.min(12, Math.max(1, toInt(searchParams.get("month")) || now.m));
    const ym = `${y}-${pad(mo)}`;

    const res = await db.prepare(`SELECT machine_id, total_eur, operations FROM sales_monthly WHERE month = ?`).bind(ym).all();
    const byMachine = new Map((res.results || []).map((r) => [r.machine_id, r]));

    const rows = machines
      .filter((m) => !m.retired_at || byMachine.has(m.id))
      .map((m) => {
        const r = byMachine.get(m.id);
        return [...baseCols(m, Number(r?.operations || 0)), round2(r?.total_eur).toFixed(2)];
      });

    return buildReportResponse(`Reporte mensual (${ym})`, `reporte-lavanderia-cleo-${ym}.csv`, [...baseHeaders, "total_eur"], rows, format);
  }

  if (mode === "year") {
    const y = parseYear(searchParams.get("year"), now.y);
    const res = await db.prepare(`
      SELECT machine_id, month, total_eur, operations FROM sales_monthly WHERE month >= ? AND month <= ?
    `).bind(`${y}-01`, `${y}-12`).all();

    const data = new Map();
    for (const r of res.results || []) {
      const entry = data.get(r.machine_id) || { ops: 0, months: Array(12).fill(0) };
      entry.ops += Number(r.operations || 0);
      entry.months[Number(String(r.month).slice(5, 7)) - 1] += Number(r.total_eur || 0);
      data.set(r.machine_id, entry);
    }

    const rows = machines
      .filter((m) => !m.retired_at || data.has(m.id))
      .map((m) => {
        const e = data.get(m.id) || { ops: 0, months: Array(12).fill(0) };
        const total = e.months.reduce((a, b) => a + b, 0);
        return [...baseCols(m, e.ops), ...e.months.map((v) => round2(v).toFixed(2)), round2(total).toFixed(2)];
      });

    const headers = [...baseHeaders, ...MONTH_COLS.map((c) => `${c}_${y}`), "total_eur"];
    return buildReportResponse(`Reporte anual ${y} (mes a mes + total)`, `reporte-lavanderia-cleo-${y}.csv`, headers, rows, format);
  }

  // Total histórico: año por año + total
  const res = await db.prepare(`SELECT machine_id, month, total_eur, operations FROM sales_monthly`).all();
  let firstYear = now.y;
  const data = new Map();
  for (const r of res.results || []) {
    const y = Number(String(r.month).slice(0, 4));
    if (y < firstYear) firstYear = y;
    const entry = data.get(r.machine_id) || { ops: 0, years: new Map() };
    entry.ops += Number(r.operations || 0);
    entry.years.set(y, (entry.years.get(y) || 0) + Number(r.total_eur || 0));
    data.set(r.machine_id, entry);
  }

  const years = [];
  for (let y = firstYear; y <= now.y; y++) years.push(y);

  const rows = machines.map((m) => {
    const e = data.get(m.id) || { ops: 0, years: new Map() };
    const values = years.map((y) => e.years.get(y) || 0);
    return [...baseCols(m, e.ops), ...values.map((v) => round2(v).toFixed(2)), round2(values.reduce((a, b) => a + b, 0)).toFixed(2)];
  });

  const headers = [...baseHeaders, ...years.map((y) => `ventas_${y}`), "total_eur"];
  return buildReportResponse(
    `Reporte histórico total (${firstYear}–${now.y})`,
    "reporte-lavanderia-cleo-total.csv",
    headers,
    rows,
    format
  );
}

const MOVEMENT_LABELS = {
  create: "Alta de producto",
  edit: "Edición",
  delete: "Baja de producto",
  refill: "Relleno completo",
  inc: "Relleno parcial",
  dec: "Retiro de unidad"
};

async function inventoryReport(searchParams, env, format) {
  const db = env.DB;
  const now = madridParts();
  const dateRe = /^(\d{4})-(\d{2})-(\d{2})$/;

  const fromMatch = String(searchParams.get("from") || "").match(dateRe);
  const toMatch = String(searchParams.get("to") || "").match(dateRe);
  const from = fromMatch ? fromMatch.slice(1).map(Number) : [now.y, now.m, 1];
  const to = toMatch ? toMatch.slice(1).map(Number) : [now.y, now.m, now.d];

  const fromUtc = toSqlUtc(madridMidnightUtcMs(from[0], from[1], from[2]));
  const toUtc = toSqlUtc(madridMidnightUtcMs(to[0], to[1], to[2]) + 86400000); // fin del día "hasta"
  if (fromUtc >= toUtc) throw new HttpError(400, "La fecha inicial debe ser anterior o igual a la final.");

  const kind = searchParams.get("kind") || "all";
  const typeFilter = {
    all: null,
    refill: ["refill", "inc"],
    removal: ["dec"]
  }[kind] || null;

  const machineId = String(searchParams.get("machine") || "");
  const conditions = ["created_at >= ?", "created_at < ?"];
  const params = [fromUtc, toUtc];
  if (machineId) {
    conditions.push("machine_id = ?");
    params.push(machineId);
  }
  if (typeFilter) {
    conditions.push(`movement_type IN (${typeFilter.map(() => "?").join(", ")})`);
    params.push(...typeFilter);
  }

  const res = await db.prepare(`
    SELECT created_at, machine_name, product_name, movement_type, qty_before, qty_after, delta, reason, user_email
    FROM inventory_movements
    WHERE ${conditions.join(" AND ")}
    ORDER BY created_at ASC
    LIMIT 5000
  `).bind(...params).all();

  const rows = (res.results || []).map((r) => [
    formatMadrid(r.created_at),
    r.machine_name || "",
    r.product_name || "",
    MOVEMENT_LABELS[r.movement_type] || r.movement_type,
    r.qty_before ?? "",
    r.qty_after ?? "",
    r.delta > 0 ? `+${r.delta}` : (r.delta ?? ""),
    r.reason || "",
    r.user_email || "Sin usuario"
  ]);

  const label = `${pad(from[2])}/${pad(from[1])}/${from[0]} – ${pad(to[2])}/${pad(to[1])}/${to[0]}`;
  const kindLabel = { refill: " · solo rellenos", removal: " · solo retiros" }[kind] || "";

  return buildReportResponse(
    `Movimientos de inventario (${label})${kindLabel}`,
    `inventario-lavanderia-cleo-${ymd({ y: from[0], m: from[1], d: from[2] })}_${ymd({ y: to[0], m: to[1], d: to[2] })}.csv`,
    ["fecha", "maquina", "producto", "movimiento", "antes", "despues", "cambio", "motivo", "usuario"],
    rows,
    format
  );
}

// ======================================================================
// Historial de inventario
// ======================================================================

function movementStatement(db, request, mv, onlyIfChanged = false) {
  return db.prepare(`
    INSERT INTO inventory_movements
      (id, machine_id, machine_name, product_id, product_name, movement_type,
       qty_before, qty_after, delta, reason, user_email)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE ${onlyIfChanged ? "changes() > 0" : "1"}
  `).bind(
    `mv-${crypto.randomUUID()}`,
    mv.machine_id,
    mv.machine_name,
    mv.product_id,
    mv.product_name,
    mv.type,
    mv.before,
    mv.after,
    mv.after - mv.before,
    mv.reason || null,
    userEmail(request)
  );
}

async function loadProductWithMachine(db, productId) {
  const row = await db.prepare(`
    SELECT vp.*, m.name AS machine_name, m.retired_at
    FROM vending_products vp
    JOIN machines m ON m.id = vp.vending_id
    WHERE vp.id = ?
  `).bind(productId).first();
  if (!row) throw new HttpError(404, "No se encontró el producto.");
  return row;
}

function assertNotRetired(machine) {
  if (machine.retired_at) {
    throw new HttpError(400, "La máquina está retirada. Restáurala para modificar su inventario.");
  }
}

// ======================================================================
// Máquinas
// ======================================================================

async function createMachine(request, env) {
  const db = env.DB;
  const body = await readJson(request);

  const id = String(body.id || "").trim();
  if (!/^\d{2}-\d{4}-\d{4}$/.test(id)) {
    throw new HttpError(400, "El ID debe tener el formato xx-yyyy-zzzz (10 dígitos).");
  }

  const machineType = TYPE_BY_DIGIT[id[0]];
  if (!machineType) {
    throw new HttpError(400, "El ID debe empezar por 0 (Lavadora), 1 (Secadora) o 2 (Vending).");
  }

  const connStatus = cleanConnStatus(body.conn_status);
  let name = cleanName(body.name, 60, "El nombre de la máquina", true);

  const exists = await db.prepare("SELECT 1 FROM machines WHERE id = ?").bind(id).first();
  if (exists) throw new HttpError(409, "Ya existe una máquina con ese ID.");

  const sameTypeRes = await db
    .prepare("SELECT name, num_text, sort_order FROM machines WHERE machine_type = ?")
    .bind(machineType)
    .all();

  const nameRegex = new RegExp(`^${machineType}\\s+(\\d+)$`, "i");
  let maxNameNumber = 0;
  let maxNumText = 0;
  let maxSort = 0;
  for (const r of sameTypeRes.results || []) {
    const byName = String(r.name || "").trim().match(nameRegex);
    if (byName) maxNameNumber = Math.max(maxNameNumber, Number(byName[1]));
    const byNum = String(r.num_text || "").match(/(\d+)\s*$/);
    if (byNum) maxNumText = Math.max(maxNumText, Number(byNum[1]));
    maxSort = Math.max(maxSort, Number(r.sort_order || 0));
  }

  if (!name) name = `${machineType} ${maxNameNumber + 1}`;
  const numText = `${NUM_PREFIX[machineType]}${maxNumText + 1}`;

  await db
    .prepare("INSERT INTO machines (id, num_text, name, machine_type, conn_status, sort_order) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(id, numText, name, machineType, connStatus, maxSort + 1)
    .run();

  return jsonResponse({ ok: true, id, name, machine_type: machineType }, 201);
}

async function updateMachine(machineId, request, env) {
  const db = env.DB;
  const body = await readJson(request);
  const name = cleanName(body.name, 60, "El nombre de la máquina");
  const connStatus = cleanConnStatus(body.conn_status);

  const res = await db
    .prepare("UPDATE machines SET name = ?, conn_status = ? WHERE id = ?")
    .bind(name, connStatus, machineId)
    .run();
  if (!res.meta || res.meta.changes === 0) throw new HttpError(404, "No se encontró la máquina.");

  return jsonResponse({ ok: true, id: machineId, name, conn_status: connStatus });
}

async function setMachineRetired(machineId, retire, env) {
  const db = env.DB;
  const sql = retire
    ? "UPDATE machines SET retired_at = datetime('now') WHERE id = ? AND retired_at IS NULL"
    : "UPDATE machines SET retired_at = NULL WHERE id = ? AND retired_at IS NOT NULL";

  const res = await db.prepare(sql).bind(machineId).run();
  if (!res.meta || res.meta.changes === 0) {
    const exists = await db.prepare("SELECT 1 FROM machines WHERE id = ?").bind(machineId).first();
    if (!exists) throw new HttpError(404, "No se encontró la máquina.");
    throw new HttpError(409, retire ? "La máquina ya estaba retirada." : "La máquina no estaba retirada.");
  }
  return jsonResponse({ ok: true, id: machineId, retired: retire });
}

// Solo se puede eliminar una máquina sin ventas registradas (por ejemplo,
// creada por error). Si tiene ventas hay que retirarla, para no perder historial.
async function deleteMachine(machineId, request, env) {
  const db = env.DB;

  const machine = await db.prepare("SELECT id, name FROM machines WHERE id = ?").bind(machineId).first();
  if (!machine) throw new HttpError(404, "No se encontró la máquina.");

  const sales = await db
    .prepare("SELECT COALESCE(SUM(operations), 0) AS ops FROM sales_monthly WHERE machine_id = ?")
    .bind(machineId)
    .first();
  if (Number(sales?.ops || 0) > 0) {
    throw new HttpError(409, "Esta máquina tiene ventas registradas y no se puede eliminar. Usa «Retirar» para conservar su historial.");
  }

  await db.batch([
    db.prepare(`
      INSERT INTO inventory_movements
        (id, machine_id, machine_name, product_id, product_name, movement_type, qty_before, qty_after, delta, reason, user_email)
      SELECT 'mv-' || lower(hex(randomblob(16))), vending_id, ?, id, name, 'delete', stock_units, 0, -stock_units, 'Máquina eliminada', ?
      FROM vending_products WHERE vending_id = ?
    `).bind(machine.name, userEmail(request), machineId),
    db.prepare("DELETE FROM vending_products WHERE vending_id = ?").bind(machineId),
    db.prepare("DELETE FROM vending_categories WHERE vending_id = ?").bind(machineId),
    db.prepare("DELETE FROM machines WHERE id = ?").bind(machineId)
  ]);

  return jsonResponse({ ok: true, id: machineId });
}

// ======================================================================
// Productos
// ======================================================================

function parseProduct(body) {
  const name = cleanName(body.name, 60, "El nombre del producto");

  const price = Number(body.price_eur);
  if (!Number.isFinite(price) || price < 0 || price > 1000) {
    throw new HttpError(400, "El precio debe ser un número entre 0 y 1000.");
  }

  const max = toInt(body.max_stock_units);
  if (max === null || max < 1 || max > SLOT_CAPACITY) {
    throw new HttpError(400, `El stock máximo debe ser un número entero entre 1 y ${SLOT_CAPACITY}.`);
  }

  const stock = toInt(body.stock_units);
  if (stock === null || stock < 0 || stock > max) {
    throw new HttpError(400, "El stock actual debe estar entre 0 y el stock máximo.");
  }

  const min = toInt(body.min_stock_units);
  if (min === null || min < 0 || min > max) {
    throw new HttpError(400, "El stock mínimo debe estar entre 0 y el stock máximo.");
  }

  return { name, price: round2(price), stock, min, max, categoryId: String(body.category_id || "").trim() };
}

// Comprueba que la categoría elegida pertenece a la máquina.
async function resolveCategory(db, vendingId, categoryId) {
  if (!categoryId) throw new HttpError(400, "Elige o crea una categoría para el producto.");
  const cat = await db
    .prepare("SELECT id FROM vending_categories WHERE id = ? AND vending_id = ?")
    .bind(categoryId, vendingId)
    .first();
  if (!cat) throw new HttpError(400, "La categoría no pertenece a esta máquina.");
  return cat.id;
}

async function loadVendingMachine(db, vendingId) {
  const machine = await db
    .prepare("SELECT id, name, machine_type, retired_at FROM machines WHERE id = ?")
    .bind(vendingId)
    .first();
  if (!machine) throw new HttpError(404, "No se encontró la máquina.");
  if (machine.machine_type !== "Vending") throw new HttpError(400, "Esta acción solo aplica a máquinas vending.");
  assertNotRetired(machine);
  return machine;
}

async function createProduct(vendingId, request, env) {
  const db = env.DB;
  const body = await readJson(request);
  const machine = await loadVendingMachine(db, vendingId);

  const countRow = await db
    .prepare("SELECT COUNT(*) AS total FROM vending_products WHERE vending_id = ?")
    .bind(vendingId)
    .first();
  if (Number(countRow?.total || 0) >= MAX_SLOTS) {
    throw new HttpError(400, `La máquina ya tiene las ${MAX_SLOTS} casillas ocupadas.`);
  }

  const p = parseProduct(body);
  const categoryId = await resolveCategory(db, vendingId, p.categoryId);
  const productId = `p-${crypto.randomUUID()}`;

  await db.batch([
    db.prepare(`
      INSERT INTO vending_products
        (id, vending_id, category_id, name, price_eur, stock_units, min_stock_units, max_stock_units)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(productId, vendingId, categoryId, p.name, p.price, p.stock, p.min, p.max),
    movementStatement(db, request, {
      machine_id: vendingId, machine_name: machine.name, product_id: productId, product_name: p.name,
      type: "create", before: 0, after: p.stock, reason: "Producto agregado"
    })
  ]);

  return jsonResponse({ ok: true, id: productId }, 201);
}

async function updateProduct(productId, request, env) {
  const db = env.DB;
  const body = await readJson(request);
  const current = await loadProductWithMachine(db, productId);
  assertNotRetired(current);

  const p = parseProduct(body);
  const categoryId = await resolveCategory(db, current.vending_id, p.categoryId);

  await db.batch([
    db.prepare(`
      UPDATE vending_products
      SET name = ?, category_id = ?, price_eur = ?, stock_units = ?,
          min_stock_units = ?, max_stock_units = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(p.name, categoryId, p.price, p.stock, p.min, p.max, productId),
    movementStatement(db, request, {
      machine_id: current.vending_id, machine_name: current.machine_name, product_id: productId, product_name: p.name,
      type: "edit", before: current.stock_units, after: p.stock, reason: "Edición manual"
    })
  ]);

  return jsonResponse({ ok: true, id: productId });
}

async function adjustProduct(productId, request, env) {
  const db = env.DB;
  const body = await readJson(request);
  const action = String(body.action || "");
  const current = await loadProductWithMachine(db, productId);
  assertNotRetired(current);

  const before = Number(current.stock_units);
  const max = Number(current.max_stock_units);
  let after;
  let reason;

  if (action === "inc") {
    after = Math.min(before + 1, max);
    reason = "Relleno parcial";
  } else if (action === "refill") {
    after = max;
    reason = "Relleno completo";
  } else if (action === "dec") {
    after = Math.max(before - 1, 0);
    reason = String(body.reason || "");
    if (!DEC_REASONS.includes(reason)) {
      throw new HttpError(400, `Indica el motivo: ${DEC_REASONS.join(", ")}.`);
    }
  } else {
    throw new HttpError(400, "Acción no válida. Usa inc, dec o refill.");
  }

  if (after === before) {
    return jsonResponse({ ok: true, id: productId, stock: before, max_stock: max, unchanged: true });
  }

  // El UPDATE solo se aplica si nadie cambió el stock mientras tanto;
  // el movimiento solo se guarda si el UPDATE se aplicó.
  const [updateRes] = await db.batch([
    db.prepare(`
      UPDATE vending_products SET stock_units = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND stock_units = ?
    `).bind(after, productId, before),
    movementStatement(db, request, {
      machine_id: current.vending_id, machine_name: current.machine_name, product_id: productId, product_name: current.name,
      type: action, before, after, reason
    }, true)
  ]);

  if (!updateRes.meta || updateRes.meta.changes === 0) {
    throw new HttpError(409, "El stock cambió mientras tanto. Recarga e inténtalo de nuevo.");
  }

  return jsonResponse({ ok: true, id: productId, stock: after, max_stock: max });
}

async function deleteProduct(productId, request, env) {
  const db = env.DB;
  const current = await loadProductWithMachine(db, productId);
  assertNotRetired(current);

  await db.batch([
    movementStatement(db, request, {
      machine_id: current.vending_id, machine_name: current.machine_name, product_id: productId, product_name: current.name,
      type: "delete", before: Number(current.stock_units), after: 0, reason: "Producto eliminado"
    }),
    db.prepare("DELETE FROM vending_products WHERE id = ?").bind(productId)
  ]);

  return jsonResponse({ ok: true, id: productId });
}

// ======================================================================
// Categorías
// ======================================================================

function parseCategoryName(body) {
  return cleanName(body.name, 40, "El nombre de la categoría");
}

async function assertUniqueCategory(db, vendingId, name, exceptId) {
  const dup = await db
    .prepare("SELECT id FROM vending_categories WHERE vending_id = ? AND LOWER(name) = LOWER(?) AND id <> ?")
    .bind(vendingId, name, exceptId || "")
    .first();
  if (dup) throw new HttpError(409, "Ya existe una categoría con ese nombre en esta máquina.");
}

async function createCategory(vendingId, request, env) {
  const db = env.DB;
  const name = parseCategoryName(await readJson(request));
  await loadVendingMachine(db, vendingId);
  await assertUniqueCategory(db, vendingId, name);

  const maxRow = await db
    .prepare("SELECT COALESCE(MAX(sort_order), 0) AS max_sort FROM vending_categories WHERE vending_id = ?")
    .bind(vendingId)
    .first();
  const id = `cat-${crypto.randomUUID()}`;

  await db
    .prepare("INSERT INTO vending_categories (id, vending_id, name, sort_order) VALUES (?, ?, ?, ?)")
    .bind(id, vendingId, name, Number(maxRow?.max_sort || 0) + 1)
    .run();

  return jsonResponse({ ok: true, id, name }, 201);
}

async function updateCategory(categoryId, request, env) {
  const db = env.DB;
  const name = parseCategoryName(await readJson(request));

  const cat = await db.prepare("SELECT vending_id FROM vending_categories WHERE id = ?").bind(categoryId).first();
  if (!cat) throw new HttpError(404, "No se encontró la categoría.");

  await assertUniqueCategory(db, cat.vending_id, name, categoryId);
  await db.prepare("UPDATE vending_categories SET name = ? WHERE id = ?").bind(name, categoryId).run();

  return jsonResponse({ ok: true, id: categoryId, name });
}

async function deleteCategory(categoryId, env) {
  const db = env.DB;

  // La tabla borra en cascada: si la categoría tiene productos, se perderían.
  const used = await db
    .prepare("SELECT COUNT(*) AS total FROM vending_products WHERE category_id = ?")
    .bind(categoryId)
    .first();
  const total = Number(used?.total || 0);
  if (total > 0) {
    throw new HttpError(
      409,
      `No se puede eliminar: ${total} producto${total === 1 ? " usa" : "s usan"} esta categoría. Cámbialos de categoría o elimínalos primero.`
    );
  }

  const res = await db.prepare("DELETE FROM vending_categories WHERE id = ?").bind(categoryId).run();
  if (!res.meta || res.meta.changes === 0) throw new HttpError(404, "No se encontró la categoría.");
  return jsonResponse({ ok: true, id: categoryId });
}
