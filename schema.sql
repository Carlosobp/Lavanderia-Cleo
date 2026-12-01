PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS machines (
  id TEXT PRIMARY KEY,
  num_text TEXT NOT NULL,
  name TEXT NOT NULL,
  machine_type TEXT NOT NULL CHECK (machine_type IN ('Lavadora', 'Secadora', 'Vending')),
  conn_type TEXT DEFAULT 'SIM 4G / LTE-M',
  conn_status TEXT DEFAULT 'En línea',
  iccid TEXT DEFAULT '',
  imei TEXT DEFAULT '',
  apn TEXT DEFAULT '',
  sort_order INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vending_categories (
  id TEXT PRIMARY KEY,
  vending_id TEXT NOT NULL,
  name TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0,
  FOREIGN KEY (vending_id) REFERENCES machines(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS vending_products (
  id TEXT PRIMARY KEY,
  vending_id TEXT NOT NULL,
  category_id TEXT NOT NULL,
  name TEXT NOT NULL,
  price_eur REAL NOT NULL DEFAULT 0,
  stock_units INTEGER NOT NULL DEFAULT 0,
  min_stock_units INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (vending_id) REFERENCES machines(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES vending_categories(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS sales_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  machine_id TEXT NOT NULL,
  product_id TEXT,
  category_type TEXT NOT NULL CHECK (category_type IN ('lavanderia', 'vending')),
  amount_eur REAL NOT NULL,
  occurred_at TEXT NOT NULL,
  FOREIGN KEY (machine_id) REFERENCES machines(id) ON DELETE CASCADE
);

-- Máquinas iniciales (8 de lavandería + 2 vending machines)
INSERT OR IGNORE INTO machines (id, num_text, name, machine_type, conn_type, conn_status, iccid, imei, apn, sort_order) VALUES
  ('L1', '#1', 'Lavadora #1', 'Lavadora', 'Ethernet / IP local', 'En línea', '', '', '', 1),
  ('L2', '#2', 'Lavadora #2', 'Lavadora', 'Ethernet / IP local', 'En línea', '', '', '', 2),
  ('L3', '#3', 'Lavadora #3', 'Lavadora', 'Ethernet / IP local', 'En línea', '', '', '', 3),
  ('L4', '#4', 'Lavadora #4', 'Lavadora', 'Ethernet / IP local', 'En línea', '', '', '', 4),
  ('L5', '#5', 'Lavadora #5', 'Lavadora', 'Ethernet / IP local', 'En línea', '', '', '', 5),
  ('S1', '#1', 'Secadora #1', 'Secadora', 'Ethernet / IP local', 'En línea', '', '', '', 6),
  ('S2', '#2', 'Secadora #2', 'Secadora', 'Ethernet / IP local', 'En línea', '', '', '', 7),
  ('S3', '#3', 'Secadora #3', 'Secadora', 'Ethernet / IP local', 'En línea', '', '', '', 8),
  ('vending-1', '#1', 'Vending de detergentes', 'Vending', 'SIM 4G / LTE-M', 'En línea', '8934070192837465011', '358912094411001', 'cleo-m2m.iot.es', 9),
  ('vending-2', '#2', 'Vending de botanas', 'Vending', 'SIM 4G / LTE-M', 'Fuera de línea', '8934070192837465022', '358912094411002', 'cleo-m2m.iot.es', 10);

-- Categorías iniciales de vending
INSERT OR IGNORE INTO vending_categories (id, vending_id, name, sort_order) VALUES
  ('cat-detergentes', 'vending-1', 'Detergentes', 1),
  ('cat-suavizantes', 'vending-1', 'Suavizantes', 2),
  ('cat-botanas', 'vending-2', 'Bebidas y botanas', 1);

-- Productos iniciales
INSERT OR IGNORE INTO vending_products (id, vending_id, category_id, name, price_eur, stock_units, min_stock_units) VALUES
  ('det-ariel', 'vending-1', 'cat-detergentes', 'Ariel', 2.20, 3, 4),
  ('det-skip', 'vending-1', 'cat-detergentes', 'Skip', 2.10, 7, 4),
  ('det-colon', 'vending-1', 'cat-detergentes', 'Colon', 1.90, 2, 4),
  ('det-dixan', 'vending-1', 'cat-detergentes', 'Dixan', 2.10, 8, 4),
  ('det-wipp', 'vending-1', 'cat-detergentes', 'Wipp Express', 2.00, 6, 4),
  ('det-norit', 'vending-1', 'cat-detergentes', 'Norit', 2.30, 9, 4),
  ('suav-vernel', 'vending-1', 'cat-suavizantes', 'Vernel', 1.80, 3, 4),
  ('suav-mimosin', 'vending-1', 'cat-suavizantes', 'Mimosín', 1.80, 8, 4),
  ('suav-lenor', 'vending-1', 'cat-suavizantes', 'Lenor', 2.00, 7, 4),
  ('suav-flor', 'vending-1', 'cat-suavizantes', 'Flor', 1.70, 6, 4),
  ('suav-san', 'vending-1', 'cat-suavizantes', 'San', 1.60, 10, 4),
  ('suav-norit', 'vending-1', 'cat-suavizantes', 'Norit', 1.90, 5, 4),
  ('bot-font-vella', 'vending-2', 'cat-botanas', 'Font Vella', 1.20, 9, 5),
  ('bot-coca-cola', 'vending-2', 'cat-botanas', 'Coca-Cola', 1.50, 4, 5),
  ('bot-aquarius', 'vending-2', 'cat-botanas', 'Aquarius', 1.50, 8, 5),
  ('bot-lays', 'vending-2', 'cat-botanas', 'Lay''s (al punto de sal)', 1.40, 3, 5),
  ('bot-doritos', 'vending-2', 'cat-botanas', 'Doritos (Tex-Mex)', 1.50, 7, 5),
  ('bot-ruffles', 'vending-2', 'cat-botanas', 'Ruffles (jamón)', 1.50, 6, 5),
  ('bot-cheetos', 'vending-2', 'cat-botanas', 'Cheetos (Pandilla o Pelotazos)', 1.40, 2, 5),
  ('bot-gublins', 'vending-2', 'cat-botanas', 'Gublins / Aspitos', 1.20, 8, 5),
  ('bot-kitkat', 'vending-2', 'cat-botanas', 'KitKat', 1.30, 10, 5),
  ('bot-kinder-bueno', 'vending-2', 'cat-botanas', 'Kinder Bueno', 1.60, 6, 5),
  ('bot-oreo', 'vending-2', 'cat-botanas', 'Oreo', 1.25, 9, 5),
  ('bot-filipinos', 'vending-2', 'cat-botanas', 'Filipinos', 1.35, 7, 5);

-- Ventas de ejemplo del mes en curso para que los gráficos arranquen con datos reales de D1
INSERT INTO sales_events (machine_id, category_type, amount_eur, occurred_at) VALUES
  ('L1', 'lavanderia', 410.00, datetime('now', '-2 days')),
  ('L2', 'lavanderia', 392.50, datetime('now', '-2 days')),
  ('L3', 'lavanderia', 438.00, datetime('now', '-1 day')),
  ('L4', 'lavanderia', 365.00, datetime('now', '-1 day')),
  ('L5', 'lavanderia', 388.50, datetime('now', '-1 day')),
  ('S1', 'lavanderia', 275.00, datetime('now', '-3 days')),
  ('S2', 'lavanderia', 260.00, datetime('now', '-2 days')),
  ('S3', 'lavanderia', 248.00, datetime('now', '-1 day')),
  ('vending-1', 'vending', 194.50, datetime('now', '-1 day')),
  ('vending-2', 'vending', 142.80, datetime('now', '-1 day')),
  ('L1', 'lavanderia', 46.50, datetime('now')),
  ('S1', 'lavanderia', 40.00, datetime('now')),
  ('vending-1', 'vending', 19.40, datetime('now'));
