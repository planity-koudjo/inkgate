function escapeHtml(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function buildShipmentEmail(params: {
    trackingNumber?: string;
    trackingUrl?: string;
    carrier?: string;
}): string {
    const { trackingNumber, trackingUrl, carrier } = params;

    const safeNumber  = trackingNumber ? escapeHtml(trackingNumber) : '';
    const safeCarrier = carrier ? escapeHtml(carrier) : '';
    const safeUrl     = trackingUrl?.startsWith('https://') ? escapeHtml(trackingUrl) : undefined;

    const trackingLine = safeNumber
        ? safeUrl
            ? `<p>Numéro de suivi : <a href="${safeUrl}">${safeNumber}</a>${safeCarrier ? ` (${safeCarrier})` : ''}</p>`
            : `<p>Numéro de suivi : ${safeNumber}${safeCarrier ? ` (${safeCarrier})` : ''}</p>`
        : '';

    return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><title>Votre commande est en route</title></head>
<body style="font-family:sans-serif;color:#111;max-width:600px;margin:0 auto;padding:24px">
  <h1 style="font-size:20px">Votre commande est en route !</h1>
  <p>Bonne nouvelle : votre commande vient d'être expédiée.</p>
  ${trackingLine}
  <p style="margin-top:32px;color:#666;font-size:13px">L'équipe ${process.env.SITE_NAME ?? 'Inkgate'}</p>
</body>
</html>`;
}

export function buildSubscriptionCancelledEmail(): string {
    return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><title>Votre abonnement a été résilié</title></head>
<body style="font-family:sans-serif;color:#111;max-width:600px;margin:0 auto;padding:24px">
  <h1 style="font-size:20px">Votre abonnement ${process.env.SITE_NAME ?? 'Inkgate'} a été résilié</h1>
  <p>Votre abonnement a bien été annulé. Vous conservez l'accès jusqu'à la fin de la période en cours.</p>
  <p>Vous pouvez vous réabonner à tout moment sur <a href="${process.env.SITE_URL}/#tarifs">notre site</a>.</p>
  <p style="margin-top:32px;color:#666;font-size:13px">L'équipe ${process.env.SITE_NAME ?? 'Inkgate'}</p>
</body>
</html>`;
}

export function buildPaymentFailedEmail(): string {
    return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><title>Échec de paiement</title></head>
<body style="font-family:sans-serif;color:#111;max-width:600px;margin:0 auto;padding:24px">
  <h1 style="font-size:20px;color:#c00">Votre paiement a échoué</h1>
  <p>Nous n'avons pas pu débiter votre moyen de paiement pour votre abonnement.</p>
  <p>Veuillez mettre à jour vos informations de paiement pour éviter une interruption de service.</p>
  <p><a href="${process.env.SITE_URL}/mon-compte">Mettre à jour mon moyen de paiement</a></p>
  <p style="margin-top:32px;color:#666;font-size:13px">L'équipe</p>
</body>
</html>`;
}

export function buildOrderFailedAlertEmail(params: {
    provider: string;
    externalId: string;
    orderId: string | number;
}): string {
    const safeProvider   = escapeHtml(params.provider);
    const safeExternalId = escapeHtml(String(params.externalId));
    const safeOrderId    = escapeHtml(String(params.orderId));
    return `<!DOCTYPE html>
<html lang="fr">
<head><meta charset="UTF-8"><title>Commande ${safeProvider} échouée</title></head>
<body style="font-family:sans-serif;color:#111;max-width:600px;margin:0 auto;padding:24px">
  <h1 style="font-size:20px;color:#c00">Commande ${safeProvider} échouée</h1>
  <p>Une commande nécessite une récupération manuelle.</p>
  <ul>
    <li><strong>Provider :</strong> ${safeProvider}</li>
    <li><strong>External ID :</strong> ${safeExternalId}</li>
    <li><strong>Order ID :</strong> ${safeOrderId}</li>
  </ul>
</body>
</html>`;
}
