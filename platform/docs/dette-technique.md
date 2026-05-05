# Dette technique — platform/

Revue du 2026-04-25, mise à jour 2026-05-05. Classé par sévérité. Les items résolus sont cochés.

---

## Plan d'implémentation — HAUT (vérifié 2026-04-28)

11 items. 3 lots. Deps : `pnpm add lru-cache express-rate-limit` dans `platform/`.

### Lot 1 — Validation inputs (priorité max, ~2h)

| # | Fichier | Fix |
|---|---|---|
| 1 | `purchases/fulfillment/trigger.ts` | Ajouter `validateMeta()` par fulfiller (champs requis non vides) + guard SSRF `print_file_url` doit commencer par `https://` |
| 2 | `payments/providers/mollie.ts:34,59` | Guard `split(':')` : vérifier `parts.length === 2` dans `cancelSubscription` ET `getSubscriptionStatus` |
| 3 | `purchases/providers/printful.ts:64` | Guard `createData.result?.id` : throw explicite si absent |
| 4 | `purchases/providers/bookvault.ts:60` | Guard `data.PodRef` et `data.Progress` : throw si absents (⚠️ Bookvault non actif, coût zéro de fixer maintenant) |
| 5 | `index.ts:23` | Ajouter vérification `DOWNLOAD_SECRET.length >= 32` dans `validateEnv()` |

### Lot 2 — Fuite erreur + schema + observabilité (~1h)

| # | Fichier | Fix |
|---|---|---|
| 6 | `downloads/access.ts:56` | JWT error → message générique client (`'Authentication failed'`) + `logging.error()` server-side |
| 7 | `lib/ghost-client.ts:13` | Valider `Array.isArray(body.members) && members.length > 0` avant accès + `.toLowerCase()` sur le slug (corrige aussi bug TIER_RANK case-sensitive) |
| 8 | `capture/mailerlite.ts:5` | `logging.warn('[mailerlite] MAILERLITE_API_KEY absent — skipping')` au lieu de `return` silencieux |

### Lot 3 — Infra + deps (~1h + ops)

| # | Fichier | Fix |
|---|---|---|
| 9 | `lib/dedup.ts` | ~~Remplacer `Map` par `LRUCache`~~ → Dépassé. Remplacé par `platform_webhook_dedup` MySQL + `INSERT IGNORE` atomique (`claimEvent`). ✓ 2026-05-04 |
| 10 | `members/index.ts` | `express-rate-limit` sur `POST /signup` : 10 req / 15 min par IP |
| 11 | MySQL + `.env` | Créer user `platform_user` restreint (SELECT/INSERT/UPDATE/DELETE sur tables `platform_*` uniquement), sortir du root |

**Ordre** : Lot 1 → Lot 2 → Lot 3. Lot 1 et 2 = un PR. Lot 3 = second PR (dep + infra).

---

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
  Clé absente → tokens HMAC brute-forçables. Fix: `DOWNLOAD_SECRET` + `GHOST_API_URL` + `SITE_URL` validés au démarrage dans `validateEnv()`. ✓ Corrigé 2026-04-26. ✓ Longueur ≥ 32 chars vérifiée 2026-04-28.

- [x] **Fulfillment webhook token — comparaison non timing-safe** (`purchases/fulfillment/index.ts:15`)
  `req.query['token'] !== token` = timing oracle. Fix: `safeCompare()` via `lib/safe-compare.ts` (`timingSafeEqual`). Idem `PLATFORM_ADMIN_KEY` dans `downloads/index.ts`. ✓ Corrigé 2026-04-26.

- [x] **Fulfillment metadata — empty string silencieux** (`purchases/fulfillment/trigger.ts`)
  ISBN vide, adresse vide → ordre Bookvault créé avec champs blancs → échoue chez provider silencieusement, webhook répond `{ ok: true }`. Fix: valider champs requis par fulfiller avant appel provider. ✓ Corrigé 2026-04-28 via `validateMeta()` + check `variant_id > 0`.

- [x] **Ghost 422 capture masque vraies erreurs** (`capture/ghost.ts:18`)
  Ghost retourne 422 pour doublon ET pour email invalide. Les deux traités comme succès silencieux. Fix: inspecter body de la 422 — `errors[0].type === 'ValidationError'` vs `'AlreadyExistsError'`.

