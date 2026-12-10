export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      const { pathname, searchParams } = url;

      if (pathname === "/api/dashboard" && request.method === "GET") {
        return await handleDashboard(env);
      }

      if (pathname === "/api/reports" && request.method === "GET") {
        return await handleReports(searchParams, env);
      }

      // --- Máquinas ---
      if (pathname === "/api/machines" && request.method === "POST") {
        return await createMachine(request, env);
      }

      let match = pathname.match(/^\/api\/machines\/([^/]+)$/);
      if (match && request.method === "PUT") {
        return await updateMachine(decodeURIComponent(match[1]), request, env);
      }

      // --- Productos de vending ---
      match = pathname.match(/^\/api\/vending\/([^/]+)\/products$/);
      if (match && request.method === "POST") {
        return await createProduct(decodeURIComponent(match[1]), request, env);
      }

      // --- Categorías de vending ---
      match = pathname.match(/^\/api\/vending\/([^/]+)\/categories$/);
      if (match && request.method === "POST") {
        return await createCategory(decodeURIComponent(match[1]), request, env);
      }

      match = pathname.match(/^\/api\/categories\/([^/]+)$/);
      if (match && request.method === "PUT") {
        return await updateCategory(decodeURIComponent(match[1]), request, env);
      }
      if (match && request.method === "DELETE") {
        return await deleteCategory(decodeURIComponent(match[1]), env);
      }

      match = pathname.match(/^\/api\/products\/([^/]+)\/adjust$/);
      if (match && request.method === "POST") {
        return await adjustProduct(decodeURIComponent(match[1]), request, env);
      }

      match = pathname.match(/^\/api\/products\/([^/]+)$/);
      if (match && request.method === "PUT") {
        return await updateProduct(decodeURIComponent(match[1]), request, env);
      }
      if (match && request.method === "DELETE") {
        return await deleteProduct(decodeURIComponent(match[1]), env);
      }

      return new Response("Not Found", { status: 404 });
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      return jsonResponse({ error: err.message }, status);
    }
  }
};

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

