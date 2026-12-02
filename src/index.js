export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname, searchParams } = url;

    
    if (pathname === "/api/dashboard" && request.method === "GET") {
      return handleDashboard(env);
    }

    if (pathname === "/api/reports" && request.method === "GET") {
      return handleReports(searchParams, env);
    }

    return new Response("Not Found", { status: 404 });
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
      m.machine_id,
      m.machine_name,
      m.machine_type,
      COALESCE(m.lifecycle_status, 'Activa') AS lifecycle_status,
      COALESCE(m.conn_status, 'En línea') AS conn_status,
      COUNT(s.id) AS total_operations,
      ROUND(COALESCE(SUM(s.amount_eur), 0), 2) AS total_eur
    FROM machines m
    LEFT JOIN sales_events s ON s.machine_id = m.machine_id
    GROUP BY m.machine_id, m.machine_name, m.machine_type, m.lifecycle_status, m.conn_status
    ORDER BY
      CASE WHEN COALESCE(m.lifecycle_status, 'Activa') = 'Retirada' THEN 1 ELSE 0 END,
      CASE m.machine_type
        WHEN 'Lavadora' THEN 1
        WHEN 'Secadora' THEN 2
        WHEN 'Vending' THEN 3
        ELSE 4
      END,
      m.machine_id ASC
  `).all();

  const machines = machinesRes.results || [];
  const totalHistoricalEur = Math.round(
    machines.reduce((acc, r) => acc + Number(r.total_eur || 0), 0) * 100
  ) / 100;

  // 2. Ventas del mes actual por máquina
  const monthRes = await db.prepare(`
    SELECT
      m.machine_id,
      m.machine_name,
      m.machine_type,
      COALESCE(m.lifecycle_status, 'Activa') AS lifecycle_status,
      ROUND(COALESCE(SUM(CASE WHEN strftime('%Y-%m', s.occurred_at) = strftime('%Y-%m', 'now') THEN s.amount_eur ELSE 0 END), 0), 2) AS month_eur
    FROM machines m
    LEFT JOIN sales_events s ON s.machine_id = m.machine_id
    GROUP BY m.machine_id, m.machine_name, m.machine_type, m.lifecycle_status
    ORDER BY
      CASE WHEN COALESCE(m.lifecycle_status, 'Activa') = 'Retirada' THEN 1 ELSE 0 END,
      CASE m.machine_type
        WHEN 'Lavadora' THEN 1
        WHEN 'Secadora' THEN 2
        WHEN 'Vending' THEN 3
        ELSE 4
      END,
      m.machine_id ASC
  `).all();

  // 3. Ventas de hoy (o último día con ventas si no hay hoy en UTC)
  const todayRes = await db.prepare(`
    SELECT
      m.machine_type,
      ROUND(COALESCE(SUM(s.amount_eur), 0), 2) AS day_eur
    FROM sales_events s
    JOIN machines m ON m.machine_id = s.machine_id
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

  // 5. Inventario vending (si existe tabla vending_inventory)
  let vending = [];
  try {
    const invRes = await db.prepare(`
      SELECT
        m.machine_id,
        m.machine_name,
        COALESCE(m.conn_status, 'En línea') AS conn_status,
        v.product_name,
        v.price_eur,
        v.stock,
        v.min_stock
      FROM machines m
      LEFT JOIN vending_inventory v ON v.machine_id = m.machine_id
      WHERE m.machine_type = 'Vending'
      ORDER BY m.machine_id ASC, v.id ASC
    `).all();

    const map = new Map();
    for (const r of invRes.results || []) {
      if (!map.has(r.machine_id)) {
        map.set(r.machine_id, {
          machine_id: r.machine_id,
          machine_name: r.machine_name,
          conn_status: r.conn_status,
          items: []
        });
      }
      if (r.product_name) {
        map.get(r.machine_id).items.push({
          product_name: r.product_name,
          price_eur: Number(r.price_eur || 0),
          stock: Number(r.stock || 0),
          min_stock: Number(r.min_stock || 0)
        });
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

async function handleReports(searchParams, env) {
  const db = env.DB;
  const mode = (searchParams.get("mode") || "total").toLowerCase();
  const year = searchParams.get("year") || "2026";
  const month = searchParams.get("month") || "12";

  if (mode === "month") {
    const ym = `${year}-${String(month).padStart(2, "0")}`;
    const res = await db.prepare(`
      SELECT
        m.machine_name,
        m.machine_type,
        COALESCE(m.conn_status, 'En línea') AS conn_status,
        COUNT(s.id) AS total_operations,
        ROUND(COALESCE(SUM(s.amount_eur), 0), 2) AS total_eur
      FROM machines m
      LEFT JOIN sales_events s
        ON s.machine_id = m.machine_id
       AND strftime('%Y-%m', s.occurred_at) = ?
      GROUP BY m.machine_id, m.machine_name, m.machine_type, m.conn_status
      ORDER BY m.machine_id ASC
    `).bind(ym).all();

    const headers = ["machine_name", "machine_type", "conn_status", "total_operations", "total_eur"];
    const lines = [headers.join(",")];
    for (const r of res.results || []) {
      lines.push([
        csvCell(r.machine_name),
        csvCell(r.machine_type),
        csvCell(r.conn_status),
        csvCell(r.total_operations),
        csvCell(Number(r.total_eur || 0).toFixed(2))
      ].join(","));
    }

    return new Response(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="reporte-lavanderia-cleo-${ym}.csv"`
      }
    });
  }

  if (mode === "year") {
    const y = String(year);
    const res = await db.prepare(`
      SELECT
        m.machine_name,
        m.machine_type,
        COALESCE(m.conn_status, 'En línea') AS conn_status,
        COUNT(s.id) AS total_operations,
        ROUND(COALESCE(SUM(s.amount_eur), 0), 2) AS total_eur
      FROM machines m
      LEFT JOIN sales_events s
        ON s.machine_id = m.machine_id
       AND strftime('%Y', s.occurred_at) = ?
      GROUP BY m.machine_id, m.machine_name, m.machine_type, m.conn_status
      ORDER BY m.machine_id ASC
    `).bind(y).all();

    const headers = ["machine_name", "machine_type", "conn_status", "total_operations", "total_eur"];
    const lines = [headers.join(",")];
    for (const r of res.results || []) {
      lines.push([
        csvCell(r.machine_name),
        csvCell(r.machine_type),
        csvCell(r.conn_status),
        csvCell(r.total_operations),
        csvCell(Number(r.total_eur || 0).toFixed(2))
      ].join(","));
    }

    return new Response(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="reporte-lavanderia-cleo-${y}.csv"`
      }
    });
  }

  // Modo "total": ventas año por año (2020..2026) + total
  const years = ["2020", "2021", "2022", "2023", "2024", "2025", "2026"];
  const res = await db.prepare(`
    SELECT
      m.machine_id,
      m.machine_name,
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
    LEFT JOIN sales_events s ON s.machine_id = m.machine_id
    GROUP BY m.machine_id, m.machine_name, m.machine_type, m.conn_status
    ORDER BY m.machine_id ASC
  `).all();

  const headers = [
    "machine_name",
    "machine_type",
    "conn_status",
    "total_operations",
    ...years.map((y) => `ventas_${y}`),
    "total_eur"
  ];
  const lines = [headers.join(",")];

  for (const r of res.results || []) {
    lines.push([
      csvCell(r.machine_name),
      csvCell(r.machine_type),
      csvCell(r.conn_status),
      csvCell(r.total_operations),
      ...years.map((y) => csvCell(Number(r[`eur_${y}`] || 0).toFixed(2))),
      csvCell(Number(r.total_eur || 0).toFixed(2))
    ].join(","));
  }

  return new Response(lines.join("\n"), {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="reporte-lavanderia-cleo-total.csv"`
    }
  });
}