---

## HAUT — Avant traffic réel

- [x] **Metadata Stripe/Mollie non validée avant fulfillment** (`purchases/fulfillment/trigger.ts`)
  `session.metadata` casté sans vérification des clés requises. Webhook malformé → fulfillment partiel sans erreur claire. ✓ Corrigé 2026-04-28 : `validateMeta()` vérifie tous les champs requis par fulfiller avant appel provider.

- [x] **`product.fulfiller` non validé au checkout** (`purchases/index.ts`)
  `req.body` casté en `PurchaseProduct` sans check runtime → fulfiller invalide accepté, paiement pris, fulfillment throw après coup. ✓ Corrigé 2026-05-04 : `ALLOWED_FULFILLERS.includes(fulfiller)` guard ajouté avant `createCheckout`. `ALLOWED_FULFILLERS` exporté depuis `trigger.ts`.

- [x] **`printFileUrl` non validé** (`purchases/fulfillment/trigger.ts`)
  URL depuis metadata passée direct à Printful. Si metadata corrompue → SSRF côté serveurs Printful. ✓ Corrigé 2026-04-28 : rejet si URL ne commence pas par `https://`.

- [x] **Map dedup non bornée → dedup persistant** (`lib/dedup.ts`)
  Millions de webhooks → OOM. TTL de 24h via `setTimeout` = contournable si process redémarre. ✓ Corrigé 2026-04-28 : LRU 2000 entrées / TTL 24h (`lru-cache@10`). ✓ Remplacé 2026-05-04 : table MySQL `platform_webhook_dedup` + `INSERT IGNORE` atomique (`claimEvent`). Résout restart + eviction + TOCTOU race condition simultanément.

- [x] **Feature flags inversés** (`config.ts:37-40`)
  `!== 'false'` = activé par défaut si variable manquante. Fix: `=== 'true'`. ✓ Corrigé 2026-04-26.

- [x] **MailerLite absent = silence total** (`capture/mailerlite.ts:3`)
  `MAILERLITE_API_KEY` manquant → early return sans log. Capture semble réussir côté client, rien n'arrive dans MailerLite. ✓ Corrigé 2026-04-28 : `logging.warn(...)` si clé absente.

- [x] **Ghost Admin API response sans validation de schéma** (`lib/ghost-client.ts`)
  `members[0]?.tiers?.[0]?.slug ?? 'free'` — réponse malformée → tier `free` silencieux = accès potentiel non mérité. ✓ Corrigé 2026-04-28 : validation `Array.isArray(body.members) && length > 0`, throw si malformé + `.toLowerCase()` sur slug (corrige aussi TIER_RANK case-sensitive).

- [x] **Erreur JWT renvoyée au client** (`downloads/access.ts`)
  `(err as Error).message` retourné dans la réponse HTTP. Peut leaker `kid`, structure interne JWKS. ✓ Corrigé 2026-04-28 : message générique `'Authentication failed'` client-side, log détaillé server-side.

- [x] **Mollie `subscriptionId.split(':')` sans guard** (`payments/providers/mollie.ts`)
  Pas de `:` dans la chaîne → `customerId` et `subId` undefined → crash Mollie API. ✓ Corrigé 2026-04-28 : vérification `parts.length === 2` dans `cancelSubscription` et `getSubscriptionStatus`.

- [x] **Printful `createData.result.id` sans guard** (`purchases/providers/printful.ts`)
  API Printful change ou retourne `{ result: null }` → `Cannot read property 'id' of undefined`. ✓ Corrigé 2026-04-28 : `createData.result?.id` + throw explicite si absent.

- [x] **Bookvault response sans guard** (`purchases/providers/bookvault.ts`)
  `data.PodRef` et `data.Progress` assumés présents. ✓ Corrigé 2026-04-28 : throw si `PodRef == null || Progress == null`.

---

- [x] **Rate limiting absent sur `/platform/members/signup`** (`members/index.ts`)
  Endpoint public, pas de rate limiting. Flood possible vers Ghost Admin API + DB. ✓ Corrigé 2026-04-28 : `express-rate-limit` 10 req / 15 min par IP.