async function handleDashboard(env) {
  const db = env.DB;

  // 1. Máquinas y totales históricos
  const machinesRes = await db.prepare(`
    SELECT
      m.id AS machine_id,
      m.name AS machine_name,
      m.machine_type,
      'Activa' AS lifecycle_status,
      COALESCE(m.conn_status, 'En línea') AS conn_status,
      COUNT(s.id) AS total_operations,
      ROUND(COALESCE(SUM(s.amount_eur), 0), 2) AS total_eur
    FROM machines m
    LEFT JOIN sales_events s ON s.machine_id = m.id
    GROUP BY m.id, m.name, m.machine_type, m.conn_status, m.sort_order
    ORDER BY
      CASE m.machine_type
        WHEN 'Lavadora' THEN 1
        WHEN 'Secadora' THEN 2
        WHEN 'Vending' THEN 3
        ELSE 4
      END,
      COALESCE(m.sort_order, 0) ASC,
      m.id ASC
  `).all();

  const machines = machinesRes.results || [];
  const totalHistoricalEur = Math.round(
    machines.reduce((acc, r) => acc + Number(r.total_eur || 0), 0) * 100
  ) / 100;

  // 2. Ventas del mes actual por máquina
  const monthRes = await db.prepare(`
    SELECT
      m.id AS machine_id,
      m.name AS machine_name,
      m.machine_type,
      'Activa' AS lifecycle_status,
      COALESCE(m.conn_status, 'En línea') AS conn_status,
      ROUND(COALESCE(SUM(CASE WHEN strftime('%Y-%m', s.occurred_at) = strftime('%Y-%m', 'now') THEN s.amount_eur ELSE 0 END), 0), 2) AS month_eur
    FROM machines m
    LEFT JOIN sales_events s ON s.machine_id = m.id
    GROUP BY m.id, m.name, m.machine_type, m.conn_status, m.sort_order
    ORDER BY
      CASE m.machine_type
        WHEN 'Lavadora' THEN 1
        WHEN 'Secadora' THEN 2
        WHEN 'Vending' THEN 3
        ELSE 4
      END,
      COALESCE(m.sort_order, 0) ASC,
      m.id ASC
  `).all();

  // 3. Ventas de hoy
  const todayRes = await db.prepare(`
    SELECT
      m.machine_type,
      ROUND(COALESCE(SUM(s.amount_eur), 0), 2) AS day_eur
    FROM sales_events s
    JOIN machines m ON m.id = s.machine_id
    WHERE date(s.occurred_at) = date('now')
    GROUP BY m.machine_type
  `).all();

  let laundryAndDryers = 0;
  let vendingToday = 0;
  for (const row of todayRes.results || []) {
    const amt = Number(row.day_eur || 0);
    if (row.machine_type === "Vending") vendingToday += amt;
    else laundryAndDryers += amt;
  }
  laundryAndDryers = Math.round(laundryAndDryers * 100) / 100;
  vendingToday = Math.round(vendingToday * 100) / 100;
  const todayTotal = Math.round((laundryAndDryers + vendingToday) * 100) / 100;

  // 4. Series temporales (semana, mes, año, desde el inicio)
  const allSeriesRes = await db.prepare(`
    SELECT
      strftime('%Y', occurred_at) AS label,
      ROUND(SUM(amount_eur), 2) AS value
    FROM sales_events
    GROUP BY strftime('%Y', occurred_at)
    ORDER BY label ASC
  `).all();

  const yearSeriesRes = await db.prepare(`
    SELECT
      strftime('%m', occurred_at) AS month_num,
      ROUND(SUM(amount_eur), 2) AS value
    FROM sales_events
    WHERE strftime('%Y', occurred_at) = '2026'
    GROUP BY strftime('%m', occurred_at)
    ORDER BY month_num ASC
  `).all();

  const monthNames = {
    "01": "Ene", "02": "Feb", "03": "Mar", "04": "Abr",
    "05": "May", "06": "Jun", "07": "Jul", "08": "Ago",
    "09": "Sep", "10": "Oct", "11": "Nov", "12": "Dic"
  };

  const yearPoints = (yearSeriesRes.results || []).map((r) => ({
    label: monthNames[r.month_num] || r.month_num,
    value: Number(r.value || 0)
  }));

  const monthDaysRes = await db.prepare(`
    SELECT
      strftime('%d', occurred_at) AS label,
      ROUND(SUM(amount_eur), 2) AS value
    FROM sales_events
    WHERE strftime('%Y-%m', occurred_at) = strftime('%Y-%m', 'now')
    GROUP BY strftime('%d', occurred_at)
    ORDER BY label ASC
  `).all();

  const weekDaysRes = await db.prepare(`
    SELECT
      date(occurred_at) AS label,
      ROUND(SUM(amount_eur), 2) AS value
    FROM sales_events
    WHERE date(occurred_at) >= date('now', '-6 days')
    GROUP BY date(occurred_at)
    ORDER BY label ASC
  `).all();

  // 5. Inventario vending (vending_products)
  let vending = [];
  try {
    const invRes = await db.prepare(`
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
      WHERE m.machine_type = 'Vending'
      ORDER BY COALESCE(m.sort_order, 0) ASC, m.id ASC, COALESCE(vc.sort_order, 0) ASC, vp.name ASC, vp.id ASC
    `).all();

    const catRes = await db.prepare(`
      SELECT id, vending_id, name
      FROM vending_categories
      ORDER BY vending_id ASC, COALESCE(sort_order, 0) ASC, name ASC
    `).all();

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
      if (map.has(c.vending_id)) {
        map.get(c.vending_id).categories.push({ id: c.id, name: c.name });
      }
    }
    vending = Array.from(map.values());
  } catch (_) {
    vending = [];
  }

  return jsonResponse({
    today: { total: todayTotal, laundryAndDryers, vending: vendingToday },
    totalHistoricalEur,
    monthlyByMachine: monthRes.results || [],
    series: {
      week: weekDaysRes.results || [],
      month: monthDaysRes.results || [],
      year: yearPoints,
      all: allSeriesRes.results || []
    },
    vending
  });
}

