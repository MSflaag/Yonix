// lib/accountExtras.js — Consolidated account file download, signed serve & Stripe billing portal
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const DOWNLOAD_SECRET = process.env.DOWNLOAD_SECRET || 'download-secret-key-here';
const ALLOWED_FILES = new Set(['tech-otacos.txt']);
const FILES_DIR = path.resolve(process.cwd(), 'public', 'files');

export async function handleAccountExtraOp(op, req, res, deps) {
  const { stripe, getAuthenticatedEmail, email } = deps;
  const siteUrl = (process.env.SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

  if (op === 'download') {
    if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
    const authEmail = email || getAuthenticatedEmail(req);
    if (!authEmail) return res.status(401).json({ error: 'Non authentifié.' });

    const { file } = req.query || {};
    if (!file || !ALLOWED_FILES.has(file)) {
      return res.status(400).json({ error: 'Fichier non autorisé.' });
    }
    const expires = Date.now() + 10 * 60 * 1000;
    const payload = `${file}|${authEmail}|${expires}`;
    const sig = crypto.createHmac('sha256', DOWNLOAD_SECRET).update(payload).digest('hex');
    const params = new URLSearchParams({ file, email: authEmail, expires: String(expires), sig });
    return res.status(200).json({ url: `${siteUrl}/api/account/serve?${params}` });
  }

  if (op === 'serve') {
    const { file, email: qEmail, expires, sig } = req.query || {};
    if (!file || !qEmail || !expires || !sig) {
      return res.status(400).send('Paramètres manquants.');
    }
    if (Date.now() > parseInt(expires, 10)) {
      return res.status(410).send('Lien expiré. Retourne sur ton compte pour en générer un nouveau.');
    }
    const payload = `${file}|${qEmail}|${expires}`;
    const expected = crypto.createHmac('sha256', DOWNLOAD_SECRET).update(payload).digest('hex');
    const a = Buffer.from(String(sig));
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).send('Signature invalide.');
    }

    const safeName = path.basename(file);
    const filePath = path.join(FILES_DIR, safeName);
    if (!filePath.startsWith(FILES_DIR)) return res.status(403).send('Accès refusé.');
    if (!fs.existsSync(filePath)) return res.status(404).send('Fichier introuvable.');

    const stat = fs.statSync(filePath);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('Content-Length', stat.size);
    res.setHeader('Cache-Control', 'no-store');
    return fs.createReadStream(filePath).pipe(res);
  }

  if (op === 'portal') {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const authEmail = email || getAuthenticatedEmail(req);
    if (!authEmail) return res.status(401).json({ error: 'Non authentifié.' });
    if (!stripe) return res.status(503).json({ error: 'Stripe non configuré.' });

    try {
      const customers = await stripe.customers.list({ email: authEmail, limit: 1 });
      let customerId;
      if (customers.data.length) customerId = customers.data[0].id;
      else customerId = (await stripe.customers.create({ email: authEmail })).id;

      const session = await stripe.billingPortal.sessions.create({
        customer: customerId,
        return_url: `${siteUrl}/account`,
      });
      return res.status(200).json({ url: session.url });
    } catch (err) {
      return res.status(500).json({ error: 'Impossible de créer le portail.' });
    }
  }

  return res.status(400).json({ error: 'Opération compte inconnue.' });
}
