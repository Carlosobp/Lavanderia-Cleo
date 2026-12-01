const MAX_SUBSECTIONS = 4;
const MAX_PRODUCTS_PER_VENDING = 60;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" }
  });
}

function getCurrentYearMonthUTC() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  return {
    year: y,
    monthStr: `${y}-${m}`,
    monthIndex: now.getUTCMonth(),
    dayOfMonth: now.getUTCDate()
  };
}

function formatMachineDisplayName(row, fallbackIndex) {
  const type = row.type || "";
  const rawNum =
    String(row.numText || "").match(/\d+/)?.[0] ||
    String(row.fullLabel || "").match(/\d+/)?.[0] ||
    String(fallbackIndex + 1);

  if (row.fullLabel && String(row.fullLabel).trim()) {
    return String(row.fullLabel).trim();
  }
  if (type === "Lavadora") {
    return `Lavadora ${rawNum}`;
  }
  if (type === "Secadora") {
    return `Secadora ${rawNum}`;
  }
  return `Vending ${rawNum}`;
}

function getGroupBounds(machineType) {
  if (machineType === "Lavadora") return { min: 1000, max: 1999, base: 1000 };
  if (machineType === "Secadora") return { min: 2000, max: 2999, base: 2000 };
  return { min: 3000, max: 3999, base: 3000 };
}

async function getNextGroupSortOrder(db, machineType) {
  const bounds = getGroupBounds(machineType);
  const row = await db
    .prepare(
      `SELECT COALESCE(MAX(sort_order), ?) AS maxOrder
       FROM machines
       WHERE machine_type = ?
         AND sort_order >= ?
         AND sort_order <= ?`
    )
    .bind(bounds.base, machineType, bounds.min, bounds.max)
    .first();

  return (Number(row?.maxOrder) || bounds.base) + 1;
}

const MACHINE_GROUP_ORDER_SQL = `
  CASE m.machine_type
    WHEN 'Lavadora' THEN 1
    WHEN 'Secadora' THEN 2
    ELSE 3
  END ASC,
  m.sort_order ASC,
  m.created_at ASC,
  m.rowid ASC
`;

async function getLaundryMachines(db) {
  const rows = await db
    .prepare(
      `SELECT id, num_text AS numText, name, machine_type AS type, conn_status AS connStatus, sort_order AS sortOrder
       FROM machines m
       WHERE machine_type IN ('Lavadora', 'Secadora')
       ORDER BY ${MACHINE_GROUP_ORDER_SQL}`
    )
    .all();

  return (rows.results || []).map((m, idx) => {
    const rawNum =
      String(m.numText || "").match(/\d+/)?.[0] ||
      String(m.name || "").match(/\d+/)?.[0] ||
      String(idx + 1);
    return {
      id: m.id,
      numText: m.numText || (m.type === "Lavadora" ? `L#${rawNum}` : `S#${rawNum}`),
      name: m.name || `${m.type} ${rawNum}`,
      type: m.type,
      connStatus: m.connStatus || "En línea",
      sortOrder: Number(m.sortOrder) || idx + 1
    };
  });
}