function buildReportResponse(title, filename, headers, rows, format) {
  if (format === "json") {
    return jsonResponse({ title, filename, headers, rows });
  }

  const lines = [headers.join(",")];
  for (const r of rows) {
    lines.push(r.map((cell) => csvCell(cell)).join(","));
  }

  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`
    }
  });
}

async function handleReports(searchParams, env) {
  const db = env.DB;
  const mode = (searchParams.get("mode") || "total").toLowerCase();
  const format = (searchParams.get("format") || "csv").toLowerCase();
  const year = searchParams.get("year") || "2026";
  const month = searchParams.get("month") || "12";

  if (mode === "month") {
    const ym = `${year}-${String(month).padStart(2, "0")}`;
    const res = await db.prepare(`
      SELECT
        m.name AS machine_name,
        m.machine_type,
        COALESCE(m.conn_status, 'En línea') AS conn_status,
        COUNT(s.id) AS total_operations,
        ROUND(COALESCE(SUM(s.amount_eur), 0), 2) AS total_eur
      FROM machines m
      LEFT JOIN sales_events s
        ON s.machine_id = m.id
       AND strftime('%Y-%m', s.occurred_at) = ?
      GROUP BY m.id, m.name, m.machine_type, m.conn_status, m.sort_order
      ORDER BY COALESCE(m.sort_order, 0) ASC, m.id ASC
    `).bind(ym).all();

    const headers = ["machine_name", "machine_type", "conn_status", "total_operations", "total_eur"];
    const rows = (res.results || []).map((r) => [
      r.machine_name,
      r.machine_type,
      r.conn_status,
      r.total_operations,
      Number(r.total_eur || 0).toFixed(2)
    ]);

    return buildReportResponse(
      `Reporte mensual (${ym})`,
      `reporte-lavanderia-cleo-${ym}.csv`,
      headers,
      rows,
      format
    );
  }

  if (mode === "year") {
    const y = String(year);
    const months = [
      { num: "01", col: "ene" },
      { num: "02", col: "feb" },
      { num: "03", col: "mar" },
      { num: "04", col: "abr" },
      { num: "05", col: "may" },
      { num: "06", col: "jun" },
      { num: "07", col: "jul" },
      { num: "08", col: "ago" },
      { num: "09", col: "sep" },
      { num: "10", col: "oct" },
      { num: "11", col: "nov" },
      { num: "12", col: "dic" }
    ];

    const monthCaseSql = months
      .map(
        (m) =>
          `ROUND(COALESCE(SUM(CASE WHEN strftime('%Y-%m', s.occurred_at) = '${y}-${m.num}' THEN s.amount_eur ELSE 0 END), 0), 2) AS eur_${m.col}`
      )
      .join(",\n      ");

    const res = await db.prepare(`
      SELECT
        m.id AS machine_id,
        m.name AS machine_name,
        m.machine_type,
        COALESCE(m.conn_status, 'En línea') AS conn_status,
        COUNT(s.id) AS total_operations,
        ${monthCaseSql},
        ROUND(COALESCE(SUM(s.amount_eur), 0), 2) AS total_eur
      FROM machines m
      LEFT JOIN sales_events s
        ON s.machine_id = m.id
       AND strftime('%Y', s.occurred_at) = ?
      GROUP BY m.id, m.name, m.machine_type, m.conn_status, m.sort_order
      ORDER BY COALESCE(m.sort_order, 0) ASC, m.id ASC
    `).bind(y).all();

    const headers = [
      "machine_name",
      "machine_type",
      "conn_status",
      "total_operations",
      ...months.map((m) => `${m.col}_${y}`),
      "total_eur"
    ];
    const rows = (res.results || []).map((r) => [
      r.machine_name,
      r.machine_type,
      r.conn_status,
      r.total_operations,
      ...months.map((m) => Number(r[`eur_${m.col}`] || 0).toFixed(2)),
      Number(r.total_eur || 0).toFixed(2)
    ]);

    return buildReportResponse(
      `Reporte anual ${y} (mes a mes + total)`,
      `reporte-lavanderia-cleo-${y}.csv`,
      headers,
      rows,
      format
    );
  }

  // Modo "total": ventas año por año (2020..2026) + total
  const years = ["2020", "2021", "2022", "2023", "2024", "2025", "2026"];
  const res = await db.prepare(`
    SELECT
      m.id AS machine_id,
      m.name AS machine_name,
      m.machine_type,
      COALESCE(m.conn_status, 'En línea') AS conn_status,
      COUNT(s.id) AS total_operations,
      ROUND(COALESCE(SUM(CASE WHEN strftime('%Y', s.occurred_at) = '2020' THEN s.amount_eur ELSE 0 END), 0), 2) AS eur_2020,
      ROUND(COALESCE(SUM(CASE WHEN strftime('%Y', s.occurred_at) = '2021' THEN s.amount_eur ELSE 0 END), 0), 2) AS eur_2021,
      ROUND(COALESCE(SUM(CASE WHEN strftime('%Y', s.occurred_at) = '2022' THEN s.amount_eur ELSE 0 END), 0), 2) AS eur_2022,
      ROUND(COALESCE(SUM(CASE WHEN strftime('%Y', s.occurred_at) = '2023' THEN s.amount_eur ELSE 0 END), 0), 2) AS eur_2023,
      ROUND(COALESCE(SUM(CASE WHEN strftime('%Y', s.occurred_at) = '2024' THEN s.amount_eur ELSE 0 END), 0), 2) AS eur_2024,
      ROUND(COALESCE(SUM(CASE WHEN strftime('%Y', s.occurred_at) = '2025' THEN s.amount_eur ELSE 0 END), 0), 2) AS eur_2025,
      ROUND(COALESCE(SUM(CASE WHEN strftime('%Y', s.occurred_at) = '2026' THEN s.amount_eur ELSE 0 END), 0), 2) AS eur_2026,
      ROUND(COALESCE(SUM(s.amount_eur), 0), 2) AS total_eur
    FROM machines m
    LEFT JOIN sales_events s ON s.machine_id = m.id
    GROUP BY m.id, m.name, m.machine_type, m.conn_status, m.sort_order
    ORDER BY COALESCE(m.sort_order, 0) ASC, m.id ASC
  `).all();

  const headers = [
    "machine_name",
    "machine_type",
    "conn_status",
    "total_operations",
    ...years.map((y) => `ventas_${y}`),
    "total_eur"
  ];
  const rows = (res.results || []).map((r) => [
    r.machine_name,
    r.machine_type,
    r.conn_status,
    r.total_operations,
    ...years.map((y) => Number(r[`eur_${y}`] || 0).toFixed(2)),
    Number(r.total_eur || 0).toFixed(2)
  ]);

  return buildReportResponse(
    "Reporte histórico total (2020–2026)",
    "reporte-lavanderia-cleo-total.csv",
    headers,
    rows,
    format
  );
}


// ======================================================================
// Edición de máquinas y productos de vending
// ======================================================================

const MAX_SLOTS = 60;      // casillas (productos distintos) por máquina vending
const SLOT_CAPACITY = 10;  // unidades máximas por casilla

const TYPE_BY_DIGIT = { "0": "Lavadora", "1": "Secadora", "2": "Vending" };
const NUM_PREFIX = { Lavadora: "L#", Secadora: "S#", Vending: "#" };

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJson(request) {
  try {
    return await request.json();
  } catch (_) {
    throw new HttpError(400, "El cuerpo de la petición no es JSON válido.");
  }
}

// Lista blanca de caracteres para nombres: letras (con acentos), números,
// espacios y . , ' & ( ) - / # + %. Se rechaza cualquier otro carácter
// (< > " ; ` \ = { } etc.). Las consultas usan parámetros (bind), así que
// esto es una capa extra de defensa, no la única.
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

