import mysql from 'mysql2/promise';
import type { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { ALL_PRODUCTS } from '../src/data/products.ts';
import type { CategoryId, Product, ProductVariant } from '../src/types/catalog.ts';

export type OrderStatus = 'novo' | 'separado' | 'entregue' | 'cancelado';

export interface StoredOrderItem {
  id?: number;
  productId: string;
  productCode: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  unitPrice: number;
  fragrance?: string | null;
  color?: string | null;
  quantity: number;
  subtotal: number;
}

export interface StoredOrder {
  id: number;
  orderCode: string;
  customerName: string;
  condoName: string;
  houseOrApt: string;
  phone: string;
  addressRef: string;
  paymentMethod: 'pix' | 'cartao' | 'dinheiro';
  observations: string;
  subtotal: number;
  shippingFee: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
  items: StoredOrderItem[];
}

export const SCHEMA_SQL = `CREATE TABLE IF NOT EXISTS products (
  id VARCHAR(32) PRIMARY KEY,
  code VARCHAR(32) NOT NULL,
  code_number INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(64) NOT NULL,
  variants_json JSON NOT NULL,
  fragrances_json JSON NULL,
  colors_json JSON NULL,
  description TEXT NULL,
  highlight VARCHAR(255) NULL,
  page INT NOT NULL DEFAULT 1,
  featured TINYINT(1) NOT NULL DEFAULT 0,
  image_url VARCHAR(512) NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_category (category),
  INDEX idx_code_number (code_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_code VARCHAR(32) NOT NULL UNIQUE,
  customer_name VARCHAR(255) NOT NULL,
  condo_name VARCHAR(255) NOT NULL,
  house_or_apt VARCHAR(120) NOT NULL,
  phone VARCHAR(64) NULL,
  address_ref VARCHAR(255) NULL,
  payment_method VARCHAR(32) NOT NULL,
  observations TEXT NULL,
  subtotal DECIMAL(10, 2) NOT NULL,
  shipping_fee DECIMAL(10, 2) NOT NULL DEFAULT 10.00,
  total DECIMAL(10, 2) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'novo',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_status (status),
  INDEX idx_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id VARCHAR(32) NOT NULL,
  product_code VARCHAR(32) NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  variant_id VARCHAR(64) NOT NULL,
  variant_label VARCHAR(120) NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  fragrance VARCHAR(120) NULL,
  color VARCHAR(120) NULL,
  quantity INT NOT NULL,
  subtotal DECIMAL(10, 2) NOT NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS app_settings (
  setting_key VARCHAR(64) PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_images (
  id VARCHAR(64) PRIMARY KEY,
  mime_type VARCHAR(64) NOT NULL,
  image_data LONGBLOB NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;

let pool: Pool | null = null;
let schemaInitialized = false;
let lastConnectionError: string | null = null;

// In-memory fallback stores when Hostinger MySQL env vars are not configured yet
const memoryProducts: Array<Product & { active?: boolean }> = ALL_PRODUCTS.map((p) => ({
  ...p,
  active: true,
  variants: p.variants.map((v) => ({ ...v })),
}));
const memoryOrders: StoredOrder[] = [];
let memoryOrderCounter = 1;
const memorySettings = new Map<string, string>();
const memoryImages = new Map<string, { mimeType: string; data: Buffer }>();

export function isMySqlConfigured(): boolean {
  return Boolean(
    process.env.MYSQL_HOST?.trim() &&
      process.env.MYSQL_USER?.trim() &&
      process.env.MYSQL_DATABASE?.trim()
  );
}

export function getLastConnectionError(): string | null {
  return lastConnectionError;
}

export function getPool(): Pool | null {
  if (!isMySqlConfigured()) {
    return null;
  }
  if (!pool) {
    const port = Number(process.env.MYSQL_PORT) || 3306;
    const useSsl = process.env.MYSQL_SSL === 'true';
    pool = mysql.createPool({
      host: process.env.MYSQL_HOST!.trim(),
      port,
      user: process.env.MYSQL_USER!.trim(),
      password: process.env.MYSQL_PASSWORD ?? '',
      database: process.env.MYSQL_DATABASE!.trim(),
      waitForConnections: true,
      connectionLimit: 10,
      connectTimeout: 8000,
      charset: 'utf8mb4',
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    });
  }
  return pool;
}

function parseJsonField<T>(val: unknown, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

function rowToProduct(row: RowDataPacket): Product {
  const parsedVariants = parseJsonField<ProductVariant[]>(row.variants_json, []);
  const parsedFragrances = parseJsonField<string[] | undefined>(row.fragrances_json, undefined);
  const parsedColors = parseJsonField<string[] | undefined>(row.colors_json, undefined);
  return {
    id: String(row.id),
    code: String(row.code),
    codeNumber: Number(row.code_number),
    name: String(row.name),
    category: row.category as CategoryId,
    variants: Array.isArray(parsedVariants) ? parsedVariants : [],
    fragrances: Array.isArray(parsedFragrances) ? parsedFragrances : undefined,
    colors: Array.isArray(parsedColors) ? parsedColors : undefined,
    description: row.description ? String(row.description) : undefined,
    highlight: row.highlight ? String(row.highlight) : undefined,
    page: Number(row.page) || 1,
    featured: Boolean(row.featured),
    imageUrl: row.image_url ? String(row.image_url) : undefined,
  };
}

export async function ensureSchemaAndSeed(): Promise<{ connected: boolean; seededCount: number; error?: string }> {
  const db = getPool();
  if (!db) {
    return { connected: false, seededCount: 0 };
  }

  try {
    const conn = await db.getConnection();
    try {
      if (!schemaInitialized) {
        const statements = SCHEMA_SQL.split(';')
          .map((s) => s.trim())
          .filter(Boolean);
        for (const stmt of statements) {
          await conn.query(stmt);
        }
        schemaInitialized = true;
      }

      const [rows] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM products');
      const count = Number(rows[0]?.cnt ?? 0);
      let seededCount = 0;

      if (count === 0) {
        for (const p of ALL_PRODUCTS) {
          await conn.execute(
            `INSERT INTO products
              (id, code, code_number, name, category, variants_json, fragrances_json, colors_json, description, highlight, page, featured, image_url, active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            [
              p.id,
              p.code,
              p.codeNumber,
              p.name,
              p.category,
              JSON.stringify(p.variants),
              p.fragrances ? JSON.stringify(p.fragrances) : null,
              p.colors ? JSON.stringify(p.colors) : null,
              p.description ?? null,
              p.highlight ?? null,
              p.page,
              p.featured ? 1 : 0,
              p.imageUrl ?? null,
            ]
          );
          seededCount++;
        }
      }

      lastConnectionError = null;
      return { connected: true, seededCount };
    } finally {
      conn.release();
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro desconhecido ao conectar no MySQL';
    lastConnectionError = message;
    return { connected: false, seededCount: 0, error: message };
  }
}

