# Dette technique — platform/

Revue du 2026-04-25, mise à jour 2026-04-28. Classé par sévérité. Les items résolus sont cochés.

> **Périmètre prod actuel** : Printful (posters/POD), downloads (PDF), email capture. Bookvault (livres physiques) = intégration future, non bloquante pour le lancement.

---

## CRITIQUE — Bloquer avant prod

- [x] **Path traversal `fileId`** (`downloads/index.ts`)
  `req.params.fileId` injecté direct dans clé S3. Fix: validation UUID via `isUUID()`.

- [x] **Header injection `Content-Disposition`** (`downloads/index.ts`)
  `originalName` depuis S3 metadata réinjecté sans échappement. `\r\n` dans le nom → injection HTTP header. Fix: `filename*=UTF-8''encodeURIComponent(name)`.

- [x] **JWKS fetch non enforced HTTPS** (`downloads/jwt.ts:19`)
  `GHOST_API_URL` sans vérification protocole. MITM → fausse clé publique → JWT forgé → bypass downloads. Fix: rejeter si `GHOST_API_URL` ne commence pas par `https://` en prod. ✓ Corrigé 2026-04-26.

- [x] **`DOWNLOAD_SECRET` vide = HMAC cassé** (`downloads/token.ts`)
  Clé absente → tokens HMAC brute-forçables. Fix: `DOWNLOAD_SECRET` + `GHOST_API_URL` + `SITE_URL` validés au démarrage dans `validateEnv()`. ✓ Corrigé 2026-04-26. ⚠️ Longueur ≥ 32 chars non encore vérifiée.

- [x] **Fulfillment webhook token — comparaison non timing-safe** (`purchases/fulfillment/index.ts:15`)
  `req.query['token'] !== token` = timing oracle. Fix: `safeCompare()` via `lib/safe-compare.ts` (`timingSafeEqual`). Idem `PLATFORM_ADMIN_KEY` dans `downloads/index.ts`. ✓ Corrigé 2026-04-26.

- [ ] **Fulfillment metadata — empty string silencieux** (`purchases/fulfillment/trigger.ts`)
  ISBN vide, adresse vide → ordre Bookvault créé avec champs blancs → échoue chez provider silencieusement, webhook répond `{ ok: true }`. Fix: valider champs requis par fulfiller avant appel provider.
  ⚠️ Bookvault non actif au lancement — priorité réduite, à traiter avant activation Bookvault.

- [x] **Ghost 422 capture masque vraies erreurs** (`capture/ghost.ts:18`)
  Ghost retourne 422 pour doublon ET pour email invalide. Les deux traités comme succès silencieux. Fix: inspecter body de la 422 — `errors[0].type === 'ValidationError'` vs `'AlreadyExistsError'`.

---

## HAUT — Avant traffic réel

- [ ] **Metadata Stripe/Mollie non validée avant fulfillment** (`payments/webhooks/stripe-handler.ts:42`, `mollie-handler.ts:39`)
  `session.metadata` casté sans vérification des clés requises. Webhook malformé → fulfillment partiel sans erreur claire. Fix: valider présence de `fulfiller`, `product_title`, etc.

- [ ] **`printFileUrl` non validé** (`purchases/providers/printful.ts:52`)
  URL depuis metadata passée direct à Printful. Si metadata corrompue → SSRF côté serveurs Printful. Fix: forcer `https://`, rejeter tout autre schéma.

- [ ] **Map dedup non bornée** (`payments/webhooks/stripe-handler.ts`, `mollie-handler.ts`, `purchases/fulfillment/bookvault.ts`, `purchases/fulfillment/printful.ts`)
  Millions de webhooks → OOM. TTL de 24h via `setTimeout` = contournable si process redémarre. Fix prod: LRU avec taille max, ou Redis.

- [x] **Feature flags inversés** (`config.ts:37-40`)
  `!== 'false'` = activé par défaut si variable manquante. Fix: `=== 'true'`. ✓ Corrigé 2026-04-26.

- [ ] **MailerLite absent = silence total** (`capture/mailerlite.ts:3`)
  `MAILERLITE_API_KEY` manquant → early return sans log. Capture semble réussir côté client, rien n'arrive dans MailerLite. Fix: `logging.warn(...)` si clé absente.

