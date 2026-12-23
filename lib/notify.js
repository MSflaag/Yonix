// api/notify.js — Discord bot DM to owner on every validated order
// Triggered by api/checkout.js after Stripe session creation
// Env vars required: DISCORD_BOT_TOKEN, DISCORD_OWNER_ID

const DISCORD_API = 'https://discord.com/api/v10';

/**
 * Open a DM channel with the owner and send a message
 */
async function sendOwnerDM(message) {
  const token = process.env.DISCORD_BOT_TOKEN;
  const ownerId = process.env.DISCORD_OWNER_ID;

  if (!token || !ownerId) {
    console.error('[notify] Missing DISCORD_BOT_TOKEN or DISCORD_OWNER_ID');
    return { ok: false, error: 'Missing Discord env vars' };
  }

  // Step 1: Create or get existing DM channel with the owner
  const dmRes = await fetch(`${DISCORD_API}/users/@me/channels`, {
    method: 'POST',
    headers: {
      'Authorization': `Bot ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ recipient_id: ownerId }),
  });

  if (!dmRes.ok) {
    const err = await dmRes.text();
    console.error('[notify] Failed to open DM channel:', err);
    return { ok: false, error: 'Cannot open DM channel' };
  }

  const dmChannel = await dmRes.json();

  // Step 2: Send the message
  const msgRes = await fetch(`${DISCORD_API}/channels/${dmChannel.id}/messages`, {
    method: 'POST',
    headers: {
      'Authorization': `Bot ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ content: message }),
  });

  if (!msgRes.ok) {
    const err = await msgRes.text();
    console.error('[notify] Failed to send DM:', err);
    return { ok: false, error: 'Cannot send DM message' };
  }

  return { ok: true };
}

/**
 * Build the notification message for an order
 */
function buildOrderMessage(data) {
  const {
    accountEmail,
    productName,
    tierName,
    priceRaw,
    sessionId,
    paymentMethod,
    paypalNote,
    paypalEmail,
    paypalTxId,
    paypalPayerEmail,
    // Basic Fit client fields (optional)
    clientPrenom,
    clientNom,
    clientDOB,
    clientEmail,
  } = data;

  const ownerId = process.env.DISCORD_OWNER_ID;
  const ping = ownerId ? `<@${ownerId}>` : '@owner';

  const now = new Date().toLocaleString('fr-FR', {
    timeZone: 'Europe/Paris',
    dateStyle: 'short',
    timeStyle: 'short',
  });

  let msg = `${ping} 🛒 **COMMANDE FINALISÉE — YONIX**\n\n`;
  if (accountEmail) {
    msg += `📧 **Compte client :** ${accountEmail}\n`;
  }
  msg += `📦 **Produit :** ${productName}\n`;
  msg += `🏷️ **Formule :** ${tierName}\n`;
  msg += `💰 **Prix :** ${priceRaw}\n`;
  if (paymentMethod) {
    msg += `💳 **Paiement :** ${paymentMethod}\n`;
  }
  if (paypalNote) {
    msg += `📝 **Note PayPal :** \`${paypalNote}\`\n`;
  }
  if (paypalEmail) {
    msg += `🏦 **Compte PayPal reçu :** \`${paypalEmail}\`\n`;
  }
  if (paypalTxId) {
    msg += `🧾 **Transaction PayPal :** \`${paypalTxId}\`\n`;
  }
  if (paypalPayerEmail) {
    msg += `👤 **Email PayPal client :** \`${paypalPayerEmail}\`\n`;
  }
  msg += `🕐 **Date :** ${now}\n`;

  if (sessionId) {
    msg += `🔗 **Session :** \`${sessionId}\`\n`;
  }

  // Basic Fit client data
  if (clientPrenom || clientNom || clientEmail || clientDOB) {
    msg += `\n👤 **Informations client (Basic Fit)**\n`;
    if (clientPrenom) msg += `  • Prénom : ${clientPrenom}\n`;
    if (clientNom)    msg += `  • Nom : ${clientNom}\n`;
    if (clientDOB)    msg += `  • Date de naissance : ${clientDOB}\n`;
    if (clientEmail)  msg += `  • Email : ${clientEmail}\n`;
    msg += `\n✅ Tu peux maintenant créer le compte Basic Fit et lui envoyer ses accès directement sur le site (Mon Compte → Livraison Admin).`;
  } else {
    msg += `\n✅ Envoie le produit au client directement sur le site depuis l'espace Livraison Admin (Mon Compte).`;
  }

  return msg;
}

// Vercel serverless export
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const message = buildOrderMessage(req.body);
    const result = await sendOwnerDM(message);

    if (!result.ok) {
      return res.status(500).json({ error: result.error });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error('[notify] Unhandled error:', err);
    return res.status(500).json({ error: 'Internal error' });
  }
}

