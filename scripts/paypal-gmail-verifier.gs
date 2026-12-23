/**
 * Google Apps Script — Auto-vérification PayPal "Entre proches" via Gmail pour YONIX
 *
 * IMPORTANT : Ne JAMAIS filtrer par label de conversation (-label:YONIX_PAYPAL_DONE),
 * car Gmail regroupe tous les emails PayPal "Vous avez reçu de l'argent" dans le MÊME fil !
 * Ce script mémorise donc chaque ID de message individuel dans PropertiesService.
 *
 * Installation :
 * 1. Sur https://script.google.com/ (connecté avec willenben8@gmail.com), colle tout ce fichier.
 * 2. Remplace PAYPAL_GMAIL_SECRET ligne 16 par EXACTEMENT le même secret que sur Vercel (min 16 car.).
 * 3. Enregistre (Ctrl+S), choisis `checkPayPalEmails` en haut, clique "Exécuter".
 * 4. Vérifie dans "Déclencheurs" (horloge) : checkPayPalEmails → Basé sur le temps → Toutes les minutes.
 */

const YONIX_ENDPOINT = 'https://yonix.store/api/checkout';
const PAYPAL_GMAIL_SECRET = 'REMPLACE_PAR_TON_SECRET_MIN_16_CARACTERES';
const PROCESSED_PROP_KEY = 'YONIX_PROCESSED_MSG_IDS_V2';
const MAX_STORED_IDS = 200;

function stripHtml_(html) {
  return String(html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&euro;/gi, '€')
    .replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(parseInt(n, 10)); })
    .replace(/\s+/g, ' ')
    .trim();
}