- [ ] **Ghost Admin API response sans validation de schéma** (`downloads/access.ts:19`)
  `members[0]?.tiers?.[0]?.slug ?? 'free'` — réponse malformée → tier `free` silencieux = accès potentiel non mérité. Fix: valider que `members` est un tableau non vide et que `tiers` est un tableau.

- [ ] **Erreur JWT renvoyée au client** (`downloads/access.ts:55`)
  `(err as Error).message` retourné dans la réponse HTTP. Peut leaker `kid`, structure interne JWKS. Fix: message générique client-side (`'Authentication failed'`), log détaillé server-side.

- [ ] **Mollie `subscriptionId.split(':')` sans guard** (`payments/providers/mollie.ts:38`)
  Pas de `:` dans la chaîne → `customerId` et `subId` undefined → crash Mollie API. Fix: vérifier `parts.length === 2`.

- [ ] **Printful `createData.result.id` sans guard** (`purchases/providers/printful.ts:61`)
  API Printful change ou retourne `{ result: null }` → `Cannot read property 'id' of undefined`. Fix: valider `createData.result?.id` explicitement.

- [ ] **Bookvault response sans guard** (`purchases/providers/bookvault.ts:57`)
  `data.PodRef` et `data.Progress` assumés présents. Fix: valider présence avant utilisation.
  ⚠️ Bookvault non actif au lancement — à traiter avant activation.

---

- [ ] **Rate limiting absent sur `/platform/members/signup`** (`members/index.ts`)
  Endpoint public, pas de rate limiting. Flood possible vers Ghost Admin API + DB. Fix : middleware rate-limit (ex: `express-rate-limit`) avant activation prod.

- [ ] **Membre Ghost sans pseudo (orphelin)** (`members/index.ts`)
  Si INSERT pseudo échoue après création Ghost (crash réseau entre les deux) → membre Ghost existe sans pseudo dans `platform_member_pseudos`. Fix futur : vérifier à chaque login si pseudo manquant, forcer complétion via redirect.

- [ ] **Credentials DB root** (`lib/db.ts`)
  platform/ connecte avec l'user MySQL root — peut modifier les tables Ghost par accident. Fix : créer un user MySQL restreint (`platform_user`) avec accès limité aux tables `platform_*`.

---

## MOYEN — Backlog prioritaire

- [ ] **Race condition JWKS cache** (`downloads/jwt.ts:24`)
  `jwksCache = {}` efface le cache pendant que des requêtes concurrentes sont en vol. Fix: builder `newCache` dans une variable locale, puis assigner atomiquement.

- [ ] **JWT sans longueur max** (`downloads/jwt.ts:42`)
  Token arbitrairement long → OOM au decode base64. Fix: `if (token.length > 10000) throw`.

- [ ] **Bookvault dedup clé `PodRef:Status`** (`purchases/fulfillment/bookvault.ts:19`)
  Clé change à chaque transition de statut → même webhook re-traité pour chaque statut. Intentionnel ? Si oui, documenter. Si non, utiliser `PodRef` seul.
  ⚠️ Bookvault non actif au lancement — à traiter avant activation.

- [ ] **Printful dedup clé `type:undefined`** (`purchases/fulfillment/printful.ts:27`)
  Si `type === 'shipment_sent'`, pas de `order.id` → clé `shipment_sent:undefined`. Tous les events `shipment_sent` partagent la même clé = seul le premier est traité. Fix: `data.shipment?.id` prioritaire pour ces types.

- [ ] **OOM downloads sur fichiers lourds** (`downloads/index.ts:77`)
  Fichier entier chargé en RAM pour watermark. 200MB max × requêtes concurrentes = multiplicateur mémoire. Acceptable en faible volume. À surveiller en scale.

- [ ] **Validation request body `checkout.ts` sans runtime check** (`purchases/checkout.ts`)
  TypeScript fait confiance au cast. `priceEur: "not-a-number"` → `toFixed(2)` crash runtime. Fix: `typeof product.priceEur !== 'number'` ou Zod.

- [ ] **PII en clair dans metadata Stripe/Mollie** (`purchases/checkout.ts:26-42`)
  Nom, email, adresse stockés dans metadata paiement (visible dans dashboards Stripe/Mollie). Problème RGPD potentiel. Alternative: stocker un `order_id` et garder PII en base propre.