- [ ] **Membre Ghost sans pseudo (orphelin)** (`members/index.ts`)
  Si INSERT pseudo échoue après création Ghost (crash réseau entre les deux) → membre Ghost existe sans pseudo dans `platform_member_pseudos`. Fix futur : vérifier à chaque login si pseudo manquant, forcer complétion via redirect.

- [x] **Credentials DB root** (`lib/db.ts`)
  ✓ Corrigé 2026-05-05 : `platform_user` restreint (SELECT/INSERT/UPDATE/DELETE sur `platform_*` uniquement). Scripts : `create-platform-user.sql` (à exécuter une fois en prod) + `migrate-and-grant.js` (migrations root + re-grant dynamique après chaque migration). `entrypoint.sh` utilise `PLATFORM_DB_MIGRATION_USER`/`PLATFORM_DB_MIGRATION_PASSWORD` pour les migrations DDL, fallback sur `PLATFORM_DB_USER`/`PLATFORM_DB_PASSWORD`. `compose.dev.yaml` + `.env.platform.example` mis à jour.

---

## MOYEN — Backlog prioritaire

- [x] **Race condition JWKS cache** (`downloads/jwt.ts`)
  `jwksCache = {}` effaçait le cache pendant que des requêtes concurrentes étaient en vol. ✓ Corrigé 2026-04-28 : singleton promise (`fetchInFlight`) — N requêtes concurrentes partagent un seul fetch. AbortController 10s timeout. Guard JWKS vide + skip JWKs sans `kid`. Swap atomique via `newCache` local.

- [x] **JWT sans longueur max** (`downloads/jwt.ts`)
  Token arbitrairement long → OOM au decode base64. ✓ Corrigé 2026-04-28 : `if (token.length > 10_000) throw` au début de `verifyGhostMemberJWT`.

- [x] **Bookvault dedup clé `PodRef:Status`** (`purchases/fulfillment/bookvault.ts`)
  Comportement intentionnel : Bookvault envoie 1 webhook par transition de statut (`Pending → In Production → Dispatched`). Clé `bv:PodRef:Status` = chaque transition traitée exactement une fois. ✓ Documenté 2026-04-28.
  ⚠️ Bookvault non actif au lancement.

- [x] **Printful dedup clé `type:undefined`** (`purchases/fulfillment/printful.ts`)
  Split orders : un order Printful → plusieurs shipments → même `order.id` → second shipment deduped. ✓ Corrigé 2026-04-28 : pour `package_shipped`/`shipment_sent`, priorité `shipment.id` sur `order.id`. Guard `eventId == null` → warn + skip (pas throw).

- [x] **`claimEvent` avant `enqueue` → fulfillment perdu sur retry Stripe/Mollie** (`payments/webhooks/stripe-handler.ts`, `mollie-handler.ts`)
  `claimEvent` s'exécutait avant `enqueue`. Si `enqueue` throwait, event déjà marqué → Stripe/Mollie retry → `claimEvent` false → skipped → fulfillment jamais exécuté. ✓ Corrigé 2026-05-04 : handler exécuté en premier, `claimEvent` appelé après succès. Trade-off at-least-once : (1) crash entre enqueue success et claimEvent → double fulfillment ; (2) deux webhooks identiques concurrents → tous deux exécutent handler avant que l'un ne claim → double enqueue. Risque (2) faible (Stripe/Mollie envoient séquentiellement). Fix définitif : BullMQ + idempotency key côté provider.

- [x] **Fenêtre d'accès résiduel post-downgrade** (`lib/ghost-client.ts`, `downloads/index.ts`, `members/ghost-webhook.ts`)
  ✓ Résolu 2026-05-04 (défense en profondeur) :
  - Cache tier réduit à 1 min (`TIER_CACHE_TTL_MS`) — pire cas si webhook manqué = 1 min de stale
  - Token presign réduit à 5 min (`generateDownloadToken(..., 5 * 60 * 1000)`) — fenêtre max = 1 + 5 = **6 min**
  - Webhook `member.updated` ajouté dans `ghost-webhook.ts` → `invalidateMemberTierCache(memberId)` — invalidation immédiate sur changement de tier
  - Enregistrer le webhook `member.updated` dans Ghost Admin sur `POST /platform/webhooks/ghost` (étape manuelle)

