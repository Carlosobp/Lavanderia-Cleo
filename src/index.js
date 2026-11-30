const MAX_SUBSECTIONS = 4;
const MAX_PRODUCTS_PER_VENDING = 60;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8"
    }
  });
}

async function buildDashboardPayload(db) {
  // 1. Ventas de hoy desglosadas
  const todayRow = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN category_type = 'lavanderia' THEN amount_eur ELSE 0 END), 0) AS laundry,
         COALESCE(SUM(CASE WHEN category_type = 'vending' THEN amount_eur ELSE 0 END), 0) AS vending
       FROM sales_events
       WHERE date(occurred_at) = date('now')`
    )
    .first();

  // 2. Ventas del mes actual por máquina
  const monthlyRows = await db
    .prepare(
      `SELECT
         m.id,
         m.num_text AS numText,
         m.name AS fullLabel,
         m.machine_type AS type,
         COALESCE(SUM(s.amount_eur), 0) AS amount
       FROM machines m
       LEFT JOIN sales_events s
         ON s.machine_id = m.id
         AND strftime('%Y-%m', s.occurred_at) = strftime('%Y-%m', 'now')
       GROUP BY m.id
       ORDER BY m.sort_order ASC, m.created_at ASC`
    )
    .all();

  // 3. Series temporales para gráficos y reportes
  const weekRows = await db
    .prepare(
      `SELECT strftime('%w', occurred_at) AS dow, COALESCE(SUM(amount_eur), 0) AS total
       FROM sales_events
       WHERE date(occurred_at) >= date('now', '-6 days')
       GROUP BY dow`
    )
    .all();

  const dowOrder = [
    { key: "1", label: "Lun" },
    { key: "2", label: "Mar" },
    { key: "3", label: "Mié" },
    { key: "4", label: "Jue" },
    { key: "5", label: "Vie" },
    { key: "6", label: "Sáb" },
    { key: "0", label: "Dom" }
  ];
  const weekMap = new Map((weekRows.results || []).map((r) => [String(r.dow), Number(r.total) || 0]));

  const monthWeeksRows = await db
    .prepare(
      `SELECT
         CAST((CAST(strftime('%d', occurred_at) AS INTEGER) - 1) / 7 AS INTEGER) + 1 AS week_num,
         COALESCE(SUM(amount_eur), 0) AS total
       FROM sales_events
       WHERE strftime('%Y-%m', occurred_at) = strftime('%Y-%m', 'now')
       GROUP BY week_num
       ORDER BY week_num ASC`
    )
    .all();
  const monthWeekMap = new Map(
    (monthWeeksRows.results || []).map((r) => [Math.min(4, Number(r.week_num) || 1), Number(r.total) || 0])
  );

  const yearRows = await db
    .prepare(
      `SELECT CAST(strftime('%m', occurred_at) AS INTEGER) AS m_num, COALESCE(SUM(amount_eur), 0) AS total
       FROM sales_events
       WHERE strftime('%Y', occurred_at) = strftime('%Y', 'now')
       GROUP BY m_num
       ORDER BY m_num ASC`
    )
    .all();
  const yearMap = new Map((yearRows.results || []).map((r) => [Number(r.m_num), Number(r.total) || 0]));
  const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

  const allYearsRows = await db
    .prepare(
      `SELECT strftime('%Y', occurred_at) AS yr, COALESCE(SUM(amount_eur), 0) AS total
       FROM sales_events
       GROUP BY yr
       ORDER BY yr ASC`
    )
    .all();
  const allResults = allYearsRows.results || [];

  // 4. Vending machines, categorías y productos
  const vendingRows = await db
    .prepare(
      `SELECT id, name, conn_type, conn_status, iccid, imei, apn
       FROM machines
       WHERE machine_type = 'Vending'
       ORDER BY sort_order ASC, created_at ASC`
    )
    .all();

  const categoryRows = await db
    .prepare(
      `SELECT id, vending_id, name
       FROM vending_categories
       ORDER BY sort_order ASC, rowid ASC`
    )
    .all();

  const productRows = await db
    .prepare(
      `SELECT id, vending_id, category_id, name, price_eur AS price, stock_units AS stock, min_stock_units AS minStock
       FROM vending_products
       ORDER BY rowid ASC`
    )
    .all();

  const productsByCat = new Map();
  for (const p of productRows.results || []) {
    if (!productsByCat.has(p.category_id)) productsByCat.set(p.category_id, []);
    productsByCat.get(p.category_id).push({
      id: p.id,
      name: p.name,
      price: Number(p.price) || 0,
      stock: Number(p.stock) || 0,
      minStock: Number(p.minStock) || 0
    });
  }

  const catsByVending = new Map();
  for (const c of categoryRows.results || []) {
    if (!catsByVending.has(c.vending_id)) catsByVending.set(c.vending_id, []);
    catsByVending.get(c.vending_id).push({
      id: c.id,
      name: c.name,
      items: productsByCat.get(c.id) || []
    });
  }

  const vendings = (vendingRows.results || []).map((v) => ({
    id: v.id,
    name: v.name,
    simConfig: {
      connType: v.conn_type || "SIM 4G / LTE-M",
      simStatus: v.conn_status || "En línea",
      iccid: v.iccid || "",
      imei: v.imei || "",
      apn: v.apn || ""
    },
    categories: catsByVending.get(v.id) || []
  }));

  return {
    dailySales: {
      laundry: Number(todayRow?.laundry) || 0,
      vending: Number(todayRow?.vending) || 0
    },
    monthlyMachineSales: (monthlyRows.results || []).map((m) => ({
      id: m.id,
      numText: m.numText,
      fullLabel: m.fullLabel,
      type: m.type,
      amount: Number(m.amount) || 0
    })),
    periods: {
      week: {
        title: "Acumulado — Semana",
        labels: dowOrder.map((d) => d.label),
        values: dowOrder.map((d) => weekMap.get(d.key) || 0)
      },
      month: {
        title: "Acumulado — Mes",
        labels: ["Sem 1", "Sem 2", "Sem 3", "Sem 4"],
        values: [1, 2, 3, 4].map((w) => monthWeekMap.get(w) || 0)
      },
      year: {
        title: "Acumulado — Año",
        labels: monthNames,
        values: monthNames.map((_, idx) => yearMap.get(idx + 1) || 0)
      },
      all: {
        title: "Acumulado — Desde el inicio",
        labels: allResults.length ? allResults.map((r) => r.yr) : [String(new Date().getFullYear())],
        values: allResults.length ? allResults.map((r) => Number(r.total) || 0) : [0]
      }
    },
    vendings
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (!pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    try {
      // GET /api/dashboard -> Estado completo desde D1
      if (pathname === "/api/dashboard" && request.method === "GET") {
        const payload = await buildDashboardPayload(env.DB);
        return jsonResponse(payload);
      }

      // GET /api/reports?format=csv -> Reporte segmentado por máquina y tipo
      if (pathname === "/api/reports" && request.method === "GET") {
        const format = url.searchParams.get("format") || "json";
        const reportRows = await env.DB.prepare(
          `SELECT
             m.id AS machine_id,
             m.name AS machine_name,
             m.machine_type,
             m.conn_status,
             COUNT(s.id) AS total_operations,
             COALESCE(SUM(s.amount_eur), 0) AS total_eur
           FROM machines m
           LEFT JOIN sales_events s ON s.machine_id = m.id
           GROUP BY m.id
           ORDER BY m.sort_order ASC`
        ).all();

        const rows = reportRows.results || [];
        if (format === "csv") {
          const header = "machine_id,machine_name,machine_type,conn_status,total_operations,total_eur\n";
          const body = rows
            .map(
              (r) =>
                `"${r.machine_id}","${String(r.machine_name).replace(/"/g, '""')}","${r.machine_type}","${r.conn_status}",${r.total_operations},${Number(r.total_eur).toFixed(2)}`
            )
            .join("\n");
          return new Response(header + body, {
            headers: {
              "Content-Type": "text/csv; charset=utf-8",
              "Content-Disposition": 'attachment; filename="reporte-lavanderia-cleo.csv"'
            }
          });
        }

        return jsonResponse({ generatedAt: new Date().toISOString(), rows });
      }

      // POST /api/vendings -> Crear nueva vending machine + categoría inicial + producto inicial
      if (pathname === "/api/vendings" && request.method === "POST") {
        const body = await request.json();
        const countRow = await env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM machines WHERE machine_type = 'Vending'`
        ).first();
        const nextNum = (Number(countRow?.cnt) || 0) + 1;

        const vendingId = `vending-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const catId = `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const prodId = `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO machines (id, num_text, name, machine_type, conn_type, conn_status, iccid, imei, apn, sort_order)
             VALUES (?, ?, ?, 'Vending', ?, ?, ?, ?, ?, ?)`
          ).bind(
            vendingId,
            `#${nextNum}`,
            body.name || `Vending #${nextNum}`,
            body.simConfig?.connType || "SIM 4G / LTE-M",
            body.simConfig?.simStatus || "En línea",
            body.simConfig?.iccid || "",
            body.simConfig?.imei || "",
            body.simConfig?.apn || "",
            10 + nextNum
          ),
          env.DB.prepare(`INSERT INTO vending_categories (id, vending_id, name, sort_order) VALUES (?, ?, ?, 1)`).bind(
            catId,
            vendingId,
            body.categoryName || "Categoría"
          ),
          env.DB.prepare(
            `INSERT INTO vending_products (id, vending_id, category_id, name, price_eur, stock_units, min_stock_units)
             VALUES (?, ?, ?, ?, ?, ?, ?)`
          ).bind(
            prodId,
            vendingId,
            catId,
            body.product?.name || "Producto 1",
            Number(body.product?.price) || 1.5,
            Math.max(0, Math.floor(Number(body.product?.stock) || 0)),
            Math.max(0, Math.floor(Number(body.product?.minStock) || 0))
          )
        ]);

        return jsonResponse({ ok: true, id: vendingId }, 201);
      }

      // PUT /api/vendings/:id -> Actualizar nombre y conexión de vending machine
      const vendingMatch = pathname.match(/^\/api\/vendings\/([^/]+)$/);
      if (vendingMatch && request.method === "PUT") {
        const vendingId = decodeURIComponent(vendingMatch[1]);
        const body = await request.json();

        await env.DB.prepare(
          `UPDATE machines
           SET name = ?, conn_type = ?, conn_status = ?, iccid = ?, imei = ?, apn = ?
           WHERE id = ? AND machine_type = 'Vending'`
        )
          .bind(
            body.name,
            body.simConfig?.connType || "SIM 4G / LTE-M",
            body.simConfig?.simStatus || "En línea",
            body.simConfig?.iccid || "",
            body.simConfig?.imei || "",
            body.simConfig?.apn || "",
            vendingId
          )
          .run();

        return jsonResponse({ ok: true });
      }

      // DELETE /api/vendings/:id -> Eliminar vending machine (en cascada)
      if (vendingMatch && request.method === "DELETE") {
        const vendingId = decodeURIComponent(vendingMatch[1]);
        await env.DB.batch([
          env.DB.prepare(`DELETE FROM vending_products WHERE vending_id = ?`).bind(vendingId),
          env.DB.prepare(`DELETE FROM vending_categories WHERE vending_id = ?`).bind(vendingId),
          env.DB.prepare(`DELETE FROM sales_events WHERE machine_id = ?`).bind(vendingId),
          env.DB.prepare(`DELETE FROM machines WHERE id = ? AND machine_type = 'Vending'`).bind(vendingId)
        ]);
        return jsonResponse({ ok: true });
      }

      // POST /api/vendings/:id/categories -> Añadir categoría (máx. 4)
      const addCatMatch = pathname.match(/^\/api\/vendings\/([^/]+)\/categories$/);
      if (addCatMatch && request.method === "POST") {
        const vendingId = decodeURIComponent(addCatMatch[1]);
        const catCount = await env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM vending_categories WHERE vending_id = ?`
        )
          .bind(vendingId)
          .first();

        if ((Number(catCount?.cnt) || 0) >= MAX_SUBSECTIONS) {
          return jsonResponse({ error: `Máximo ${MAX_SUBSECTIONS} categorías por vending` }, 400);
        }

        const nextOrder = (Number(catCount?.cnt) || 0) + 1;
        const catId = `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await env.DB.prepare(`INSERT INTO vending_categories (id, vending_id, name, sort_order) VALUES (?, ?, ?, ?)`)
          .bind(catId, vendingId, `Categoría ${nextOrder}`, nextOrder)
          .run();

        const prodCount = await env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM vending_products WHERE vending_id = ?`
        )
          .bind(vendingId)
          .first();

        if ((Number(prodCount?.cnt) || 0) < MAX_PRODUCTS_PER_VENDING) {
          const prodId = `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          await env.DB.prepare(
            `INSERT INTO vending_products (id, vending_id, category_id, name, price_eur, stock_units, min_stock_units)
             VALUES (?, ?, ?, 'Nuevo producto', 1.50, 6, 4)`
          )
            .bind(prodId, vendingId, catId)
            .run();
        }

        return jsonResponse({ ok: true, id: catId }, 201);
      }

      // PUT /api/categories/:id -> Renombrar categoría
      const catMatch = pathname.match(/^\/api\/categories\/([^/]+)$/);
      if (catMatch && request.method === "PUT") {
        const catId = decodeURIComponent(catMatch[1]);
        const body = await request.json();
        await env.DB.prepare(`UPDATE vending_categories SET name = ? WHERE id = ?`).bind(body.name, catId).run();
        return jsonResponse({ ok: true });
      }

      // POST /api/categories/:id/products -> Añadir producto (máx. 60 por vending)
      const addProdMatch = pathname.match(/^\/api\/categories\/([^/]+)\/products$/);
      if (addProdMatch && request.method === "POST") {
        const catId = decodeURIComponent(addProdMatch[1]);
        const catRow = await env.DB.prepare(`SELECT vending_id FROM vending_categories WHERE id = ?`).bind(catId).first();
        if (!catRow) return jsonResponse({ error: "Categoría no encontrada" }, 404);

        const prodCount = await env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM vending_products WHERE vending_id = ?`
        )
          .bind(catRow.vending_id)
          .first();

        if ((Number(prodCount?.cnt) || 0) >= MAX_PRODUCTS_PER_VENDING) {
          return jsonResponse({ error: `Límite de ${MAX_PRODUCTS_PER_VENDING} productos alcanzado` }, 400);
        }

        const prodId = `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await env.DB.prepare(
          `INSERT INTO vending_products (id, vending_id, category_id, name, price_eur, stock_units, min_stock_units)
           VALUES (?, ?, ?, 'Nuevo producto', 1.50, 6, 4)`
        )
          .bind(prodId, catRow.vending_id, catId)
          .run();

        return jsonResponse({ ok: true, id: prodId }, 201);
      }

      // PUT / DELETE /api/products/:id
      const prodMatch = pathname.match(/^\/api\/products\/([^/]+)$/);
      if (prodMatch && request.method === "PUT") {
        const prodId = decodeURIComponent(prodMatch[1]);
        const body = await request.json();
        await env.DB.prepare(
          `UPDATE vending_products
           SET name = ?, price_eur = ?, stock_units = ?, min_stock_units = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`
        )
          .bind(body.name, Number(body.price) || 0, Math.floor(Number(body.stock) || 0), Math.floor(Number(body.minStock) || 0), prodId)
          .run();
        return jsonResponse({ ok: true });
      }

      if (prodMatch && request.method === "DELETE") {
        const prodId = decodeURIComponent(prodMatch[1]);
        await env.DB.prepare(`DELETE FROM vending_products WHERE id = ?`).bind(prodId).run();
        return jsonResponse({ ok: true });
      }

      return jsonResponse({ error: "Ruta no encontrada" }, 404);
    } catch (err) {
      return jsonResponse({ error: err.message || "Error interno del servidor" }, 500);
    }
  }
};