- [ ] **Notification email expédition absente** (`purchases/fulfillment/printful.ts:37`, `purchases/fulfillment/bookvault.ts:24`)
  `package_shipped` / `shipment_sent` (Printful) et `Dispatched` (Bookvault) → log seul, aucun email envoyé au client. Bloqué : service email non câblé. À implémenter avec le service email.

- [ ] **Alerte `order_failed` absente** (`purchases/fulfillment/printful.ts:42`)
  Ordre Printful échoué → log warn seul, aucune alerte opérationnelle, aucune récupération manuelle facilitée. Fix: intégrer alerting (Slack webhook ou équivalent) + stocker en table `orders` pour suivi support.

- [ ] **Sync Ghost tier sur événements abonnement non implémentée** (`payments/webhooks/stripe-handler.ts`, `payments/webhooks/mollie-handler.ts`)
  Stripe — 4 cas non câblés : (1) `checkout.session.completed` mode subscription → tier Ghost non mis à jour ; (2) `customer.subscription.updated` → sync tier depuis `price.id` ; (3) `customer.subscription.deleted` → downgrade vers free ; (4) `invoice.payment_failed` → notifier membre + grace period. Mollie — 2 cas : paiement subscription `paid` → tier non mis à jour ; `failed/canceled/expired` → membre non notifié. Bloqué : mapping `price.id / plan → tier slug` non défini. À traiter avant activation abonnements.

- [ ] **Webhook Ghost — pas de protection replay** (`members/ghost-webhook.ts`)
  Timestamp `t=` extrait et utilisé dans le HMAC mais âge non vérifié. Webhook intercepté + retenté après X minutes = signature toujours valide. Fix: rejeter si `|now - parseInt(ts)| > 300` secondes.

---

## BAS — Qualité code

- [ ] **Email regex trop permissive** (`capture/index.ts:15`)
  `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` accepte des emails invalides. Fix: regex plus stricte ou library `email-validator`.

- [ ] **Assertions de type cachent des incohérences** (`payments/webhooks/index.ts:21,40`)
  `as Parameters<typeof handler>[0]` ment au compilateur. Fix: types explicites ou guards.

- [ ] **Tier rank case-sensitive** (`downloads/access.ts:4-8`)
  `TIER_RANK['Lecteur']` = undefined → tier `0` silencieux. Fix: normaliser slug en lowercase à la récupération Ghost.

- [ ] **Stream chunk type casting non vérifié** (`downloads/r2.ts:73`)
  `chunk as Uint8Array` sans vérification de type réel. Fix: `instanceof` check explicite.

- [ ] **Config feature flags non loggées au démarrage**
  Impossible de savoir quelles features sont actives sans regarder les logs applicatifs. Fix: log état de chaque feature flag au boot.

- [ ] **Webhook Ghost — event type non filtré** (`members/ghost-webhook.ts:42`)
  Handler supprime pseudo pour tout event ayant `member.current.id`, pas uniquement `member.deleted`. Si webhook `member.updated` accidentellement enregistré → pseudo supprimé à chaque update. Fix: vérifier event type dans payload avant DELETE. Risque pratique faible (enregistrement manuel).

---

## Corrigé en session 2026-04-28

- [x] **`lazyUse('/platform', ...)` — router appelé sans args** (`ghost/core/core/server/web/parent/backend.js`) — `require('../platform')` retournait le router directement au lieu d'une factory. `requireFn()` appelait `router()` sans args → `req=undefined` → TypeError sur toutes les routes `/platform/*`. Fix: `() => require('../platform')`.
- [x] **Members signup — cas idempotent retournait 409** (`members/index.ts`) — `getByPseudo` check trop tôt, avant le lookup Ghost member → même utilisateur re-signup recevait 409 au lieu de 201. Fix: `takenRow` check déplacé après `getMemberByEmail`, uniquement sur les paths orphan/new-member.

---

## Corrigé en session 2026-04-26 (hors doc initial)