export async function testMySqlConnection(): Promise<boolean> {
  const db = getPool();
  if (!db) return false;
  try {
    await db.query('SELECT 1');
    lastConnectionError = null;
    return true;
  } catch (err) {
    lastConnectionError = err instanceof Error ? err.message : 'Falha de conexão MySQL';
    return false;
  }
}

export async function getActiveProducts(): Promise<{ products: Product[]; source: 'mysql' | 'local' }> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT * FROM products WHERE active = 1 ORDER BY code_number ASC'
      );
      return { products: rows.map(rowToProduct), source: 'mysql' };
    } catch {
      // Fall through to local catalog
    }
  }
  return { products: memoryProducts.filter((p) => p.active !== false), source: 'local' };
}

export async function getAllProductsAdmin(): Promise<{
  products: Array<Product & { active: boolean }>;
  source: 'mysql' | 'local';
}> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT * FROM products ORDER BY code_number ASC'
      );
      return {
        products: rows.map((r) => ({ ...rowToProduct(r), active: Boolean(r.active) })),
        source: 'mysql',
      };
    } catch {
      // Fall through
    }
  }
  return {
    products: memoryProducts.map((p) => ({ ...p, active: p.active !== false })),
    source: 'local',
  };
}

export async function upsertProduct(
  input: Omit<Product, 'id'> & { id?: string; active?: boolean }
): Promise<{ product: Product & { active: boolean }; source: 'mysql' | 'local' }> {
  const id = input.id?.trim() || `prod-${String(input.codeNumber).padStart(3, '0')}`;
  const active = input.active ?? true;
  const product: Product & { active: boolean } = {
    id,
    code: input.code,
    codeNumber: input.codeNumber,
    name: input.name,
    category: input.category,
    variants: input.variants,
    fragrances: input.fragrances,
    colors: input.colors,
    description: input.description,
    highlight: input.highlight,
    page: input.page || 1,
    featured: Boolean(input.featured),
    imageUrl: input.imageUrl,
    active,
  };

  const db = getPool();
  if (db) {
    await ensureSchemaAndSeed();
    await db.execute(
      `INSERT INTO products
        (id, code, code_number, name, category, variants_json, fragrances_json, colors_json, description, highlight, page, featured, image_url, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        code = VALUES(code),
        code_number = VALUES(code_number),
        name = VALUES(name),
        category = VALUES(category),
        variants_json = VALUES(variants_json),
        fragrances_json = VALUES(fragrances_json),
        colors_json = VALUES(colors_json),
        description = VALUES(description),
        highlight = VALUES(highlight),
        page = VALUES(page),
        featured = VALUES(featured),
        image_url = VALUES(image_url),
        active = VALUES(active)`,
      [
        product.id,
        product.code,
        product.codeNumber,
        product.name,
        product.category,
        JSON.stringify(product.variants),
        product.fragrances ? JSON.stringify(product.fragrances) : null,
        product.colors ? JSON.stringify(product.colors) : null,
        product.description ?? null,
        product.highlight ?? null,
        product.page,
        product.featured ? 1 : 0,
        product.imageUrl ?? null,
        active ? 1 : 0,
      ]
    );
    return { product, source: 'mysql' };
  }

  const idx = memoryProducts.findIndex((p) => p.id === id);
  if (idx >= 0) {
    memoryProducts[idx] = product;
  } else {
    memoryProducts.push(product);
  }
  return { product, source: 'local' };
}

