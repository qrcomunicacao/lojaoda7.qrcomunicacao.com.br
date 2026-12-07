import mysql from 'mysql2/promise';
import type { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { ALL_PRODUCTS } from '../src/data/products.ts';
import { CATEGORIES } from '../src/data/categories.ts';
import type { CategoryId, CategoryInfo, Product, ProductVariant } from '../src/types/catalog.ts';

export type OrderStatus = 'novo' | 'separado' | 'entregue' | 'cancelado';
export type AdminRole = 'admin' | 'operador';

export interface StoredAdminUser {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
  active: boolean;
  createdAt: string;
}

export interface StoredAdminUserWithHash extends StoredAdminUser {
  passwordHash: string;
}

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  short_name VARCHAR(60) NOT NULL,
  description VARCHAR(500) NULL,
  page_range VARCHAR(32) NOT NULL DEFAULT '-',
  icon_name VARCHAR(40) NOT NULL DEFAULT 'Sparkles',
  badge_color VARCHAR(32) NOT NULL DEFAULT 'emerald',
  parent_id VARCHAR(64) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS admin_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL DEFAULT 'operador',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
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
const memoryCategories: Array<CategoryInfo & { parentId: string | null; sortOrder: number; active: boolean }> = CATEGORIES.map((c, idx) => ({
  ...c,
  parentId: c.parentId ?? null,
  sortOrder: idx + 1,
  active: true,
}));
const memoryAdminUsers: StoredAdminUserWithHash[] = [];
let memoryAdminUserCounter = 1;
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
        // Safe migration for existing installations without parent_id column
        try {
          const [colRows] = await conn.query<RowDataPacket[]>(
            "SHOW COLUMNS FROM categories LIKE 'parent_id'"
          );
          if (colRows.length === 0) {
            await conn.query('ALTER TABLE categories ADD COLUMN parent_id VARCHAR(64) NULL AFTER badge_color');
          }
        } catch {
          // ignore if already exists
        }
        schemaInitialized = true;
      }

      const [catRows] = await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM categories');
      const catCount = Number(catRows[0]?.cnt ?? 0);
      if (catCount === 0) {
        for (let i = 0; i < CATEGORIES.length; i++) {
          const c = CATEGORIES[i];
          await conn.execute(
            `INSERT INTO categories
              (id, name, short_name, description, page_range, icon_name, badge_color, sort_order, active)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            [c.id, c.name, c.shortName, c.description ?? '', c.pageRange || '-', c.iconName, c.badgeColor, i + 1]
          );
        }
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

function rowToCategory(
  row: RowDataPacket
): CategoryInfo & { parentId: string | null; sortOrder: number; active: boolean } {
  return {
    id: String(row.id),
    name: String(row.name),
    shortName: String(row.short_name || row.name),
    description: row.description ? String(row.description) : '',
    pageRange: row.page_range ? String(row.page_range) : '-',
    iconName: row.icon_name ? String(row.icon_name) : 'Sparkles',
    badgeColor: row.badge_color ? String(row.badge_color) : 'emerald',
    parentId: row.parent_id ? String(row.parent_id) : null,
    sortOrder: Number(row.sort_order) || 0,
    active: Boolean(row.active),
  };
}

export async function getActiveCategories(): Promise<{
  categories: CategoryInfo[];
  source: 'mysql' | 'local';
}> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT * FROM categories WHERE active = 1 ORDER BY sort_order ASC, name ASC'
      );
      return { categories: rows.map(rowToCategory), source: 'mysql' };
    } catch {
      // Fall through to local
    }
  }
  const active = [...memoryCategories]
    .filter((c) => c.active !== false)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'pt-BR'));
  return { categories: active, source: 'local' };
}

export async function getAllCategoriesAdmin(): Promise<{
  categories: Array<CategoryInfo & { parentId: string | null; sortOrder: number; active: boolean; productCount: number }>;
  source: 'mysql' | 'local';
}> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT * FROM categories ORDER BY sort_order ASC, name ASC'
      );
      const [countRows] = await db.query<RowDataPacket[]>(
        'SELECT category, COUNT(*) AS cnt FROM products GROUP BY category'
      );
      const counts = new Map<string, number>();
      for (const r of countRows) {
        counts.set(String(r.category), Number(r.cnt) || 0);
      }
      return {
        categories: rows.map((r) => {
          const cat = rowToCategory(r);
          return { ...cat, productCount: counts.get(cat.id) ?? 0 };
        }),
        source: 'mysql',
      };
    } catch {
      // Fall through
    }
  }
  const counts = new Map<string, number>();
  for (const p of memoryProducts) {
    counts.set(p.category, (counts.get(p.category) ?? 0) + 1);
  }
  const sorted = [...memoryCategories]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'pt-BR'))
    .map((c) => ({ ...c, productCount: counts.get(c.id) ?? 0 }));
  return { categories: sorted, source: 'local' };
}

export async function upsertCategory(input: {
  id: string;
  name: string;
  shortName: string;
  description: string;
  pageRange: string;
  iconName: string;
  badgeColor: string;
  parentId?: string | null;
  sortOrder: number;
  active: boolean;
}): Promise<{
  category: CategoryInfo & { parentId: string | null; sortOrder: number; active: boolean };
  source: 'mysql' | 'local';
}> {
  const category = {
    id: input.id,
    name: input.name,
    shortName: input.shortName,
    description: input.description,
    pageRange: input.pageRange || '-',
    iconName: input.iconName || 'Sparkles',
    badgeColor: input.badgeColor || 'emerald',
    parentId: input.parentId || null,
    sortOrder: input.sortOrder,
    active: input.active,
  };

  const db = getPool();
  if (db) {
    await ensureSchemaAndSeed();
    await db.execute(
      `INSERT INTO categories
        (id, name, short_name, description, page_range, icon_name, badge_color, parent_id, sort_order, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        short_name = VALUES(short_name),
        description = VALUES(description),
        page_range = VALUES(page_range),
        icon_name = VALUES(icon_name),
        badge_color = VALUES(badge_color),
        parent_id = VALUES(parent_id),
        sort_order = VALUES(sort_order),
        active = VALUES(active)`,
      [
        category.id,
        category.name,
        category.shortName,
        category.description,
        category.pageRange,
        category.iconName,
        category.badgeColor,
        category.parentId,
        category.sortOrder,
        category.active ? 1 : 0,
      ]
    );
    return { category, source: 'mysql' };
  }

  const idx = memoryCategories.findIndex((c) => c.id === category.id);
  if (idx >= 0) {
    memoryCategories[idx] = category;
  } else {
    memoryCategories.push(category);
  }
  return { category, source: 'local' };
}

export async function toggleCategoryActiveInDb(
  categoryId: string,
  active: boolean
): Promise<{ updated: boolean; source: 'mysql' | 'local' }> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [res] = await db.execute<ResultSetHeader>(
        'UPDATE categories SET active = ? WHERE id = ?',
        [active ? 1 : 0, categoryId]
      );
      return { updated: res.affectedRows > 0, source: 'mysql' };
    } catch {
      // Fall through
    }
  }
  const target = memoryCategories.find((c) => c.id === categoryId);
  if (target) {
    target.active = active;
    return { updated: true, source: 'local' };
  }
  return { updated: false, source: 'local' };
}

export async function deleteCategoryInDb(
  categoryId: string
): Promise<{ deleted: boolean; reason?: string; source: 'mysql' | 'local' }> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [subRows] = await db.query<RowDataPacket[]>(
        'SELECT COUNT(*) AS cnt FROM categories WHERE parent_id = ?',
        [categoryId]
      );
      const subCount = Number(subRows[0]?.cnt ?? 0);
      if (subCount > 0) {
        return {
          deleted: false,
          reason: `Não é possível excluir: existem ${subCount} subcategoria(s) vinculadas. Exclua ou mova as subcategorias antes.`,
          source: 'mysql',
        };
      }
      const [countRows] = await db.query<RowDataPacket[]>(
        'SELECT COUNT(*) AS cnt FROM products WHERE category = ?',
        [categoryId]
      );
      const linkedCount = Number(countRows[0]?.cnt ?? 0);
      if (linkedCount > 0) {
        return {
          deleted: false,
          reason: `Não é possível excluir: existem ${linkedCount} produto(s) vinculados a esta categoria. Mova-os para outra categoria antes.`,
          source: 'mysql',
        };
      }
      const [res] = await db.execute<ResultSetHeader>('DELETE FROM categories WHERE id = ?', [categoryId]);
      return { deleted: res.affectedRows > 0, source: 'mysql' };
    } catch {
      // Fall through
    }
  }
  const subCount = memoryCategories.filter((c) => c.parentId === categoryId).length;
  if (subCount > 0) {
    return {
      deleted: false,
      reason: `Não é possível excluir: existem ${subCount} subcategoria(s) vinculadas. Exclua ou mova as subcategorias antes.`,
      source: 'local',
    };
  }
  const linkedCount = memoryProducts.filter((p) => p.category === categoryId).length;
  if (linkedCount > 0) {
    return {
      deleted: false,
      reason: `Não é possível excluir: existem ${linkedCount} produto(s) vinculados a esta categoria. Mova-os para outra categoria antes.`,
      source: 'local',
    };
  }
  const idx = memoryCategories.findIndex((c) => c.id === categoryId);
  if (idx >= 0) {
    memoryCategories.splice(idx, 1);
    return { deleted: true, source: 'local' };
  }
  return { deleted: false, source: 'local' };
}

function rowToAdminUser(row: RowDataPacket): StoredAdminUser {
  const rawRole = String(row.role || 'operador').trim().toLowerCase();
  return {
    id: Number(row.id),
    name: String(row.name || ''),
    email: String(row.email || ''),
    role: rawRole === 'admin' ? 'admin' : 'operador',
    active: Boolean(row.active),
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at || ''),
  };
}

export async function listAdminUsersFromDb(): Promise<{
  users: StoredAdminUser[];
  source: 'mysql' | 'local';
}> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT id, name, email, role, active, created_at FROM admin_users ORDER BY id ASC'
      );
      return { users: rows.map(rowToAdminUser), source: 'mysql' };
    } catch {
      // Fall through
    }
  }
  return {
    users: memoryAdminUsers.map(({ passwordHash: _hash, ...rest }) => rest),
    source: 'local',
  };
}

export async function findAdminUserByEmail(email: string): Promise<StoredAdminUserWithHash | null> {
  const normalized = email.trim().toLowerCase();
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT id, name, email, password_hash, role, active, created_at FROM admin_users WHERE LOWER(email) = ? LIMIT 1',
        [normalized]
      );
      if (rows.length > 0) {
        return {
          ...rowToAdminUser(rows[0]),
          passwordHash: String(rows[0].password_hash || ''),
        };
      }
      return null;
    } catch {
      // Fall through
    }
  }
  return memoryAdminUsers.find((u) => u.email.toLowerCase() === normalized) ?? null;
}

export async function countAdminUsers(): Promise<number> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [rows] = await db.query<RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM admin_users');
      return Number(rows[0]?.cnt ?? 0);
    } catch {
      // Fall through
    }
  }
  return memoryAdminUsers.length;
}

export async function createAdminUserInDb(data: {
  name: string;
  email: string;
  passwordHash: string;
  role: AdminRole;
  active: boolean;
}): Promise<{ ok: boolean; user?: StoredAdminUser; error?: string; source: 'mysql' | 'local' }> {
  const normalizedEmail = data.email.trim().toLowerCase();
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [existing] = await db.query<RowDataPacket[]>(
        'SELECT id FROM admin_users WHERE LOWER(email) = ? LIMIT 1',
        [normalizedEmail]
      );
      if (existing.length > 0) {
        return { ok: false, error: 'Já existe um usuário com este login/e-mail.', source: 'mysql' };
      }
      const [res] = await db.execute<ResultSetHeader>(
        'INSERT INTO admin_users (name, email, password_hash, role, active) VALUES (?, ?, ?, ?, ?)',
        [data.name.trim(), normalizedEmail, data.passwordHash, data.role, data.active ? 1 : 0]
      );
      return {
        ok: true,
        user: {
          id: res.insertId,
          name: data.name.trim(),
          email: normalizedEmail,
          role: data.role,
          active: data.active,
          createdAt: new Date().toISOString(),
        },
        source: 'mysql',
      };
    } catch {
      // Fall through
    }
  }

  if (memoryAdminUsers.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    return { ok: false, error: 'Já existe um usuário com este login/e-mail.', source: 'local' };
  }
  const created: StoredAdminUserWithHash = {
    id: memoryAdminUserCounter++,
    name: data.name.trim(),
    email: normalizedEmail,
    passwordHash: data.passwordHash,
    role: data.role,
    active: data.active,
    createdAt: new Date().toISOString(),
  };
  memoryAdminUsers.push(created);
  const { passwordHash: _hash, ...user } = created;
  return { ok: true, user, source: 'local' };
}

export async function updateAdminUserInDb(
  id: number,
  data: {
    name: string;
    email: string;
    role: AdminRole;
    active: boolean;
    passwordHash?: string;
  }
): Promise<{ ok: boolean; user?: StoredAdminUser; error?: string; source: 'mysql' | 'local' }> {
  const normalizedEmail = data.email.trim().toLowerCase();
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [dupRows] = await db.query<RowDataPacket[]>(
        'SELECT id FROM admin_users WHERE LOWER(email) = ? AND id <> ? LIMIT 1',
        [normalizedEmail, id]
      );
      if (dupRows.length > 0) {
        return { ok: false, error: 'Outro usuário já usa este login/e-mail.', source: 'mysql' };
      }
      if (data.passwordHash) {
        const [res] = await db.execute<ResultSetHeader>(
          'UPDATE admin_users SET name = ?, email = ?, role = ?, active = ?, password_hash = ? WHERE id = ?',
          [data.name.trim(), normalizedEmail, data.role, data.active ? 1 : 0, data.passwordHash, id]
        );
        if (res.affectedRows === 0) {
          return { ok: false, error: 'Usuário não encontrado.', source: 'mysql' };
        }
      } else {
        const [res] = await db.execute<ResultSetHeader>(
          'UPDATE admin_users SET name = ?, email = ?, role = ?, active = ? WHERE id = ?',
          [data.name.trim(), normalizedEmail, data.role, data.active ? 1 : 0, id]
        );
        if (res.affectedRows === 0) {
          return { ok: false, error: 'Usuário não encontrado.', source: 'mysql' };
        }
      }
      const [rows] = await db.query<RowDataPacket[]>(
        'SELECT id, name, email, role, active, created_at FROM admin_users WHERE id = ? LIMIT 1',
        [id]
      );
      return {
        ok: true,
        user: rows[0] ? rowToAdminUser(rows[0]) : undefined,
        source: 'mysql',
      };
    } catch {
      // Fall through
    }
  }

  const idx = memoryAdminUsers.findIndex((u) => u.id === id);
  if (idx < 0) {
    return { ok: false, error: 'Usuário não encontrado.', source: 'local' };
  }
  if (memoryAdminUsers.some((u) => u.email.toLowerCase() === normalizedEmail && u.id !== id)) {
    return { ok: false, error: 'Outro usuário já usa este login/e-mail.', source: 'local' };
  }
  const current = memoryAdminUsers[idx];
  const updated: StoredAdminUserWithHash = {
    ...current,
    name: data.name.trim(),
    email: normalizedEmail,
    role: data.role,
    active: data.active,
    passwordHash: data.passwordHash || current.passwordHash,
  };
  memoryAdminUsers[idx] = updated;
  const { passwordHash: _hash, ...user } = updated;
  return { ok: true, user, source: 'local' };
}

export async function toggleAdminUserActiveInDb(
  id: number,
  active: boolean
): Promise<{ updated: boolean; source: 'mysql' | 'local' }> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [res] = await db.execute<ResultSetHeader>(
        'UPDATE admin_users SET active = ? WHERE id = ?',
        [active ? 1 : 0, id]
      );
      return { updated: res.affectedRows > 0, source: 'mysql' };
    } catch {
      // Fall through
    }
  }
  const target = memoryAdminUsers.find((u) => u.id === id);
  if (target) {
    target.active = active;
    return { updated: true, source: 'local' };
  }
  return { updated: false, source: 'local' };
}

export async function deleteAdminUserInDb(
  id: number
): Promise<{ deleted: boolean; source: 'mysql' | 'local' }> {
  const db = getPool();
  if (db) {
    try {
      await ensureSchemaAndSeed();
      const [res] = await db.execute<ResultSetHeader>('DELETE FROM admin_users WHERE id = ?', [id]);
      return { deleted: res.affectedRows > 0, source: 'mysql' };
    } catch {
      // Fall through
    }
  }
  const idx = memoryAdminUsers.findIndex((u) => u.id === id);
  if (idx >= 0) {
    memoryAdminUsers.splice(idx, 1);
    return { deleted: true, source: 'local' };
  }
  return { deleted: false, source: 'local' };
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
  const categoryInserts = CATEGORIES.map((c, idx) => {
    const values = [
      sqlLiteral(c.id),
      sqlLiteral(c.name),
      sqlLiteral(c.shortName),
      sqlLiteral(c.description),
      sqlLiteral(c.pageRange),
      sqlLiteral(c.iconName),
      sqlLiteral(c.badgeColor),
      String(idx + 1),
      '1',
    ].join(', ');
    return `INSERT IGNORE INTO categories (id, name, short_name, description, page_range, icon_name, badge_color, sort_order, active) VALUES (${values});`;
  });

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

  return `${SCHEMA_SQL}\n\n-- Carga inicial das categorias\n${categoryInserts.join('\n')}\n\n-- Carga inicial dos ${ALL_PRODUCTS.length} produtos do catalogo Lojao da 7\n${inserts.join('\n')}\n`;
}