function loadProcessedState_() {
  try {
    const raw = PropertiesService.getScriptProperties().getProperty(PROCESSED_PROP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    return {};
  }
}

function saveProcessedState_(state) {
  const keys = Object.keys(state);
  if (keys.length > MAX_STORED_IDS) {
    // Garder les entrées les plus récentes (tri par timestamp)
    keys.sort(function (a, b) {
      return (state[b].ts || 0) - (state[a].ts || 0);
    });
    const trimmed = {};
    for (let i = 0; i < MAX_STORED_IDS; i++) {
      trimmed[keys[i]] = state[keys[i]];
    }
    state = trimmed;
  }
  PropertiesService.getScriptProperties().setProperty(PROCESSED_PROP_KEY, JSON.stringify(state));
}

function checkPayPalEmails() {
  if (!PAYPAL_GMAIL_SECRET || PAYPAL_GMAIL_SECRET.indexOf('REMPLACE_') === 0) {
    throw new Error('Configure PAYPAL_GMAIL_SECRET avant de lancer le script.');
  }

  const state = loadProcessedState_();
  let stateChanged = false;
  let scanned = 0;
  let matchedCount = 0;

  // Pas de filtre -label: pour ne JAMAIS rater un nouveau mail regroupé dans un fil existant !
  const query = 'from:(service@paypal.fr OR service@paypal.com OR service@paypal.be OR service@paypal.ch) newer_than:2d';
  const threads = GmailApp.search(query, 0, 20);

  for (let i = 0; i < threads.length; i++) {
    const messages = threads[i].getMessages();

    for (let j = 0; j < messages.length; j++) {
      const msg = messages[j];
      const msgId = msg.getId();
      const prev = state[msgId];

      if (prev && prev.done) continue;
      scanned++;

      const from = String(msg.getFrom() || '');
      const subject = String(msg.getSubject() || '');
      const plainBody = String(msg.getPlainBody() || '');
      const htmlFallback = stripHtml_(msg.getBody ? msg.getBody() : '');
      const body = plainBody.length >= 20 ? plainBody + '\n' + htmlFallback : htmlFallback;

      // Extraction de la note unique YNX-XXXXXX (plain text + HTML)
      const noteMatch = (subject + '\n' + body).toUpperCase().match(/(?:^|[^A-Z0-9])YNX[-\s]?([A-F0-9]{6,10})(?:$|[^A-Z0-9])/);
      if (!noteMatch) {
        state[msgId] = { done: true, ts: Date.now(), reason: 'no_note' };
        stateChanged = true;
        continue;
      }

      const note = 'YNX-' + noteMatch[1];

      // Ignorer les emails sortants ("Vous avez envoyé...")
      if (/vous avez envoy[eé]\s+(?:un paiement|\d)|paiement envoy[eé]\s+[àa]|\byou sent\b/i.test(subject + '\n' + plainBody.slice(0, 1200))) {
        state[msgId] = { done: true, ts: Date.now(), reason: 'outgoing' };
        stateChanged = true;
        continue;
      }

      // Extraction du montant en EUR (ex: "0,10 € EUR", "15,00 €", "15.00 EUR", "€15.00")
      const cleanText = body.replace(/\u00A0|\u202F/g, ' ');
      const amtMatch =
        cleanText.match(/(\d[\d\s]{0,6}(?:[.,]\d{1,2})?)\s*(?:€|EUR\b)/i) ||
        cleanText.match(/(?:€|EUR)\s*(\d[\d\s]{0,6}(?:[.,]\d{1,2})?)/i);
      const amountEur = amtMatch ? amtMatch[1].replace(/\s+/g, '') + ' EUR' : '';

      // Extraction de l'ID de transaction (sur la même ligne ou la ligne suivante)
      const txMatch = cleanText.match(/(?:Num[eé]ro de transaction|ID de transaction|Transaction ID)\s*[:#]?\s*([A-Z0-9]{10,24})/i);
      const txId = txMatch ? txMatch[1].toUpperCase() : '';

      // Extraction optionnelle de l'email de l'expéditeur
      const emailMatches = cleanText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
      let payerEmail = '';
      for (let k = 0; k < emailMatches.length; k++) {
        const em = emailMatches[k].toLowerCase();
        if (em.indexOf('paypal.') === -1 && em !== 'willenben8@gmail.com') {
          payerEmail = em;
          break;
        }
      }

      const payload = {
        action: 'paypal_gmail_webhook',
        messageId: msgId,
        from: from,
        subject: subject,
        body: plainBody.slice(0, 8000) || htmlFallback.slice(0, 8000),
        note: note,
        amountEur: amountEur,
        txId: txId,
        payerEmail: payerEmail,
      };

      try {
        const res = UrlFetchApp.fetch(YONIX_ENDPOINT, {
          method: 'post',
          contentType: 'application/json',
          headers: { 'x-yonix-paypal-secret': PAYPAL_GMAIL_SECRET },
          payload: JSON.stringify(payload),
          followRedirects: true,
          muteHttpExceptions: true,
        });
        const code = res.getResponseCode();
        const text = res.getContentText();
        Logger.log('Yonix webhook [' + note + ' | ' + amountEur + ' | ' + txId + '] HTTP ' + code + ' -> ' + text);

        let parsed = null;
        try { parsed = JSON.parse(text); } catch (e) {}

        if (code === 200 && parsed && (parsed.verified || parsed.replay || parsed.reason === 'untrusted_sender' || parsed.reason === 'outgoing_email')) {
          state[msgId] = { done: true, ts: Date.now(), reason: parsed.verified ? 'verified' : parsed.reason };
          stateChanged = true;
          if (parsed.verified) matchedCount++;
        } else if (code === 200 && parsed && (parsed.reason === 'order_not_found' || parsed.reason === 'amount_too_low' || parsed.reason === 'invalid_eur_amount')) {
          const tries = ((prev && prev.tries) || 0) + 1;
          state[msgId] = { done: tries >= 3, tries: tries, ts: Date.now(), reason: parsed.reason };
          stateChanged = true;
        } else {
          // 401/403/5xx ou réponse inattendue : réessayer au prochain passage
          Logger.log('Webhook à réessayer pour ' + note + ' (HTTP ' + code + ')');
        }
      } catch (err) {
        Logger.log('Yonix webhook error [' + note + ']: ' + err);
      }
    }
  }

  if (stateChanged) {
    saveProcessedState_(state);
  }
  Logger.log('Scan terminé : ' + scanned + ' nouveau(x) message(s) analysé(s), ' + matchedCount + ' paiement(s) validé(s).');
}

/** Utilitaire : efface l'historique mémorisé si besoin de rescanner les emails des 2 derniers jours */
function resetYonixProcessedMessages() {
  PropertiesService.getScriptProperties().deleteProperty(PROCESSED_PROP_KEY);
  Logger.log('Mémoire des messages réinitialisée.');
}