export async function toggleProductActiveInDb(
  productId: string,
  active: boolean
): Promise<{ updated: boolean; source: 'mysql' | 'local' }> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [res] = await db.execute<ResultSetHeader>(
        'UPDATE products SET active = ? WHERE id = ?',
        [active ? 1 : 0, productId]
      );
      return { updated: res.affectedRows > 0, source: 'mysql' };
    } catch {
      // Fall through
    }
  }
  const target = memoryProducts.find((p) => p.id === productId);
  if (target) {
    target.active = active;
    return { updated: true, source: 'local' };
  }
  return { updated: false, source: 'local' };
}

export async function saveProductImageInDb(
  id: string,
  mimeType: string,
  data: Buffer
): Promise<{ savedToDb: boolean }> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      await db.execute(
        `INSERT INTO product_images (id, mime_type, image_data)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE mime_type = VALUES(mime_type), image_data = VALUES(image_data)`,
        [id, mimeType, data]
      );
      return { savedToDb: true };
    } catch {
      // Fall through
    }
  }
  memoryImages.set(id, { mimeType, data });
  return { savedToDb: false };
}

export async function getProductImageFromDb(
  id: string
): Promise<{ mimeType: string; data: Buffer } | null> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT mime_type, image_data FROM product_images WHERE id = ? LIMIT 1',
        [id]
      );
      if (rows.length > 0 && rows[0].image_data) {
        const raw = rows[0].image_data;
        const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw as Uint8Array);
        return { mimeType: String(rows[0].mime_type), data: buf };
      }
    } catch {
      // Fall through
    }
  }
  return memoryImages.get(id) ?? null;
}