function toInt(value) {
  const n = Number(value);
  return Number.isInteger(n) ? n : null;
}

// ---------- Máquinas ----------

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

  const exists = await db.prepare("SELECT 1 FROM machines WHERE id = ?").bind(id).first();
  if (exists) {
    throw new HttpError(409, "Ya existe una máquina con ese ID.");
  }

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

  let name = cleanName(body.name, 60, "El nombre de la máquina", true);
  if (!name) name = `${machineType} ${maxNameNumber + 1}`;
  const numText = `${NUM_PREFIX[machineType]}${maxNumText + 1}`;

  await db
    .prepare("INSERT INTO machines (id, num_text, name, machine_type, sort_order) VALUES (?, ?, ?, ?, ?)")
    .bind(id, numText, name, machineType, maxSort + 1)
    .run();

  return jsonResponse({ ok: true, id, name, machine_type: machineType }, 201);
}

async function updateMachine(machineId, request, env) {
  const db = env.DB;
  const body = await readJson(request);

  const name = cleanName(body.name, 60, "El nombre de la máquina");

  const res = await db.prepare("UPDATE machines SET name = ? WHERE id = ?").bind(name, machineId).run();
  if (!res.meta || res.meta.changes === 0) {
    throw new HttpError(404, "No se encontró la máquina.");
  }

  return jsonResponse({ ok: true, id: machineId, name });
}