// Also export helpers for internal use from checkout.js & minigames.js
async function createDiscordWithdrawTicket({ ticket, discordId = '', discordTag = '' }) {
  const token = (process.env.DISCORD_BOT_TOKEN || '').trim();
  const ownerId = (process.env.DISCORD_OWNER_ID || '').trim();
  const webhookUrl = (process.env.DISCORD_WITHDRAW_WEBHOOK_URL || '').trim();
  const nowFr = new Date().toLocaleString('fr-FR', {
    timeZone: 'Europe/Paris',
    dateStyle: 'short',
    timeStyle: 'short',
  });

  const embed = {
    title: `Ticket Retrait ${ticket.id}`,
    color: 0x4E7CFF,
    fields: [
      { name: 'Montant', value: `**${Number(ticket.amountEur).toFixed(2)} €** (${ticket.amountTokens} Jetons)`, inline: true },
      { name: 'Méthode', value: String(ticket.method || '-'), inline: true },
      { name: 'Email / IBAN / Destination', value: `\`${ticket.destination}\``, inline: false },
      { name: 'Compte Yonix', value: `\`${ticket.email}\``, inline: true },
      ...(discordTag ? [{ name: 'Discord client', value: `${discordTag}${discordId ? ` (<@${discordId}>)` : ''}`, inline: true }] : []),
    ],
    footer: { text: `YONIX Mini-Jeux · ${nowFr}` },
  };

  let channelUrl = '';
  let guildUsed = false;
  let guildError = '';

  if (token) {
    try {
      const headers = { Authorization: `Bot ${token}`, 'Content-Type': 'application/json' };
      let guildId = (process.env.DISCORD_GUILD_ID || '').trim();
      let botUserId = '';

      const meRes = await fetch(`${DISCORD_API}/users/@me`, { headers });
      if (meRes.ok) {
        const meData = await meRes.json();
        botUserId = meData?.id || '';
      }

      if (!guildId) {
        const gRes = await fetch(`${DISCORD_API}/users/@me/guilds`, { headers });
        if (gRes.ok) {
          const guilds = await gRes.json();
          if (Array.isArray(guilds) && guilds.length) guildId = guilds[0].id;
        }
      }

      if (guildId) {
        let parentId = (process.env.DISCORD_TICKET_CATEGORY_ID || '').trim() || undefined;
        if (!parentId) {
          const cRes = await fetch(`${DISCORD_API}/guilds/${guildId}/channels`, { headers });
          if (cRes.ok) {
            const chans = await cRes.json();
            const cat = Array.isArray(chans) && chans.find((c) => c.type === 4 && /ticket|retrait|support|yonix/i.test(c.name || ''));
            if (cat) parentId = cat.id;
          }
        }

        const overwrites = [
          { id: guildId, type: 0, deny: '1024', allow: '0' },
        ];
        if (botUserId) overwrites.push({ id: botUserId, type: 1, allow: '68608', deny: '0' });
        if (/^\d{15,22}$/.test(ownerId)) overwrites.push({ id: ownerId, type: 1, allow: '68608', deny: '0' });
        if (/^\d{15,22}$/.test(String(discordId || ''))) overwrites.push({ id: String(discordId), type: 1, allow: '68608', deny: '0' });

        const createRes = await fetch(`${DISCORD_API}/guilds/${guildId}/channels`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            name: `retrait-${ticket.id.toLowerCase()}`,
            type: 0,
            ...(parentId ? { parent_id: parentId } : {}),
            topic: `Retrait ${ticket.id} · ${Number(ticket.amountEur).toFixed(2)} € · ${ticket.email}`.slice(0, 200),
            permission_overwrites: overwrites,
          }),
        });

        if (createRes.ok) {
          const ch = await createRes.json();
          channelUrl = `https://discord.com/channels/${guildId}/${ch.id}`;
          const pings = [
            /^\d{15,22}$/.test(ownerId) ? `<@${ownerId}>` : '',
            /^\d{15,22}$/.test(String(discordId || '')) ? `<@${discordId}>` : '',
          ].filter(Boolean).join(' ');

          await fetch(`${DISCORD_API}/channels/${ch.id}/messages`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              content: `${pings} Nouveau ticket de retrait créé depuis **YONIX Mini-Jeux**.`,
              embeds: [embed],
            }),
          });
          guildUsed = true;
        } else {
          guildError = await createRes.text();
          console.warn('[notify] Discord guild ticket channel failed:', guildError);
        }
      } else {
        guildError = 'Bot not in any Discord guild';
      }
    } catch (err) {
      guildError = err.message;
      console.warn('[notify] Discord ticket exception:', err.message);
    }
  }

  let dmRes = { ok: false };
  if (token && ownerId) {
    const dmLine = channelUrl
      ? `🎫 **Ticket Retrait Discord ouvert (${ticket.id})** : ${channelUrl}\n`
      : `🎫 **Nouveau Ticket Retrait Mini-Jeux : ${ticket.id}**\n`;
    dmRes = await sendOwnerDM(
      `${dmLine}• Montant : **${Number(ticket.amountEur).toFixed(2)} €** (${ticket.amountTokens} Jetons)\n` +
      `• Compte : \`${ticket.email}\`\n` +
      `• Méthode : **${ticket.method}**\n` +
      `• Email / IBAN : \`${ticket.destination}\``
    ).catch(() => ({ ok: false }));
  }

  if (webhookUrl) {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ embeds: [embed] }),
    }).catch(() => {});
  }

  return {
    ok: guildUsed || Boolean(dmRes?.ok),
    channelCreated: guildUsed,
    channelUrl: channelUrl || null,
    dmSent: Boolean(dmRes?.ok),
    reason: (!guildUsed && !dmRes?.ok) ? (guildError || (!token ? 'DISCORD_BOT_TOKEN manquant' : 'Échec Discord')) : null,
  };
}

export { sendOwnerDM, buildOrderMessage, createDiscordWithdrawTicket };
