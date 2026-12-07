import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  createAdminUserInDb,
  createOrderInDb,
  deleteAdminUserInDb,
  deleteCategoryInDb,
  ensureSchemaAndSeed,
  generateFullHostingerSql,
  getActiveCategories,
  getActiveProducts,
  getAllCategoriesAdmin,
  getAllProductsAdmin,
  getLastConnectionError,
  getProductImageFromDb,
  isMySqlConfigured,
  listAdminUsersFromDb,
  listOrdersFromDb,
  saveProductImageInDb,
  testMySqlConnection,
  toggleAdminUserActiveInDb,
  toggleCategoryActiveInDb,
  toggleProductActiveInDb,
  updateAdminUserInDb,
  updateOrderStatusInDb,
  upsertCategory,
  upsertProduct,
} from './server/db.ts';
import type { AdminRole, OrderStatus, StoredOrderItem } from './server/db.ts';
import {
  changeAdminPassword,
  claimFirstAdminAccount,
  getAdminAuthState,
  getEnvAdminEmail,
  hashPassword,
  issueAdminToken,
  requireAdmin,
  requireMasterAdmin,
  verifyAdminLogin,
} from './server/auth.ts';
import type { AuthenticatedAdminRequest } from './server/auth.ts';
import type { CategoryId, ProductVariant } from './src/types/catalog.ts';

const VALID_BADGE_COLORS = new Set([
  'teal',
  'amber',
  'indigo',
  'rose',
  'emerald',
  'blue',
  'zinc',
  'cyan',
  'slate',
]);
const VALID_ICONS = new Set([
  'Sparkles',
  'Layers',
  'Shirt',
  'HeartHandshake',
  'Wrench',
  'Brush',
  'Trash2',
  'Droplets',
  'Package',
  'Tag',
  'Star',
  'Grid',
]);

