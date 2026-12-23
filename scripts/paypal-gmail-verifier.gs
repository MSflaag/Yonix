/**
 * Google Apps Script — Auto-vérification PayPal "Entre proches" via Gmail pour YONIX
 *
 * Installation (gratuit, ~2 min) :
 * 1. Va sur https://script.google.com/ (connecté avec willenben8@gmail.com).
 * 2. Clique "Nouveau projet", colle tout ce fichier.
 * 3. Remplace PAYPAL_GMAIL_SECRET ci-dessous par le même secret que sur Vercel (min 16 caractères).
 * 4. Exécute une fois la fonction `checkPayPalEmails` pour autoriser l'accès Gmail.
 * 5. Menu gauche "Déclencheurs" (horloge) → "Ajouter un déclencheur" :
 *    - Fonction : checkPayPalEmails
 *    - Source : Basé sur le temps
 *    - Type : Minuteur → Toutes les minutes
 */

const YONIX_ENDPOINT = 'https://yonix.store/api/checkout';
const PAYPAL_GMAIL_SECRET = 'REMPLACE_PAR_TON_SECRET_MIN_16_CARACTERES';
const PROCESSED_LABEL = 'YONIX_PAYPAL_DONE';

function checkPayPalEmails() {
  if (!PAYPAL_GMAIL_SECRET || PAYPAL_GMAIL_SECRET.indexOf('REMPLACE_') === 0) {
    throw new Error('Configure PAYPAL_GMAIL_SECRET avant de lancer le script.');
  }

  let label = GmailApp.getUserLabelByName(PROCESSED_LABEL);
  if (!label) label = GmailApp.createLabel(PROCESSED_LABEL);

  const query = 'from:(service@paypal.fr OR service@paypal.com OR service@paypal.be OR service@paypal.ch) newer_than:2d -label:' + PROCESSED_LABEL;
  const threads = GmailApp.search(query, 0, 20);

  for (let i = 0; i < threads.length; i++) {
    const thread = threads[i];
    const messages = thread.getMessages();
    let threadHandled = true;

    for (let j = 0; j < messages.length; j++) {
      const msg = messages[j];
      const msgId = msg.getId();
      const from = String(msg.getFrom() || '');
      const subject = String(msg.getSubject() || '');
      const body = String(msg.getPlainBody() || '');

      // Extraction simple de la note YNX-XXXXXX
      const noteMatch = (subject + '\n' + body).toUpperCase().match(/(?:^|[^A-Z0-9])YNX[-\s]?([A-F0-9]{6,10})(?:$|[^A-Z0-9])/);
      if (!noteMatch) continue; // Email PayPal sans note Yonix

      const note = 'YNX-' + noteMatch[1];

      // Ignorer les emails sortants ("Vous avez envoyé...")
      if (/vous avez envoy[eé]|paiement envoy[eé]|\byou sent\b/i.test(subject + '\n' + body.slice(0, 1200))) {
        continue;
      }

      // Extraction du montant en EUR (ex: "15,00 €" ou "15.00 EUR" ou "€15.00")
      const cleanText = body.replace(/\u00A0|\u202F/g, ' ');
      const amtMatch =
        cleanText.match(/(\d[\d\s]{0,6}(?:[.,]\d{1,2})?)\s*(?:€|EUR\b)/i) ||
        cleanText.match(/(?:€|EUR)\s*(\d[\d\s]{0,6}(?:[.,]\d{1,2})?)/i);
      const amountEur = amtMatch ? amtMatch[1].replace(/\s+/g, '') + ' EUR' : '';

      // Extraction optionnelle de l'ID de transaction
      const txMatch = cleanText.match(/(?:Num[eé]ro de transaction|ID de transaction|Transaction ID)\s*[:#]?\s*([A-Z0-9]{10,24})/i);
      const txId = txMatch ? txMatch[1].toUpperCase() : '';

      // Extraction optionnelle de l'email de l'expéditeur mentionné dans le corps du mail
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
        body: body.slice(0, 8000),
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
          muteHttpExceptions: true,
        });
        const code = res.getResponseCode();
        Logger.log('Yonix webhook [' + note + '] HTTP ' + code + ' -> ' + res.getContentText());
        if (code >= 500 || code === 401) {
          threadHandled = false; // Réessayer au prochain passage
        }
      } catch (err) {
        Logger.log('Yonix webhook error [' + note + ']: ' + err);
        threadHandled = false;
      }
    }

    if (threadHandled) {
      thread.addLabel(label);
    }
  }
}