export async function createOrderInDb(orderData: {
  orderCode: string;
  customerName: string;
  condoName: string;
  houseOrApt: string;
  phone: string;
  addressRef: string;
  paymentMethod: 'pix' | 'cartao' | 'dinheiro';
  observations: string;
  subtotal: number;
  shippingFee: number;
  total: number;
  items: StoredOrderItem[];
}): Promise<{ order: StoredOrder; savedToDb: boolean }> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const conn = await db.getConnection();
      try {
        await conn.beginTransaction();
        const [orderResult] = await conn.execute<ResultSetHeader>(
          `INSERT INTO orders
            (order_code, customer_name, condo_name, house_or_apt, phone, address_ref, payment_method, observations, subtotal, shipping_fee, total, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'novo')`,
          [
            orderData.orderCode,
            orderData.customerName,
            orderData.condoName,
            orderData.houseOrApt,
            orderData.phone,
            orderData.addressRef,
            orderData.paymentMethod,
            orderData.observations,
            orderData.subtotal,
            orderData.shippingFee,
            orderData.total,
          ]
        );

        const orderId = orderResult.insertId;
        for (const item of orderData.items) {
          await conn.execute(
            `INSERT INTO order_items
              (order_id, product_id, product_code, product_name, variant_id, variant_label, unit_price, fragrance, color, quantity, subtotal)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              orderId,
              item.productId,
              item.productCode,
              item.productName,
              item.variantId,
              item.variantLabel,
              item.unitPrice,
              item.fragrance ?? null,
              item.color ?? null,
              item.quantity,
              item.subtotal,
            ]
          );
        }

        await conn.commit();
        return {
          order: {
            id: orderId,
            ...orderData,
            status: 'novo',
            createdAt: new Date().toISOString(),
          },
          savedToDb: true,
        };
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    } catch (err) {
      lastConnectionError = err instanceof Error ? err.message : 'Erro ao gravar pedido no MySQL';
    }
  }

  const memOrder: StoredOrder = {
    id: memoryOrderCounter++,
    ...orderData,
    status: 'novo',
    createdAt: new Date().toISOString(),
  };
  memoryOrders.unshift(memOrder);
  return { order: memOrder, savedToDb: false };
}

export async function listOrdersFromDb(): Promise<{ orders: StoredOrder[]; source: 'mysql' | 'local' }> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [orderRows] = await db.query<RowDataPacket[]>(
        'SELECT * FROM orders ORDER BY created_at DESC LIMIT 100'
      );
      if (orderRows.length === 0) {
        return { orders: [], source: 'mysql' };
      }

      const orderIds = orderRows.map((o) => Number(o.id));
      const placeholders = orderIds.map(() => '?').join(',');
      const [itemRows] = await db.query<RowDataPacket[]>(
        `SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`,
        orderIds
      );

      const itemsByOrder = new Map<number, StoredOrderItem[]>();
      for (const r of itemRows) {
        const oid = Number(r.order_id);
        const list = itemsByOrder.get(oid) ?? [];
        list.push({
          id: Number(r.id),
          productId: String(r.product_id),
          productCode: String(r.product_code),
          productName: String(r.product_name),
          variantId: String(r.variant_id),
          variantLabel: String(r.variant_label),
          unitPrice: Number(r.unit_price),
          fragrance: r.fragrance ? String(r.fragrance) : null,
          color: r.color ? String(r.color) : null,
          quantity: Number(r.quantity),
          subtotal: Number(r.subtotal),
        });
        itemsByOrder.set(oid, list);
      }

      const validStatuses = new Set<OrderStatus>(['novo', 'separado', 'entregue', 'cancelado']);
      const orders: StoredOrder[] = orderRows.map((o) => {
        const rawStatus = String(o.status || 'novo').trim().toLowerCase() as OrderStatus;
        return {
          id: Number(o.id),
          orderCode: String(o.order_code || ''),
          customerName: String(o.customer_name || ''),
          condoName: String(o.condo_name || ''),
          houseOrApt: String(o.house_or_apt || ''),
          phone: o.phone ? String(o.phone) : '',
          addressRef: o.address_ref ? String(o.address_ref) : '',
          paymentMethod: (o.payment_method as 'pix' | 'cartao' | 'dinheiro') || 'pix',
          observations: o.observations ? String(o.observations) : '',
          subtotal: Number(o.subtotal) || 0,
          shippingFee: Number(o.shipping_fee) || 0,
          total: Number(o.total) || 0,
          status: validStatuses.has(rawStatus) ? rawStatus : 'novo',
          createdAt: o.created_at instanceof Date ? o.created_at.toISOString() : String(o.created_at || ''),
          items: itemsByOrder.get(Number(o.id)) ?? [],
        };
      });

      return { orders, source: 'mysql' };
    } catch {
      // Fall through to memory
    }
  }
  return { orders: memoryOrders, source: 'local' };
}

export async function updateOrderStatusInDb(
  orderId: number,
  status: OrderStatus
): Promise<{ updated: boolean; source: 'mysql' | 'local' }> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [res] = await db.execute<ResultSetHeader>(
        'UPDATE orders SET status = ? WHERE id = ?',
        [status, orderId]
      );
      return { updated: res.affectedRows > 0, source: 'mysql' };
    } catch {
      // Fall through
    }
  }
  const target = memoryOrders.find((o) => o.id === orderId);
  if (target) {
    target.status = status;
    return { updated: true, source: 'local' };
  }
  return { updated: false, source: 'local' };
}

export async function getSetting(key: string): Promise<string | null> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT setting_value FROM app_settings WHERE setting_key = ? LIMIT 1',
        [key]
      );
      if (rows.length > 0) {
        return String(rows[0].setting_value);
      }
    } catch {
      // Fall back to memory
    }
  }
  return memorySettings.get(key) ?? null;
}

export async function setSettingIfAbsent(key: string, value: string): Promise<boolean> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [res] = await db.execute<ResultSetHeader>(
        'INSERT IGNORE INTO app_settings (setting_key, setting_value) VALUES (?, ?)',
        [key, value]
      );
      if (res.affectedRows > 0) {
        memorySettings.set(key, value);
        return true;
      }
      return false;
    } catch {
      // Fall through
    }
  }
  if (memorySettings.has(key)) return false;
  memorySettings.set(key, value);
  return true;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      await db.execute(
        `INSERT INTO app_settings (setting_key, setting_value)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [key, value]
      );
      memorySettings.set(key, value);
      return;
    } catch {
      // Fall through
    }
  }
  memorySettings.set(key, value);
}