const VALID_ORDER_STATUSES = new Set<OrderStatus>(['novo', 'separado', 'entregue', 'cancelado']);
const VALID_PAYMENT_METHODS = new Set(['pix', 'cartao', 'dinheiro']);
const FIXED_SHIPPING_FEE = 10;

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isSafeImageUrl(url: unknown): boolean {
  if (url === undefined || url === null || url === '') return true;
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 512) return false;
  if (
    trimmed.startsWith('/images/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/api/product-images/')
  ) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function detectImageMimeFromMagicBytes(buf: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function sanitizeDbErrorSummary(rawError: string | null): string | null {
  if (!rawError) return null;
  if (rawError.includes('using password: NO')) {
    return 'Senha do MySQL não informada em MYSQL_PASSWORD.';
  }
  if (rawError.includes('Access denied')) {
    return 'Acesso negado pelo MySQL da Hostinger. Confirme usuário/senha e libere "%" em Bancos de Dados -> MySQL Remoto no hPanel.';
  }
  if (rawError.includes('ENOTFOUND') || rawError.includes('EAI_AGAIN')) {
    return 'Servidor MySQL não encontrado. Verifique o MYSQL_HOST informado.';
  }
  if (rawError.includes('ECONNREFUSED') || rawError.includes('ETIMEDOUT')) {
    return 'Não foi possível conectar na porta MySQL. Libere o acesso remoto (%) no hPanel da Hostinger.';
  }
  if (rawError.includes('Unknown database')) {
    return 'Banco de dados não encontrado. Verifique o nome em MYSQL_DATABASE.';
  }
  return 'Falha ao conectar no MySQL da Hostinger. Revise as credenciais configuradas.';
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const distPath = path.resolve(process.cwd(), 'dist');
  const distIndex = path.join(distPath, 'index.html');
  const runningCompiledJs = process.argv[1]?.endsWith('server.js') ?? false;
  const isProd = process.env.NODE_ENV === 'production' || (runningCompiledJs && fs.existsSync(distIndex));

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Non-blocking startup initialization (logs safe status only)
  ensureSchemaAndSeed()
    .then((result) => {
      if (result.connected) {
        console.log(`[mysql] Conectado com sucesso (itens inseridos no seed: ${result.seededCount}).`);
      } else if (isMySqlConfigured()) {
        console.warn('[mysql] Credenciais detectadas, mas a conexão inicial falhou. Fallback local ativo.');
      } else {
        console.log('[mysql] Variáveis MYSQL_* ainda não configuradas. Operando com catálogo local até configurar.');
      }
    })
    .catch(() => {
      console.warn('[mysql] Erro na inicialização do banco. Fallback local ativo.');
    });

  // Public Healthcheck
  app.get('/api/health', async (_req: Request, res: Response) => {
    const dbConfigured = isMySqlConfigured();
    const dbConnected = dbConfigured ? await testMySqlConnection() : false;
    res.json({ ok: true, dbConfigured, dbConnected });
  });

  // Public Product Image serving (from MySQL BLOB or memory fallback)
  app.get('/api/product-images/:id', async (req: Request, res: Response) => {
    const imageId = sanitizeString(req.params.id, 64);
    if (!/^[a-zA-Z0-9_-]{4,64}$/.test(imageId)) {
      res.status(400).json({ error: 'ID de imagem inválido.' });
      return;
    }
    const img = await getProductImageFromDb(imageId);
    if (!img) {
      res.status(404).json({ error: 'Imagem não encontrada.' });
      return;
    }
    res.setHeader('Content-Type', img.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(img.data);
  });

  // Public Catalog
  app.get('/api/products', async (_req: Request, res: Response) => {
    try {
      const result = await getActiveProducts();
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao carregar produtos do catálogo.' });
    }
  });

  app.get('/api/categories', async (_req: Request, res: Response) => {
    try {
      const result = await getActiveCategories();
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao carregar categorias do catálogo.' });
    }
  });

  // Public Order Creation (authoritative server-side pricing)
  app.post('/api/orders', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Corpo da requisição inválido.' });
        return;
      }

      const customerName = sanitizeString(body.customerName, 200);
      const condoName = sanitizeString(body.condoName, 200);
      const houseOrApt = sanitizeString(body.houseOrApt, 120);
      const phone = sanitizeString(body.phone, 60);
      const addressRef = sanitizeString(body.addressRef, 250);
      const observations = sanitizeString(body.observations, 500);
      const paymentMethod = sanitizeString(body.paymentMethod, 20);

      if (!customerName || !condoName || !houseOrApt) {
        res.status(400).json({ error: 'Nome, condomínio e casa/apartamento são obrigatórios.' });
        return;
      }

      if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
        res.status(400).json({ error: 'Forma de pagamento inválida.' });
        return;
      }

      if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
        res.status(400).json({ error: 'O pedido precisa ter entre 1 e 100 itens.' });
        return;
      }

      const { products } = await getActiveProducts();
      const productById = new Map(products.map((p) => [p.id, p]));

      const normalizedItems: StoredOrderItem[] = [];
      let subtotal = 0;

      for (const rawItem of body.items) {
        if (!rawItem || typeof rawItem !== 'object') {
          res.status(400).json({ error: 'Item do pedido inválido.' });
          return;
        }
        const itemObj = rawItem as Record<string, unknown>;
        const productId = sanitizeString(itemObj.productId, 64);
        const variantId = sanitizeString(itemObj.variantId, 64);
        const quantity = Number(itemObj.quantity);

        if (!productId || !variantId || !Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
          res.status(400).json({ error: 'Quantidade ou produto inválido no pedido.' });
          return;
        }

        const catalogProduct = productById.get(productId);
        if (!catalogProduct) {
          res.status(400).json({ error: `Produto não encontrado no catálogo ativo: ${productId}` });
          return;
        }

        const variant = catalogProduct.variants.find((v) => v.id === variantId);
        if (!variant) {
          res.status(400).json({ error: `Variação inválida para o produto ${catalogProduct.code}.` });
          return;
        }

        const unitPrice = Number(variant.price);
        const itemSubtotal = Number((unitPrice * quantity).toFixed(2));
        subtotal = Number((subtotal + itemSubtotal).toFixed(2));

        const fragrance = sanitizeString(itemObj.fragrance, 120) || null;
        const color = sanitizeString(itemObj.color, 120) || null;

        normalizedItems.push({
          productId: catalogProduct.id,
          productCode: catalogProduct.code,
          productName: catalogProduct.name,
          variantId: variant.id,
          variantLabel: variant.label,
          unitPrice,
          fragrance,
          color,
          quantity,
          subtotal: itemSubtotal,
        });
      }

      const shippingFee = FIXED_SHIPPING_FEE;
      const total = Number((subtotal + shippingFee).toFixed(2));
      const orderCode = `L7-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const result = await createOrderInDb({
        orderCode,
        customerName,
        condoName,
        houseOrApt,
        phone,
        addressRef,
        paymentMethod: paymentMethod as 'pix' | 'cartao' | 'dinheiro',
        observations,
        subtotal,
        shippingFee,
        total,
        items: normalizedItems,
      });

      res.status(201).json(result);
    } catch {
      res.status(500).json({ error: 'Não foi possível registrar o pedido.' });
    }
  });

  // Admin Auth & Status
  app.get('/api/admin/status', async (_req: Request, res: Response) => {
    try {
      const authState = await getAdminAuthState();
      const dbConfigured = isMySqlConfigured();
      const dbConnected = dbConfigured ? await testMySqlConnection() : false;
      const dbErrorSummary = dbConfigured && !dbConnected ? sanitizeDbErrorSummary(getLastConnectionError()) : null;

      res.json({
        envConfigured: authState.envConfigured,
        hasAdminAccount: authState.hasAdminAccount,
        dbConfigured,
        dbConnected,
        dbErrorSummary,
      });
    } catch {
      res.status(500).json({ error: 'Erro ao verificar estado do painel.' });
    }
  });

  app.post('/api/admin/claim', async (req: Request, res: Response) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
      const result = await claimFirstAdminAccount(email, passcode);
      if (!result.ok || !result.token) {
        res.status(400).json({ error: result.error || 'Não foi possível cadastrar o administrador.' });
        return;
      }
      res.json({
        token: result.token,
        adminEmail: result.adminEmail,
        adminRole: result.adminRole || 'admin',
      });
    } catch {
      res.status(500).json({ error: 'Erro ao configurar acesso administrativo.' });
    }
  });

  app.post('/api/admin/login', async (req: Request, res: Response) => {
    try {
      const email = typeof req.body?.email === 'string' ? req.body.email : '';
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
      const result = await verifyAdminLogin(email, passcode);
      if (!result.valid || !result.adminEmail) {
        res.status(401).json({ error: 'E-mail ou senha incorretos.' });
        return;
      }
      const role = result.adminRole || 'admin';
      res.json({ token: issueAdminToken(result.adminEmail, role), adminEmail: result.adminEmail, adminRole: role });
    } catch {
      res.status(500).json({ error: 'Erro ao validar acesso.' });
    }
  });

  app.get('/api/admin/me', requireAdmin, (req: AuthenticatedAdminRequest, res: Response) => {
    res.json({ email: req.adminEmail || '', role: req.adminRole || 'admin' });
  });

  app.post('/api/admin/change-password', requireAdmin, async (req: Request, res: Response) => {
    try {
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      const result = await changeAdminPassword(currentPassword, newPassword);
      if (!result.ok) {
        res.status(400).json({ error: result.error || 'Não foi possível atualizar a senha.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Erro ao atualizar a senha.' });
    }
  });

  // Protected Admin Routes
  app.get('/api/admin/orders', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await listOrdersFromDb();
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao listar pedidos.' });
    }
  });

  app.post('/api/admin/orders', requireAdmin, async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Corpo da requisição inválido.' });
        return;
      }

      const customerName = sanitizeString(body.customerName, 200);
      const condoName = sanitizeString(body.condoName, 200) || 'Venda Direta / Balcão';
      const houseOrApt = sanitizeString(body.houseOrApt, 120) || '-';
      const phone = sanitizeString(body.phone, 60);
      const addressRef = sanitizeString(body.addressRef, 250);
      const observations = sanitizeString(body.observations, 500);
      const paymentMethod = sanitizeString(body.paymentMethod, 20);
      const initialStatus = (sanitizeString(body.status, 32) || 'novo') as OrderStatus;

      if (!customerName) {
        res.status(400).json({ error: 'Informe o nome do cliente.' });
        return;
      }
      if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
        res.status(400).json({ error: 'Forma de pagamento inválida.' });
        return;
      }
      if (!VALID_ORDER_STATUSES.has(initialStatus)) {
        res.status(400).json({ error: 'Status inicial inválido.' });
        return;
      }
      if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 100) {
        res.status(400).json({ error: 'Inclua pelo menos um item no pedido manual.' });
        return;
      }

      const { products } = await getAllProductsAdmin();
      const productById = new Map(products.map((p) => [p.id, p]));
      const normalizedItems: StoredOrderItem[] = [];
      let subtotal = 0;

      for (const rawItem of body.items) {
        if (!rawItem || typeof rawItem !== 'object') {
          res.status(400).json({ error: 'Item inválido.' });
          return;
        }
        const itemObj = rawItem as Record<string, unknown>;
        const productId = sanitizeString(itemObj.productId, 64);
        const variantId = sanitizeString(itemObj.variantId, 64);
        const quantity = Number(itemObj.quantity);

        if (!productId || !variantId || !Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
          res.status(400).json({ error: 'Quantidade ou produto inválido.' });
          return;
        }
        const catalogProduct = productById.get(productId);
        if (!catalogProduct) {
          res.status(400).json({ error: `Produto não encontrado: ${productId}` });
          return;
        }
        const variant = catalogProduct.variants.find((v) => v.id === variantId);
        if (!variant) {
          res.status(400).json({ error: `Variação inválida para ${catalogProduct.code}.` });
          return;
        }

        const unitPrice = Number(variant.price);
        const itemSubtotal = Number((unitPrice * quantity).toFixed(2));
        subtotal = Number((subtotal + itemSubtotal).toFixed(2));

        normalizedItems.push({
          productId: catalogProduct.id,
          productCode: catalogProduct.code,
          productName: catalogProduct.name,
          variantId: variant.id,
          variantLabel: variant.label,
          unitPrice,
          fragrance: sanitizeString(itemObj.fragrance, 120) || null,
          color: sanitizeString(itemObj.color, 120) || null,
          quantity,
          subtotal: itemSubtotal,
        });
      }

      const rawFee = Number(body.shippingFee);
      const shippingFee = Number.isFinite(rawFee) && rawFee >= 0 && rawFee <= 500 ? Number(rawFee.toFixed(2)) : FIXED_SHIPPING_FEE;
      const total = Number((subtotal + shippingFee).toFixed(2));
      const orderCode = `L7-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const created = await createOrderInDb({
        orderCode,
        customerName,
        condoName,
        houseOrApt,
        phone,
        addressRef,
        paymentMethod: paymentMethod as 'pix' | 'cartao' | 'dinheiro',
        observations,
        subtotal,
        shippingFee,
        total,
        items: normalizedItems,
      });

      if (initialStatus !== 'novo') {
        await updateOrderStatusInDb(created.order.id, initialStatus);
        created.order.status = initialStatus;
      }

      res.status(201).json(created);
    } catch {
      res.status(500).json({ error: 'Erro ao lançar pedido manual.' });
    }
  });

  app.patch('/api/admin/orders/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const orderId = Number(req.params.id);
      if (!Number.isInteger(orderId) || orderId <= 0) {
        res.status(400).json({ error: 'ID do pedido inválido.' });
        return;
      }
      const status = sanitizeString(req.body?.status, 32) as OrderStatus;
      if (!VALID_ORDER_STATUSES.has(status)) {
        res.status(400).json({ error: 'Status do pedido inválido.' });
        return;
      }

      const result = await updateOrderStatusInDb(orderId, status);
      if (!result.updated) {
        res.status(404).json({ error: 'Pedido não encontrado.' });
        return;
      }
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao atualizar status do pedido.' });
    }
  });

  app.get('/api/admin/products', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await getAllProductsAdmin();
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao carregar produtos.' });
    }
  });

  const handleUpsertProduct = async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Dados do produto inválidos.' });
        return;
      }

      const paramId = typeof req.params.id === 'string' ? sanitizeString(req.params.id, 32) : undefined;
      const id = paramId || sanitizeString(body.id, 32) || undefined;
      const codeNumber = Number(body.codeNumber);
      if (!Number.isInteger(codeNumber) || codeNumber < 1 || codeNumber > 99999) {
        res.status(400).json({ error: 'Número do código deve ser um inteiro positivo.' });
        return;
      }

      const code = sanitizeString(body.code, 32) || `CÓD. ${String(codeNumber).padStart(3, '0')}`;
      const name = sanitizeString(body.name, 255);
      const category = sanitizeString(body.category, 64) as CategoryId;

      if (!name) {
        res.status(400).json({ error: 'Nome do produto é obrigatório.' });
        return;
      }
      const { categories: allCats } = await getAllCategoriesAdmin();
      if (!category || !allCats.some((c) => c.id === category)) {
        res.status(400).json({ error: 'Categoria inválida ou não cadastrada.' });
        return;
      }

      if (!Array.isArray(body.variants) || body.variants.length === 0 || body.variants.length > 20) {
        res.status(400).json({ error: 'Informe pelo menos uma variação de tamanho e preço.' });
        return;
      }

      const variants: ProductVariant[] = [];
      for (const rawVar of body.variants) {
        if (!rawVar || typeof rawVar !== 'object') {
          res.status(400).json({ error: 'Variação inválida.' });
          return;
        }
        const vObj = rawVar as Record<string, unknown>;
        const label = sanitizeString(vObj.label, 120);
        const price = Number(vObj.price);
        if (!label || !Number.isFinite(price) || price < 0 || price > 100000) {
          res.status(400).json({ error: 'Cada variação precisa de descrição e preço válido (>= 0).' });
          return;
        }
        const vId =
          sanitizeString(vObj.id, 64) ||
          label
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') ||
          `v-${variants.length + 1}`;
        variants.push({
          id: vId,
          label,
          price: Number(price.toFixed(2)),
        });
      }

      if (!isSafeImageUrl(body.imageUrl)) {
        res.status(400).json({ error: 'URL da imagem inválida. Use caminho local (/images/...) ou HTTPS.' });
        return;
      }

      const fragrances = Array.isArray(body.fragrances)
        ? body.fragrances.map((f) => sanitizeString(f, 80)).filter(Boolean)
        : undefined;
      const colors = Array.isArray(body.colors)
        ? body.colors.map((c) => sanitizeString(c, 80)).filter(Boolean)
        : undefined;

      const result = await upsertProduct({
        id,
        code,
        codeNumber,
        name,
        category,
        variants,
        fragrances: fragrances && fragrances.length > 0 ? fragrances : undefined,
        colors: colors && colors.length > 0 ? colors : undefined,
        description: sanitizeString(body.description, 1000) || undefined,
        highlight: sanitizeString(body.highlight, 255) || undefined,
        page: Math.max(1, Math.min(200, Math.trunc(Number(body.page) || 1))),
        featured: Boolean(body.featured),
        imageUrl: sanitizeString(body.imageUrl, 512) || undefined,
        active: body.active === undefined ? true : Boolean(body.active),
      });

      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao salvar produto.' });
    }
  };

  app.post('/api/admin/products', requireAdmin, handleUpsertProduct);
  app.put('/api/admin/products/:id', requireAdmin, handleUpsertProduct);

  app.patch('/api/admin/products/:id/active', requireAdmin, async (req: Request, res: Response) => {
    try {
      const productId = sanitizeString(req.params.id, 32);
      if (!productId || typeof req.body?.active !== 'boolean') {
        res.status(400).json({ error: 'Parâmetros inválidos para atualizar estoque.' });
        return;
      }
      const result = await toggleProductActiveInDb(productId, req.body.active);
      if (!result.updated) {
        res.status(404).json({ error: 'Produto não encontrado.' });
        return;
      }
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao atualizar disponibilidade do produto.' });
    }
  });

  app.post(
    '/api/admin/upload-image',
    express.json({ limit: '4mb' }),
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
        const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
        if (!match) {
          res.status(400).json({ error: 'Formato inválido. Envie uma imagem PNG, JPG ou WebP.' });
          return;
        }
        const buffer = Buffer.from(match[2], 'base64');
        if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
          res.status(400).json({ error: 'A imagem deve ter no máximo 2 MB.' });
          return;
        }
        const detectedMime = detectImageMimeFromMagicBytes(buffer);
        if (!detectedMime) {
          res.status(400).json({ error: 'Arquivo de imagem inválido ou corrompido.' });
          return;
        }
        const imageId = `img-${crypto.randomBytes(10).toString('hex')}`;
        await saveProductImageInDb(imageId, detectedMime, buffer);
        res.json({ imageUrl: `/api/product-images/${imageId}` });
      } catch {
        res.status(500).json({ error: 'Erro ao salvar imagem do produto.' });
      }
    }
  );

  app.post('/api/admin/seed', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await ensureSchemaAndSeed();
      res.json({
        connected: result.connected,
        seededCount: result.seededCount,
        error: result.error ? sanitizeDbErrorSummary(result.error) : undefined,
      });
    } catch {
      res.status(500).json({ error: 'Erro ao sincronizar tabelas no MySQL.' });
    }
  });

  app.get('/api/admin/schema', requireAdmin, (_req: Request, res: Response) => {
    res.json({ schemaSql: generateFullHostingerSql() });
  });

  // Protected Admin Categories CRUD
  app.get('/api/admin/categories', requireAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await getAllCategoriesAdmin();
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao listar categorias.' });
    }
  });

  const handleUpsertCategory = async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Dados da categoria inválidos.' });
        return;
      }

      const name = sanitizeString(body.name, 120);
      if (!name) {
        res.status(400).json({ error: 'Nome da categoria é obrigatório.' });
        return;
      }
      const shortName = sanitizeString(body.shortName, 60) || name.slice(0, 60);
      const description = sanitizeString(body.description, 500);
      const pageRange = sanitizeString(body.pageRange, 32) || '-';
      const rawIcon = sanitizeString(body.iconName, 40);
      const iconName = VALID_ICONS.has(rawIcon) ? rawIcon : 'Sparkles';
      const rawColor = sanitizeString(body.badgeColor, 32);
      const badgeColor = VALID_BADGE_COLORS.has(rawColor) ? rawColor : 'emerald';
      const sortOrder = Math.max(0, Math.min(9999, Math.trunc(Number(body.sortOrder) || 0)));
      const active = body.active === undefined ? true : Boolean(body.active);

      const paramId = typeof req.params.id === 'string' ? sanitizeString(req.params.id, 64) : '';
      const rawId = paramId || sanitizeString(body.id, 64);
      const slugSource = rawId || name;
      const slug = slugSource
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 64);

      if (!slug || slug.length < 2) {
        res.status(400).json({ error: 'Identificador da categoria inválido.' });
        return;
      }

      const existing = await getAllCategoriesAdmin();
      if (!paramId && existing.categories.some((c) => c.id === slug)) {
        res.status(400).json({ error: `Já existe uma categoria com o identificador "${slug}".` });
        return;
      }

      const rawParentId = sanitizeString(body.parentId, 64);
      let parentId: string | null = null;
      if (rawParentId) {
        if (rawParentId === slug) {
          res.status(400).json({ error: 'Uma categoria não pode ser subcategoria de si mesma.' });
          return;
        }
        const parentCat = existing.categories.find((c) => c.id === rawParentId);
        if (!parentCat) {
          res.status(400).json({ error: 'Categoria principal informada não existe.' });
          return;
        }
        if (parentCat.parentId) {
          res.status(400).json({ error: 'Selecione uma categoria principal (não uma subcategoria) como pai.' });
          return;
        }
        parentId = parentCat.id;
      }

      const result = await upsertCategory({
        id: slug,
        name,
        shortName,
        description,
        pageRange,
        iconName,
        badgeColor,
        parentId,
        sortOrder,
        active,
      });
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao salvar categoria.' });
    }
  };

  app.post('/api/admin/categories', requireAdmin, handleUpsertCategory);
  app.put('/api/admin/categories/:id', requireAdmin, handleUpsertCategory);

  app.patch('/api/admin/categories/:id/active', requireAdmin, async (req: Request, res: Response) => {
    try {
      const categoryId = sanitizeString(req.params.id, 64);
      if (!categoryId || typeof req.body?.active !== 'boolean') {
        res.status(400).json({ error: 'Parâmetros inválidos para atualizar categoria.' });
        return;
      }
      const result = await toggleCategoryActiveInDb(categoryId, req.body.active);
      if (!result.updated) {
        res.status(404).json({ error: 'Categoria não encontrada.' });
        return;
      }
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao atualizar status da categoria.' });
    }
  });

  app.delete('/api/admin/categories/:id', requireAdmin, async (req: Request, res: Response) => {
    try {
      const categoryId = sanitizeString(req.params.id, 64);
      if (!categoryId) {
        res.status(400).json({ error: 'ID da categoria inválido.' });
        return;
      }
      const result = await deleteCategoryInDb(categoryId);
      if (!result.deleted) {
        res.status(result.reason ? 400 : 404).json({
          error: result.reason || 'Categoria não encontrada.',
        });
        return;
      }
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao excluir categoria.' });
    }
  });

  // Protected Admin Users CRUD (Master Admin only)
  app.get('/api/admin/users', requireAdmin, requireMasterAdmin, async (_req: Request, res: Response) => {
    try {
      const result = await listAdminUsersFromDb();
      res.json({
        users: result.users,
        source: result.source,
        envAdminEmail: getEnvAdminEmail(),
      });
    } catch {
      res.status(500).json({ error: 'Erro ao listar usuários.' });
    }
  });

  app.post('/api/admin/users', requireAdmin, requireMasterAdmin, async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Dados do usuário inválidos.' });
        return;
      }
      const name = sanitizeString(body.name, 120);
      const email = sanitizeString(body.email, 160).toLowerCase();
      const password = typeof body.password === 'string' ? body.password.trim() : '';
      const rawRole = sanitizeString(body.role, 32);
      const role: AdminRole = rawRole === 'admin' ? 'admin' : 'operador';
      const active = body.active === undefined ? true : Boolean(body.active);

      if (!name) {
        res.status(400).json({ error: 'Informe o nome do usuário.' });
        return;
      }
      if (!email || email.length < 3 || /\s/.test(email)) {
        res.status(400).json({ error: 'Informe um login ou e-mail válido (sem espaços, mín. 3 caracteres).' });
        return;
      }
      if (password.length < 6) {
        res.status(400).json({ error: 'A senha precisa ter pelo menos 6 caracteres.' });
        return;
      }

      const envEmail = getEnvAdminEmail();
      if (envEmail && email === envEmail) {
        res.status(400).json({ error: 'Este login já pertence ao administrador configurado no .env.' });
        return;
      }

      const result = await createAdminUserInDb({
        name,
        email,
        passwordHash: hashPassword(password),
        role,
        active,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error || 'Não foi possível criar o usuário.' });
        return;
      }
      res.status(201).json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao criar usuário.' });
    }
  });

  app.put('/api/admin/users/:id', requireAdmin, requireMasterAdmin, async (req: AuthenticatedAdminRequest, res: Response) => {
    try {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        res.status(400).json({ error: 'ID do usuário inválido.' });
        return;
      }
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Dados do usuário inválidos.' });
        return;
      }

      const name = sanitizeString(body.name, 120);
      const email = sanitizeString(body.email, 160).toLowerCase();
      const password = typeof body.password === 'string' ? body.password.trim() : '';
      const rawRole = sanitizeString(body.role, 32);
      const role: AdminRole = rawRole === 'admin' ? 'admin' : 'operador';
      const active = body.active === undefined ? true : Boolean(body.active);

      if (!name) {
        res.status(400).json({ error: 'Informe o nome do usuário.' });
        return;
      }
      if (!email || email.length < 3 || /\s/.test(email)) {
        res.status(400).json({ error: 'Informe um login ou e-mail válido (sem espaços, mín. 3 caracteres).' });
        return;
      }
      if (password && password.length < 6) {
        res.status(400).json({ error: 'A nova senha precisa ter pelo menos 6 caracteres.' });
        return;
      }

      const envEmail = getEnvAdminEmail();
      if (envEmail && email === envEmail) {
        res.status(400).json({ error: 'Este login já pertence ao administrador configurado no .env.' });
        return;
      }

      const listRes = await listAdminUsersFromDb();
      const targetUser = listRes.users.find((u) => u.id === userId);
      if (targetUser && req.adminEmail && targetUser.email.toLowerCase() === req.adminEmail.toLowerCase()) {
        if (!active) {
          res.status(400).json({ error: 'Você não pode desativar o seu próprio usuário enquanto está conectado.' });
          return;
        }
        if (role !== 'admin') {
          res.status(400).json({ error: 'Você não pode remover o seu próprio perfil de Administrador.' });
          return;
        }
      }

      const result = await updateAdminUserInDb(userId, {
        name,
        email,
        role,
        active,
        passwordHash: password ? hashPassword(password) : undefined,
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error || 'Erro ao atualizar usuário.' });
        return;
      }
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao atualizar usuário.' });
    }
  });

  app.patch('/api/admin/users/:id/active', requireAdmin, requireMasterAdmin, async (req: AuthenticatedAdminRequest, res: Response) => {
    try {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0 || typeof req.body?.active !== 'boolean') {
        res.status(400).json({ error: 'Parâmetros inválidos.' });
        return;
      }
      const listRes = await listAdminUsersFromDb();
      const targetUser = listRes.users.find((u) => u.id === userId);
      if (
        targetUser &&
        req.adminEmail &&
        targetUser.email.toLowerCase() === req.adminEmail.toLowerCase() &&
        !req.body.active
      ) {
        res.status(400).json({ error: 'Você não pode desativar seu próprio acesso.' });
        return;
      }
      const result = await toggleAdminUserActiveInDb(userId, req.body.active);
      if (!result.updated) {
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao atualizar status do usuário.' });
    }
  });

  app.delete('/api/admin/users/:id', requireAdmin, requireMasterAdmin, async (req: AuthenticatedAdminRequest, res: Response) => {
    try {
      const userId = Number(req.params.id);
      if (!Number.isInteger(userId) || userId <= 0) {
        res.status(400).json({ error: 'ID do usuário inválido.' });
        return;
      }
      const listRes = await listAdminUsersFromDb();
      const targetUser = listRes.users.find((u) => u.id === userId);
      if (targetUser && req.adminEmail && targetUser.email.toLowerCase() === req.adminEmail.toLowerCase()) {
        res.status(400).json({ error: 'Você não pode excluir o usuário conectado no momento.' });
        return;
      }
      const result = await deleteAdminUserInDb(userId);
      if (!result.deleted) {
        res.status(404).json({ error: 'Usuário não encontrado.' });
        return;
      }
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Erro ao excluir usuário.' });
    }
  });

  // Unknown API endpoints return 404 JSON instead of HTML fallback
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Rota da API não encontrada.' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(distIndex);
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`[server] Lojão da 7 ativo na porta ${port} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('[server] Falha crítica ao iniciar:', err);
  process.exit(1);
});