- [x] **OOM downloads sur fichiers lourds** (`downloads/index.ts`, `downloads/r2.ts`)
  ✓ Corrigé 2026-05-05 : (1) `streamFromR2` remplace la boucle chunk manuelle par `Body.transformToByteArray()` — supprime la double allocation `chunks[] + Buffer.concat`. (2) Garde-fou taille : `sizeBytes` capturé depuis `HeadObjectCommand.ContentLength`, retourne 413 si `sizeBytes > DOWNLOAD_MAX_WATERMARK_BYTES` (défaut 100 Mo, configurable, `=0` désactive). pdf-lib ne supporte toujours pas le streaming — fichiers > seuil non servis inline. Fix définitif si fichiers > 100 Mo courants : pre-watermark à l'upload.

- [x] **Validation request body `checkout.ts` sans runtime check** (`purchases/index.ts`)
  `priceEur: "not-a-number"` passait le guard `!priceEur` (truthy) → `toFixed(2)` crash runtime (TypeError). `city`/`country`/`zip` non vérifiés → 500 au lieu de 400. ✓ Corrigé 2026-04-28 : `typeof priceEur !== 'number' || priceEur <= 0` + guard address complet dans `purchases/index.ts`.

- [ ] **PII en clair dans metadata Stripe/Mollie** (`purchases/checkout.ts:26-42`)
  Nom, email, adresse stockés dans metadata paiement (visible dans dashboards Stripe/Mollie). Problème RGPD potentiel. Alternative: stocker un `order_id` et garder PII en base propre.

- [x] **Notification email expédition absente** (`purchases/fulfillment/printful.ts`, `purchases/fulfillment/bookvault.ts`)
  ✓ Corrigé 2026-05-04 : `sendEmail()` (Brevo) branché sur `package_shipped`/`shipment_sent` (Printful) et `Dispatched` (Bookvault). Fire-and-forget — échec email ne fait pas échouer le webhook. Template partagé `buildShipmentEmail()` dans `fulfillment/emails.ts`.

- [x] **Alerte `order_failed` absente** (`purchases/fulfillment/printful.ts`)
  ✓ Corrigé 2026-05-04 : email admin envoyé si `ADMIN_ALERT_EMAIL` défini. Fire-and-forget avec log warn si échec.

- [ ] **Statuts webhook Bookvault à confirmer** (`purchases/fulfillment/bookvault.ts`)
  `STATUS_ALERT = ['Failed', 'Cancelled']` — noms supposés, jamais confirmés. Help Center documente : `Created`, `Approved`, `Sent to Print`, `Dispatched`. Pas de statuts d'échec documentés publiquement. `'In Production'` dans l'ancien code = probablement faux (`'Sent to Print'`). Confirmer avec Bookvault support (`customers@bookvault.app` ou `api.bookvault.app/v3/docs`). À faire avant activation Bookvault.