- [x] **JWT `alg` non validé** (`downloads/jwt.ts`) — `header.alg !== 'RS256'` = algorithm substitution attack. Fix: `EXPECTED_ALG = 'RS256'`, check avant vérification signature.
- [x] **`checkoutUrl` silencieux** (`payments/providers/stripe.ts`, `mollie.ts`) — `url ?? ''` retournait URL vide si Stripe/Mollie n'en fournissait pas. Fix: throw explicite.
- [x] **`SITE_URL` non validé** (`payments/providers/stripe.ts`, `mollie.ts`) — redirect URLs → `undefined/merci` si var absente. Fix: ajouté à `validateEnv()`.
- [x] **`fulfiller` sans allowlist** (`purchases/fulfillment/trigger.ts`) — valeur metadata non vérifiée. Fix: `ALLOWED_FULFILLERS` const, throw `'Invalid fulfiller'` sans exposer la valeur.
- [x] **`PLATFORM_ADMIN_KEY` comparaison non timing-safe** (`downloads/index.ts`) — `===` sur Bearer token. Fix: `safeCompare()`.

---

## Refactoring — Prochaine étape planifiée (avant charge importante)

Extractions à faire avant d'implémenter les features suivantes. Ne changent pas le comportement, permettent de swapper les implémentations sans réécrire les handlers.

- **`isProcessed(id)` / `markProcessed(id)`** : abstraire la Map dedup dans les webhook handlers → swapper pour Redis sans toucher au handler.
- **`GhostClient`** : abstraire les `fetch()` directs vers Ghost Admin API (`access.ts`, `capture/ghost.ts`) → ajouter cache tier, circuit breaker, mock en test.
- **`enqueueFulfillment()`** : abstraire l'appel synchrone `triggerFulfillment()` dans les webhook handlers → passer à une queue (BullMQ etc.) sans réécrire le handler.
- **`getMemberTier(sub)`** : isoler avec interface claire → ajouter cache court-terme sans modifier `access.ts`.

> Décision 2026-04-25 : charge faible au lancement, code actuel tient. Ces abstractions = prochaine étape avant montée en charge, pas maintenant.

---

## Architecture — Bloquants prod (pas MVP)

Ces points cassent en production réelle. Périmètre actif = Printful + downloads + capture.

- **Dedup webhooks en mémoire = double commandes** : process restart → Map vide → webhook Stripe/Mollie retenté → ordre Printful créé deux fois. Fix obligatoire: Redis ou table `processed_webhooks(event_id, processed_at)`.

- **Zéro tracking commandes** : paiement confirmé → fulfillment déclenché → crash → commande existe chez Printful ou pas ? Inconnu. Support client aveugle. Fix obligatoire: table `orders(payment_id, fulfiller, external_order_id, status, created_at)` minimum.

- **Zéro retry sur fulfillment** : Printful timeout → ordre perdu silencieusement. Stripe ne retente pas indéfiniment. Fix obligatoire: queue avec retry (BullMQ + Redis ou pg-boss).

- **Ghost down = downloads down** : `getMemberTier()` synchrone sur Ghost Admin API. Ghost lent → tous les downloads échouent. Fix: cache tier court (5 min) par `sub`, ou circuit breaker.

- **Stateful sur instance unique** : dedup Maps + JWKS cache = en mémoire. Deux instances = dedup cassé, clés JWT aléatoirement invalides. Tolérable si déployé sur instance unique uniquement.

- **Pas de health check** : Ghost ne sait pas si platform répond. Requests vers `/platform/*` bloquent sans timeout visible.

- **Rate limiting absent** : `/capture` ouvert. Spam possible sur Ghost + MailerLite.

- **Deps inutiles en prod** : `@aws-sdk/s3-request-presigner` (jamais utilisé), `tsx` (devDep), `@anthropic-ai/sdk` + `ws` (features non actives) chargés à chaque boot.

## Architecture — Décisions à revisiter si scale

- **Option E email capture** (documentée dans CLAUDE.md) : si liste Ghost doit = opt-in confirmés seulement, basculer vers flow async MailerLite webhook → Ghost member.
- **PII metadata** : nom, email, adresse en clair dans metadata Stripe/Mollie. RGPD. Extraire vers table `orders`, garder seulement `order_id` en metadata.
- **Watermark streaming** : pdf-lib charge tout en mémoire. Si fichiers > 50MB courants, investiguer streaming.
- **Bookvault** : intégration complète à durcir (guards API response, dedup clé, metadata validation) avant activation.