function sqlLiteral(value: string | null | undefined): string {
  if (value === null || value === undefined) return 'NULL';
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n');
  return `'${escaped}'`;
}

export function generateFullHostingerSql(): string {
  const inserts = ALL_PRODUCTS.map((p) => {
    const values = [
      sqlLiteral(p.id),
      sqlLiteral(p.code),
      String(p.codeNumber),
      sqlLiteral(p.name),
      sqlLiteral(p.category),
      sqlLiteral(JSON.stringify(p.variants)),
      p.fragrances ? sqlLiteral(JSON.stringify(p.fragrances)) : 'NULL',
      p.colors ? sqlLiteral(JSON.stringify(p.colors)) : 'NULL',
      sqlLiteral(p.description ?? null),
      sqlLiteral(p.highlight ?? null),
      String(p.page || 1),
      p.featured ? '1' : '0',
      sqlLiteral(p.imageUrl ?? null),
      '1',
    ].join(', ');
    return `INSERT IGNORE INTO products (id, code, code_number, name, category, variants_json, fragrances_json, colors_json, description, highlight, page, featured, image_url, active) VALUES (${values});`;
  });

  return `${SCHEMA_SQL}\n\n-- Carga inicial dos ${ALL_PRODUCTS.length} produtos do catalogo Lojao da 7\n${inserts.join('\n')}\n`;
}