- [ ] **Vars d'env Brevo + alerte non configurées en prod** (`.env.platform.example`)
  `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `BREVO_FROM_NAME`, `ADMIN_ALERT_EMAIL` documentées dans `.env.platform.example` mais non injectées dans l'environnement prod. Sans `BREVO_API_KEY`, les emails sont skippés silencieusement. Ops : ajouter ces vars dans le serveur / Docker run env avant lancement.

- [x] **Sync Ghost tier sur événements abonnement** (`payments/webhooks/stripe-handler.ts`, `payments/webhooks/mollie-handler.ts`)
  ✓ Implémenté. Stripe — 4 cas câblés : `checkout.session.completed` subscription → `updateGhostMemberTier` ; `customer.subscription.updated` → sync tier via `STRIPE_PRICE_LECTEUR/INTIME/COLLECTOR` → tier slug ; `customer.subscription.deleted` → downgrade `free` + email résiliation ; `invoice.payment_failed` → email membre. Mollie — 2 cas : `paid` subscription → `updateGhostMemberTier` via `meta.tier` ; `failed/canceled/expired` → email membre. Mapping Stripe : `getPriceIds()` lit `STRIPE_PRICE_*` env vars. ⚠️ Vars `STRIPE_PRICE_*` à injecter en prod (ajoutées à `.env.platform.example`).

- [x] **Webhook Ghost — pas de protection replay** (`members/ghost-webhook.ts`)
  Timestamp `t=` utilisé dans HMAC mais âge non vérifié → replay valide indéfiniment. ✓ Corrigé 2026-04-28 : `parseInt(ts)` + guard `isNaN` (timestamp malformé = reject) + `|now - ts| > 300s` = reject. Check avant HMAC (cheap first).

---

## BAS — Qualité code

Analyse détaillée 2026-04-29. Priorité recommandée : 5 → 4 → 2 → 1 → 3.

- [x] **Ghost webhook — event type non filtré** (`members/ghost-webhook.ts`) — Priorité 1
  ✓ Corrigé 2026-05-04 : `req.headers['x-ghost-event'] !== 'member.deleted'` → return `{ ok: true, ignored: true }` sans action. Pseudo supprimé uniquement sur `member.deleted`.

- [x] **Feature flags non loggées au démarrage** (`index.ts`) — Priorité 2
  ✓ Corrigé 2026-05-04 : `index.ts:34` — `logging.info('[platform] features: ...')` après `validateEnv()`.

- [x] **Assertions de type cachent des incohérences** (`payments/webhooks/index.ts`) — Priorité 3
  ✓ Corrigé 2026-05-04 : `instanceof StripeProvider` / `instanceof MollieProvider` guards ajoutés sur chaque route — provider mismatch → 400 avant toute vérification signature.

- [x] **Email regex trop permissive** (`capture/index.ts`, `members/index.ts`) — Priorité 4
  ✓ Corrigé 2026-05-04 : regex factoriséee dans `lib/validation.ts` — `/^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,63}$/`. TLD ≥ 2 chars, longueurs bornées. Les deux imports pointent sur `isValidEmail()`.

- [x] **`getFileMetadata` sans distinction 404 vs erreur R2** (`downloads/r2.ts`, `downloads/index.ts`) — Priorité 5
  Broad `catch { return null }` masquait toutes les erreurs R2 comme "not found" → R2 down → 404 sémantiquement faux. ✓ Corrigé 2026-05-04 : `getFileMetadata` distingue `$metadata.httpStatusCode === 404` (null) vs toute autre erreur (re-throw). Route handler wrappé en try/catch → 503 `{ error: 'Storage unavailable' }` avec log server-side.

- [x] **`minTier` / `accessType` / `description` sans validation runtime à l'upload** (`downloads/index.ts`) — Priorité 5
  Types TypeScript non vérifiés au runtime. `accessType` invalide → `ACCESS_ALLOWS[accessType]` → undefined → toujours denied sans message clair. ✓ Corrigé 2026-05-04 : `ACCESS_TYPES.includes(accessType)` guard + `description.length ≤ 200` avant `uploadToR2`.
  ✓ `minTier` validé 2026-05-04 : `VALID_MIN_TIERS.includes(minTier)` guard ajouté. `VALID_MIN_TIERS = ['free', ...TIERS]` exporté depuis `access.ts`.

- [x] **Stream chunk type casting non vérifié** (`downloads/r2.ts`) — Priorité 5
  ✓ Corrigé 2026-05-04 : helper `toBuffer(chunk)` extrait — `Buffer.isBuffer` → return direct, `typeof === 'string'` → `Buffer.from(chunk, 'binary')`, sinon `Buffer.from(chunk as Uint8Array)`.

- [x] **Tier rank case-sensitive** (`downloads/access.ts:4-8`)
  `TIER_RANK['Lecteur']` = undefined → tier `0` silencieux. ✓ Corrigé 2026-04-28 : `.toLowerCase()` appliqué sur le slug dans `getMemberTier()` (`lib/ghost-client.ts`).

---

## Corrigé en session 2026-05-05

- [x] **MySQL platform_user** (`lib/db.ts`, `docker/ghost-dev/entrypoint.sh`) — Application tourne maintenant avec `platform_user` (DML seulement). `entrypoint.sh` supporte `PLATFORM_DB_MIGRATION_USER`/`PLATFORM_DB_MIGRATION_PASSWORD` pour séparer l'user DDL migrations de l'user DML app.
- [x] **OOM downloads** (`downloads/r2.ts`, `downloads/index.ts`) — `transformToByteArray()` + garde-fou 413 à 100 Mo (`DOWNLOAD_MAX_WATERMARK_BYTES`).
- [x] **Webhook Ghost lifecycle abonnements** (`payments/webhooks/stripe-handler.ts`, `payments/webhooks/mollie-handler.ts`) — `checkout.session.completed` subscription, `customer.subscription.updated/deleted`, `invoice.payment_failed` (Stripe) + `paid` subscription, `failed/canceled/expired` (Mollie) → `updateGhostMemberTier` + emails transactionnels.
- [x] **Pseudo unique membre** (`members/`, `migrations/001`) — Module complet : 4 endpoints (signup, pseudo-available, GET/PATCH pseudo) + webhook Ghost `member.deleted` (HMAC-SHA256, replay ±300s) + table `platform_member_pseudos` (UNIQUE member_id + pseudo) + rate limiters.

---

## Corrigé en session 2026-05-04

- [x] **Dedup persistant + `claimEvent` atomique** (`lib/dedup.ts`, migration `003`) — LRU en mémoire remplacé par table MySQL `platform_webhook_dedup` + `INSERT IGNORE`. Résout TOCTOU race, restart, eviction. `claimEvent(id): Promise<boolean>` = at-most-once garanti par contrainte PK.
- [x] **Table `platform_orders`** (migration `002`, `purchases/order-repo.ts`) — Tracking complet des commandes. Clé composite `UNIQUE(fulfillment_provider, external_order_id)` pour liaison webhook fulfillment → order. NULL multiple autorisé par MySQL pour orders pending. 6 fonctions CRUD exportées.
- [x] **Webhook handlers mis à jour** (`stripe-handler.ts`, `mollie-handler.ts`, `fulfillment/printful.ts`, `fulfillment/bookvault.ts`) — Dédup `claimEvent` + `updateStatus` / `setExternalOrderId` / `updateStatusByExternalId` intégrés. Best-effort (`.catch()` avec log) — webhook ne doit pas échouer si DB write rate après paiement confirmé.
- [x] **`externalOrderId` normalisé à la source** (`purchases/fulfillment/trigger.ts`) — Bookvault et Printful handlers retournent `externalOrderId` directement. Élimine la duplication `extractExternalOrderId` dans stripe/mollie handlers.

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

- ~~**`isProcessed(id)` / `markProcessed(id)`**~~ : ✓ Obsolète. Remplacé par `claimEvent(id)` atomic MySQL 2026-05-04.
- **`GhostClient`** : abstraire les `fetch()` directs vers Ghost Admin API (`access.ts`, `capture/ghost.ts`) → ajouter cache tier, circuit breaker, mock en test.
- **`enqueueFulfillment()`** : abstraire l'appel synchrone `triggerFulfillment()` dans les webhook handlers → passer à une queue (BullMQ etc.) sans réécrire le handler.
- ~~**`getMemberTier(sub)`**~~ : ✓ Cache 15 min implémenté 2026-05-04 (`lib/ghost-client.ts`). Interface reste directe — abstraction non nécessaire.

> Décision 2026-04-25 : charge faible au lancement, code actuel tient. Ces abstractions = prochaine étape avant montée en charge, pas maintenant.

---

## Corrigé en session 2026-05-04 (revue sécurité #3)

- [x] **`/shop/checkout` sans rate limit** (`purchases/index.ts`) — Spam sessions paiement possible. ✓ Corrigé : `checkoutLimiter` 5 req / 15 min par IP, `skip: NODE_ENV=test`.
- [x] **`customer.email` non validé au checkout** (`purchases/index.ts`) — Email format libre stocké en metadata Stripe/Mollie. ✓ Corrigé : `isValidEmail()` guard ajouté après check `!customer.email`.
- [x] **`GHOST_ADMIN_API_KEY` absent de `validateEnv()`** (`index.ts`) — Clé toujours requise (capture, members, downloads). Erreur au premier appel API au lieu du boot. ✓ Corrigé : check présence + format `id:secret` dans `validateEnv()`.

---

## Corrigé en session 2026-05-04 (revue sécurité #2)

- [x] **Timeout absent sur Printful, Bookvault, MailerLite** — `purchases/providers/printful.ts`, `purchases/providers/bookvault.ts`, `capture/mailerlite.ts`. Fetch sans AbortController → hang infini si provider lent. ✓ Corrigé : `timedFetch()` helper dans `lib/timed-fetch.ts` (15s), utilisé sur tous les appels fetch externes hors Ghost Admin API.
- [x] **`/pseudo-available` sans rate limit** (`members/index.ts`) — Enumération systématique de pseudos possible. ✓ Corrigé : `pseudoAvailLimiter` 30 req/min par IP, `skip: NODE_ENV=test`.
- [x] **`signupLimiter` missing `skip: NODE_ENV=test`** (`members/index.ts`) — Inconsistance avec les autres rate limiters. ✓ Corrigé.
- [x] **`printFileUrl` HTTPS non validé à l'entrée** (`purchases/index.ts`) — URL HTTP acceptée au checkout, stockée dans Stripe/Mollie metadata, rejetée seulement à fulfillment. ✓ Corrigé : guard `https://` ajouté dans la route checkout avant `createCheckout`.