async function buildDashboardPayload(db, requestedMonth, requestedYear) {
  const cur = getCurrentYearMonthUTC();
  const targetMonth = /^\d{4}-\d{2}$/.test(requestedMonth || "") ? requestedMonth : cur.monthStr;
  const targetYear = /^\d{4}$/.test(requestedYear || "") ? Number(requestedYear) : cur.year;

  // Ventas del día actual
  const todayRow = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN category_type = 'lavanderia' THEN amount_eur ELSE 0 END), 0) AS laundry,
         COALESCE(SUM(CASE WHEN category_type = 'vending' THEN amount_eur ELSE 0 END), 0) AS vending
       FROM sales_events
       WHERE date(occurred_at) = date('now')`
    )
    .first();

  // Ventas del mes en curso por máquina (agrupadas: Lavadoras -> Secadoras -> Vending)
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
       ORDER BY ${MACHINE_GROUP_ORDER_SQL}`
    )
    .all();

  // Semana actual (Lun..Dom), solo hasta el día transcurrido de la semana
  const weekRows = await db
    .prepare(
      `SELECT strftime('%w', occurred_at) AS dow, COALESCE(SUM(amount_eur), 0) AS total
       FROM sales_events
       WHERE date(occurred_at) >= date('now', 'weekday 1', '-7 days')
         AND date(occurred_at) <= date('now')
       GROUP BY dow`
    )
    .all();

  const dowOrder = [
    { key: "1", label: "Lun", idx: 0 },
    { key: "2", label: "Mar", idx: 1 },
    { key: "3", label: "Mié", idx: 2 },
    { key: "4", label: "Jue", idx: 3 },
    { key: "5", label: "Vie", idx: 4 },
    { key: "6", label: "Sáb", idx: 5 },
    { key: "0", label: "Dom", idx: 6 }
  ];
  const currentDowJs = new Date().getUTCDay();
  const elapsedWeekSlots = currentDowJs === 0 ? 7 : currentDowJs;
  const weekMap = new Map((weekRows.results || []).map((r) => [String(r.dow), Number(r.total) || 0]));
  const weekValues = dowOrder.map((d, i) => (i < elapsedWeekSlots ? weekMap.get(d.key) || 0 : null));

  // Mes seleccionado (4 semanas en eje X; solo hasta semana actual si es el mes en curso)
  const monthWeeksRows = await db
    .prepare(
      `SELECT
         MIN(4, CAST((CAST(strftime('%d', occurred_at) AS INTEGER) - 1) / 7 AS INTEGER) + 1) AS week_num,
         COALESCE(SUM(amount_eur), 0) AS total
       FROM sales_events
       WHERE strftime('%Y-%m', occurred_at) = ?
       GROUP BY week_num
       ORDER BY week_num ASC`
    )
    .bind(targetMonth)
    .all();
  const monthWeekMap = new Map(
    (monthWeeksRows.results || []).map((r) => [Number(r.week_num), Number(r.total) || 0])
  );
  const maxWeekAllowed =
    targetMonth === cur.monthStr ? Math.min(4, Math.floor((cur.dayOfMonth - 1) / 7) + 1) : 4;
  const monthValues = [1, 2, 3, 4].map((w) => (w <= maxWeekAllowed ? monthWeekMap.get(w) || 0 : null));

  // Año seleccionado (12 meses en eje X; solo hasta mes actual si es el año en curso)
  const yearRows = await db
    .prepare(
      `SELECT CAST(strftime('%m', occurred_at) AS INTEGER) AS m_num, COALESCE(SUM(amount_eur), 0) AS total
       FROM sales_events
       WHERE strftime('%Y', occurred_at) = ?
       GROUP BY m_num
       ORDER BY m_num ASC`
    )
    .bind(String(targetYear))
    .all();
  const yearMap = new Map((yearRows.results || []).map((r) => [Number(r.m_num), Number(r.total) || 0]));
  const monthNames = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  const maxMonthAllowed = targetYear === cur.year ? cur.monthIndex + 1 : 12;
  const yearValues = monthNames.map((_, idx) => (idx + 1 <= maxMonthAllowed ? yearMap.get(idx + 1) || 0 : null));

  // Histórico desde el inicio
  const allYearsRows = await db
    .prepare(
      `SELECT strftime('%Y', occurred_at) AS yr, COALESCE(SUM(amount_eur), 0) AS total
       FROM sales_events
       GROUP BY yr
       ORDER BY yr ASC`
    )
    .all();
  const allResults = allYearsRows.results || [];

  // Lavadoras y secadoras
  const laundryMachines = await getLaundryMachines(db);

  // Vending machines (incluye aquellas sin categorías ni productos)
  const vendingRows = await db
    .prepare(
      `SELECT id, name, conn_type, conn_status, iccid, imei, apn
       FROM machines m
       WHERE machine_type = 'Vending'
       ORDER BY ${MACHINE_GROUP_ORDER_SQL}`
    )
    .all();

  const categoryRows = await db
    .prepare(`SELECT id, vending_id, name FROM vending_categories ORDER BY sort_order ASC, rowid ASC`)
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
    meta: {
      currentMonth: cur.monthStr,
      selectedMonth: targetMonth,
      currentYear: cur.year,
      selectedYear: targetYear
    },
    dailySales: {
      laundry: Number(todayRow?.laundry) || 0,
      vending: Number(todayRow?.vending) || 0
    },
    monthlyMachineSales: (monthlyRows.results || []).map((m, idx) => ({
      id: m.id,
      numText: m.numText,
      fullLabel: m.fullLabel,
      displayName: formatMachineDisplayName(m, idx),
      type: m.type,
      amount: Number(m.amount) || 0
    })),
    periods: {
      week: {
        title: "Acumulado — Semana",
        labels: dowOrder.map((d) => d.label),
        values: weekValues
      },
      month: {
        title: "Acumulado — Mes",
        labels: ["Sem 1", "Sem 2", "Sem 3", "Sem 4"],
        values: monthValues
      },
      year: {
        title: "Acumulado — Año",
        labels: monthNames,
        values: yearValues
      },
      all: {
        title: "Acumulado — Desde el inicio",
        labels: allResults.map((r) => r.yr),
        values: allResults.map((r) => Number(r.total) || 0)
      }
    },
    laundryMachines,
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
      if (pathname === "/api/dashboard" && request.method === "GET") {
        const month = url.searchParams.get("month");
        const year = url.searchParams.get("year");
        const payload = await buildDashboardPayload(env.DB, month, year);
        return jsonResponse(payload);
      }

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
           ORDER BY ${MACHINE_GROUP_ORDER_SQL}`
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

      if (pathname === "/api/laundry-machines" && request.method === "POST") {
        const body = await request.json();
        const machineType = body.type === "Secadora" ? "Secadora" : "Lavadora";
        const prefix = machineType === "Lavadora" ? "L" : "S";
        const idPrefix = machineType === "Lavadora" ? "m-l" : "m-s";

        const countRow = await env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM machines WHERE machine_type = ?`
        )
          .bind(machineType)
          .first();
        const nextNum = (Number(countRow?.cnt) || 0) + 1;
        const nextOrder = await getNextGroupSortOrder(env.DB, machineType);

        const machineId = `${idPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const numText = `${prefix}#${nextNum}`;
        const defaultName = `${machineType} ${nextNum}`;
        const finalName = (body.name && String(body.name).trim()) || defaultName;

        await env.DB.prepare(
          `INSERT INTO machines (id, num_text, name, machine_type, conn_type, conn_status, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
          .bind(
            machineId,
            numText,
            finalName,
            machineType,
            body.connType || "Local / PLC",
            body.connStatus || "En línea",
            nextOrder
          )
          .run();

        return jsonResponse({ ok: true, id: machineId, numText, name: finalName, type: machineType }, 201);
      }

      const laundryMatch = pathname.match(/^\/api\/laundry-machines\/([^/]+)$/);
      if (laundryMatch && request.method === "PUT") {
        const machineId = decodeURIComponent(laundryMatch[1]);
        const body = await request.json();
        const trimmedName = String(body.name || "").trim();
        if (!trimmedName) {
          return jsonResponse({ error: "El nombre de la máquina es obligatorio" }, 400);
        }

        await env.DB.prepare(
          `UPDATE machines
           SET name = ?
           WHERE id = ? AND machine_type IN ('Lavadora', 'Secadora')`
        )
          .bind(trimmedName, machineId)
          .run();

        return jsonResponse({ ok: true, id: machineId, name: trimmedName });
      }

      if (laundryMatch && request.method === "DELETE") {
        const machineId = decodeURIComponent(laundryMatch[1]);
        await env.DB.batch([
          env.DB.prepare(`DELETE FROM sales_events WHERE machine_id = ?`).bind(machineId),
          env.DB.prepare(`DELETE FROM machines WHERE id = ? AND machine_type IN ('Lavadora', 'Secadora')`).bind(machineId)
        ]);
        return jsonResponse({ ok: true });
      }

      if (pathname === "/api/vendings" && request.method === "POST") {
        const body = await request.json();
        const countRow = await env.DB.prepare(
          `SELECT COUNT(*) AS cnt FROM machines WHERE machine_type = 'Vending'`
        ).first();
        const nextNum = (Number(countRow?.cnt) || 0) + 1;
        const nextOrder = await getNextGroupSortOrder(env.DB, "Vending");

        const vendingId = `vending-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const statements = [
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
            nextOrder
          )
        ];

        if (body.createInitialCategory !== false) {
          const catId = `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const prodId = `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          statements.push(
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
          );
        }

        await env.DB.batch(statements);
        return jsonResponse({ ok: true, id: vendingId }, 201);
      }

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

      const catMatch = pathname.match(/^\/api\/categories\/([^/]+)$/);
      if (catMatch && request.method === "PUT") {
        const catId = decodeURIComponent(catMatch[1]);
        const body = await request.json();
        await env.DB.prepare(`UPDATE vending_categories SET name = ? WHERE id = ?`).bind(body.name, catId).run();
        return jsonResponse({ ok: true });
      }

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

      const prodMatch = pathname.match(/^\/api\/products\/([^/]+)$/);
      if (prodMatch && request.method === "PUT") {
        const prodId = decodeURIComponent(prodMatch[1]);
        const body = await request.json();
        await env.DB.prepare(
          `UPDATE vending_products
           SET name = ?, price_eur = ?, stock_units = ?, min_stock_units = ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`
        )
          .bind(
            body.name,
            Number(body.price) || 0,
            Math.floor(Number(body.stock) || 0),
            Math.floor(Number(body.minStock) || 0),
            prodId
          )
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
```[cite: 1]

---

### ✅ Cómo verificar en D1 y en el gráfico

<Steps>
  <Step subtitle="En la consola SQL de D1" title="Normaliza el sort_order de las máquinas existentes">
    Si ya creaste máquinas en la prueba anterior con `sort_order` suelto, actualiza su `sort_order` por grupo para que queden limpias (`1001..` lavadoras, `2001..` secadoras, `3001..` vending):
    ```sql
    WITH ordered AS (
      SELECT
        id,
        CASE machine_type
          WHEN 'Lavadora' THEN 1000 + ROW_NUMBER() OVER (PARTITION BY machine_type ORDER BY created_at ASC, rowid ASC)
          WHEN 'Secadora' THEN 2000 + ROW_NUMBER() OVER (PARTITION BY machine_type ORDER BY created_at ASC, rowid ASC)
          ELSE 3000 + ROW_NUMBER() OVER (PARTITION BY machine_type ORDER BY created_at ASC, rowid ASC)
        END AS new_sort
      FROM machines
    )
    UPDATE machines
    SET sort_order = (SELECT new_sort FROM ordered WHERE ordered.id = machines.id);
    ```
    *Verification:* Ejecuta `SELECT id, name, machine_type, sort_order FROM machines ORDER BY sort_order ASC;` y confirma que todas las lavadoras están en `1000s`, las secadoras en `2000s` y las vending en `3000s`.
  </Step>
  <Step subtitle="En GitHub y Cloudflare" title="Sube el index.js actualizado y despliega">
    Copia el `index.js` completo en `src/index.js`, haz `commit` y `push` a `main`, y espera a que termine el despliegue en Cloudflare Workers & Pages[cite: 1, 4].
    *Verification:* Abre `[https://lavanderia-cleo.keronas.workers.dev/](https://lavanderia-cleo.keronas.workers.dev/)` y pulsa **Actualizar D1** sin errores en la nota inferior[cite: 2].
  </Step>
  <Step subtitle="En el primer panel" title="Agrega lavadoras/secadoras con nombres distintos">
    Crea por ejemplo una lavadora llamada `Lavadora 3` y luego otra llamada `Lavadora 1`, y agrega una secadora nueva[cite: 7].
    *Verification:* En **Ventas del mes por máquina**, «Lavadora 3» aparece antes que «Lavadora 1» al final del grupo de lavadoras, seguida por el grupo completo de secadoras y al final las vending[cite: 7].
  </Step>
</Steps>