// ---------- Productos ----------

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

  return {
    name,
    price: Math.round(price * 100) / 100,
    stock,
    min,
    max,
    categoryId: String(body.category_id || "").trim()
  };
}

// Comprueba que la categoría elegida pertenece a la máquina.
async function resolveCategory(db, vendingId, categoryId) {
  if (!categoryId) {
    throw new HttpError(400, "Elige o crea una categoría para el producto.");
  }
  const cat = await db
    .prepare("SELECT id FROM vending_categories WHERE id = ? AND vending_id = ?")
    .bind(categoryId, vendingId)
    .first();
  if (!cat) throw new HttpError(400, "La categoría no pertenece a esta máquina.");
  return cat.id;
}

async function createProduct(vendingId, request, env) {
  const db = env.DB;
  const body = await readJson(request);

  const machine = await db
    .prepare("SELECT id, machine_type FROM machines WHERE id = ?")
    .bind(vendingId)
    .first();
  if (!machine) throw new HttpError(404, "No se encontró la máquina.");
  if (machine.machine_type !== "Vending") {
    throw new HttpError(400, "Solo se pueden agregar productos a máquinas vending.");
  }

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

  await db
    .prepare(`
      INSERT INTO vending_products
        (id, vending_id, category_id, name, price_eur, stock_units, min_stock_units, max_stock_units)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .bind(productId, vendingId, categoryId, p.name, p.price, p.stock, p.min, p.max)
    .run();

  return jsonResponse({ ok: true, id: productId }, 201);
}

async function updateProduct(productId, request, env) {
  const db = env.DB;
  const body = await readJson(request);

  const current = await db
    .prepare("SELECT vending_id FROM vending_products WHERE id = ?")
    .bind(productId)
    .first();
  if (!current) throw new HttpError(404, "No se encontró el producto.");

  const p = parseProduct(body);
  const categoryId = await resolveCategory(db, current.vending_id, p.categoryId);

  await db
    .prepare(`
      UPDATE vending_products
      SET name = ?, category_id = ?, price_eur = ?, stock_units = ?,
          min_stock_units = ?, max_stock_units = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
    .bind(p.name, categoryId, p.price, p.stock, p.min, p.max, productId)
    .run();

  return jsonResponse({ ok: true, id: productId });
}

async function adjustProduct(productId, request, env) {
  const db = env.DB;
  const body = await readJson(request);
  const action = String(body.action || "");

  const formulas = {
    inc: "MIN(stock_units + 1, max_stock_units)",
    dec: "MAX(stock_units - 1, 0)",
    refill: "max_stock_units"
  };
  if (!formulas[action]) {
    throw new HttpError(400, "Acción no válida. Usa inc, dec o refill.");
  }

  const res = await db
    .prepare(`UPDATE vending_products SET stock_units = ${formulas[action]}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
    .bind(productId)
    .run();
  if (!res.meta || res.meta.changes === 0) {
    throw new HttpError(404, "No se encontró el producto.");
  }

  const row = await db
    .prepare("SELECT stock_units, max_stock_units FROM vending_products WHERE id = ?")
    .bind(productId)
    .first();

  return jsonResponse({ ok: true, id: productId, stock: row.stock_units, max_stock: row.max_stock_units });
}

async function deleteProduct(productId, env) {
  const db = env.DB;
  const res = await db.prepare("DELETE FROM vending_products WHERE id = ?").bind(productId).run();
  if (!res.meta || res.meta.changes === 0) {
    throw new HttpError(404, "No se encontró el producto.");
  }
  return jsonResponse({ ok: true, id: productId });
}

// ---------- Categorías ----------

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

  const machine = await db
    .prepare("SELECT machine_type FROM machines WHERE id = ?")
    .bind(vendingId)
    .first();
  if (!machine) throw new HttpError(404, "No se encontró la máquina.");
  if (machine.machine_type !== "Vending") {
    throw new HttpError(400, "Solo las máquinas vending tienen categorías.");
  }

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

  const cat = await db
    .prepare("SELECT vending_id FROM vending_categories WHERE id = ?")
    .bind(categoryId)
    .first();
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
  if (!res.meta || res.meta.changes === 0) {
    throw new HttpError(404, "No se encontró la categoría.");
  }
  return jsonResponse({ ok: true, id: categoryId });
}