---

## Architecture — Bloquants prod (pas MVP)

Ces points cassent en production réelle. Périmètre actif = Printful + downloads + capture.

- [x] **Dedup webhooks en mémoire = double commandes** : ✓ Résolu 2026-05-04. Table `platform_webhook_dedup(event_id PK, processed_at)` + `INSERT IGNORE` atomique dans `claimEvent`. Migration `003_create_webhook_dedup.ts`. Résout restart, eviction, et race TOCTOU.

- [x] **Zéro tracking commandes** : ✓ Résolu 2026-05-04. Table `platform_orders` (migration `002_create_platform_orders.ts`) + `order-repo.ts` (CRUD complet). Clé composite unique `(fulfillment_provider, external_order_id)` pour lier webhooks fulfillment → orders. Statuts : `pending_payment → paid → fulfillment_sent → shipped / failed / canceled`. Stripe + Mollie handlers + Printful + Bookvault mis à jour.

- **Zéro retry sur fulfillment** : Printful timeout → ordre perdu silencieusement. Stripe ne retente pas indéfiniment. Fix obligatoire: queue avec retry (BullMQ + Redis ou pg-boss). ✓ Aggravation dedup résolue 2026-05-04 : `claimEvent` après handler → retries natifs Stripe/Mollie peuvent maintenant re-tenter si `enqueue` échoue.

- [x] **Ghost down = downloads down** : `getMemberTier()` synchrone sur Ghost Admin API. Ghost lent → tous les downloads échouent. ✓ Résolu 2026-05-04 : cache in-memory `Map` TTL 15 min par `memberId` dans `lib/ghost-client.ts`. Invalidé sur `member.deleted` webhook. Trade-off documenté ci-dessous.

- **Stateful sur instance unique** : JWKS cache = en mémoire (dedup = ✓ MySQL, résolu). Deux instances = clés JWT aléatoirement invalides selon quelle instance a fetchée. Tolérable si déployé sur instance unique uniquement.

- [x] **Pas de health check** : ✓ Résolu 2026-05-04. `GET /platform/health` → `{ ok: true, ts: Date.now() }`. Ajouté dans `platform/src/index.ts` avant tous les sous-routeurs.

- [x] **Rate limiting absent** : ✓ Résolu 2026-05-04. `/capture` : 5 req / 15 min par IP. `/downloads/:fileId` : 20 req / min par IP. `skip: NODE_ENV === 'test'` pour ne pas polluer les tests.

- **Deps inutiles en prod** : `@aws-sdk/s3-request-presigner` (jamais utilisé), `tsx` (devDep), `@anthropic-ai/sdk` + `ws` (features non actives) chargés à chaque boot.

## Architecture — Décisions à revisiter si scale

- **Option E email capture** (documentée dans CLAUDE.md) : si liste Ghost doit = opt-in confirmés seulement, basculer vers flow async MailerLite webhook → Ghost member.
- **PII metadata** : nom, email, adresse en clair dans metadata Stripe/Mollie. RGPD. Extraire vers table `orders`, garder seulement `order_id` en metadata.
- **Watermark streaming** : pdf-lib charge tout en mémoire. Garde-fou 413 à 100 Mo en place (2026-05-05). Si fichiers > 100 Mo courants, investiguer pre-watermark à l'upload (stocke le PDF watermarké, pas l'original).
- **Bookvault** : intégration complète à durcir (guards API response, dedup clé, metadata validation) avant activation.
