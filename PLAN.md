# inkgate — Plan de développement

Plateforme Ghost auto-hébergée avec monétisation, IA et distribution de contenu littéraire.

## Stack

| Composant | Technologie |
|---|---|
| CMS | Ghost (fork TryGhost/Ghost) |
| Paiement primaire | Stripe |
| Paiement backup | Mollie |
| Email transactionnel | Mailgun |
| Email marketing | MailerLite |
| Stockage fichiers | Cloudflare R2 |
| GPU IA images | Runpod (FLUX.1-dev + DreamBooth + ControlNet) |
| Audio | ElevenLabs |
| Chatbot | Claude API (Anthropic) |
| VPS | Hetzner |

---

## Tiers d'abonnement

| Tier | Prix | Accès |
|---|---|---|
| Gratuit | 0€ | Chapitres 1-3, 3 messages chatbot (lifetime) |
| Lecteur | 9€/mois | Tous chapitres, vote narratif |
| Intime | 19€/mois | + audio offline PWA, chatbot illimité, making-of |
| Collector | 39€/mois | + chat vocal IA, images IA, chapitres bonus, dédicace audio |

Tags Ghost : `free-preview`, `lecteur`, `intime`, `collector`, `collector-only`

---

## Architecture repo

```
inkgate/                        ← fork TryGhost/Ghost, branch platform-custom
├── platform/                   ← tout le custom ici (isolé de Ghost core)
│   ├── config.js               ← config centrale unique
│   ├── payments/
│   ├── downloads/
│   ├── email-capture/
│   ├── ads/
│   ├── audio/
│   ├── chatbot/
│   ├── purchases/
│   ├── affiliates/
│   ├── voice-chat/
│   ├── image-gen/
│   └── notifications/
├── ghost/core/                 ← Ghost core (upstream, modifications minimales)
│   └── core/server/web/api/routes/platform.js
├── content/themes/
│   └── theme-custom/           ← thème from scratch, mobile first
└── scripts/
    └── generate_video.py       ← CLI FFmpeg MP3+image → MP4
```

**Règle** : Ghost core modifié le moins possible. Routes + hooks Ghost = points d'entrée vers `platform/`.

---

## Config centrale — `platform/config.js`

```js
{
  ads: {
    enabled: false              // false au lancement, true → ExoClick/JuicyAds
  },
  payment: {
    provider: 'stripe'          // 'stripe' | 'mollie' — un seul actif à la fois
  },
  chatbot: {
    quotas: {
      free: 3,                  // lifetime
      lecteur: 0,               // pas d'accès
      intime: -1,               // illimité
      collector: -1             // illimité
    }
  },
  downloads: {
    urlTtl: 86400               // secondes — URLs signées ebooks
  },
  audio: {
    urlTtl: 7200                // secondes — URLs signées MP3
  }
}
```

---

## Ordre d'exécution

```
Phase 1 (critique) :  1 → 2 → 3 → 4      séquentiel, chacun débloque le suivant
Phase 2 (haute)    :  5, 6, 7 en parallèle après Phase 1 ; 8 dépend de 7
Phase 3 (moyenne)  :  9, 10 indépendants
Phase 4 (collector):  11, 12, 13 après core stable
```

---

## Phase 1 — Critique

### 1. Abstraction paiement Stripe/Mollie

**Objectif** : si Stripe ferme le compte, basculer sur Mollie via `config.payment.provider` sans refactoring.

**Fichiers** :
```
platform/payments/
├── index.js                    ← factory : lit config, retourne provider actif
├── base.js                     ← interface abstraite
├── providers/
│   ├── stripe.js
│   └── mollie.js
└── webhooks/
    ├── stripe-handler.js
    └── mollie-handler.js
ghost/core/core/server/web/api/routes/platform.js   ← route POST /platform/webhooks/payment
```

**Dépendances** : `stripe@^14`, `@mollie/api-client@^3`

**Interface obligatoire (base.js)** :
- `createSubscription(tier, member)`
- `cancelSubscription(subscriptionId)`
- `createOneTimePayment(product, amount, metadata)`
- `verifyWebhook(req)` → payload vérifié ou exception
- `getSubscriptionStatus(id)`

**Tests** :
- [ ] Basculer `provider = 'mollie'` → même interface fonctionnelle
- [ ] Webhook Stripe simulé (Stripe CLI) → handler appelé
- [ ] Webhook signature invalide → rejeté 400
- [ ] Webhook Mollie simulé → même pattern handler
- [ ] Idempotence : double webhook → pas de double traitement

---

### 2. Achats one-shot + webhooks Bookvault/Printful

**Dépend de** : #1

**Fichiers** :
```
platform/purchases/
├── index.js                    ← crée session checkout, retourne URL
├── products.js                 ← catalogue : ebook, livre signé, goodies
└── fulfillment/
    ├── index.js                ← router selon product.type
    ├── bookvault.js            ← appel API Bookvault après paiement confirmé
    ├── printful.js             ← appel API Printful après paiement confirmé
    └── digital.js              ← déclenche génération URL signée (→ downloads)
ghost/core/core/server/web/api/routes/platform.js   ← GET /platform/shop, POST /platform/purchase
```

**Dépendances** : `axios@^1`

**Tests** :
- [ ] POST `/platform/purchase` ebook → URL checkout retournée
- [ ] Webhook paiement ebook → `digital.js` appelé → URL signée générée (mock R2)
- [ ] Webhook paiement livre → `bookvault.js` appelé → payload correct (mock API)
- [ ] Webhook paiement goodies → `printful.js` appelé → payload correct (mock API)
- [ ] Double webhook (retry Stripe) → idempotent, commande pas créée deux fois

---

### 3. URLs signées R2 + watermark PDF

**Dépend de** : #2 (appelé par `fulfillment/digital.js`)

**Fichiers** :
```
platform/downloads/
├── index.js                    ← orchestre watermark + signature URL
├── r2-signer.js                ← S3 presigned URL via @aws-sdk, TTL depuis config
├── watermark.js                ← spawn Python subprocess
└── scripts/
    └── watermark.py            ← Pillow : PDF + email acheteur → PDF watermarké
```

**Flux** :
```
paiement confirmé
  → watermark.apply(pdf, memberEmail)
  → upload copie watermarquée en R2 sous clé unique
  → r2-signer.sign(uniqueKey, ttl=86400)
  → URL envoyée par Mailgun + stockée en DB
```

**Dépendances** : `@aws-sdk/client-s3@^3`, `@aws-sdk/s3-request-presigner@^3` | Python : `Pillow`, `pypdf`

**Tests** :
- [ ] URL signée expire après 24h (tester avec TTL court)
- [ ] URL après expiry → 403
- [ ] PDF contient watermark avec bon email acheteur
- [ ] Deux acheteurs → deux objets R2 distincts (pas de collision clé)
- [ ] Upload R2 échoue → pas d'email envoyé

---

### 4. Formulaire capture email inline

**Fichiers** :
```
platform/email-capture/
├── index.js                    ← endpoint : crée membre Ghost tier free, trigger MailerLite
└── mailerlite.js               ← API MailerLite : add subscriber + déclenche séquence welcome
content/themes/theme-custom/
├── partials/email-capture.hbs  ← affiché bas des posts tag free-preview, visiteurs non-membres
└── assets/js/email-capture.js  ← fetch POST + feedback UI
```

**Condition d'affichage** : post a tag `free-preview` ET visiteur non-membre.

**Dépendances** : MailerLite API v2 (REST, pas de SDK)

**Tests** :
- [ ] Submit email valide → membre Ghost créé tier `free` + subscriber MailerLite créé
- [ ] Email déjà existant → message "déjà inscrit", pas de doublon
- [ ] Formulaire absent sur posts sans tag `free-preview`
- [ ] Formulaire absent si visiteur déjà connecté
- [ ] Séquence welcome MailerLite déclenchée (vérifier dashboard)

---

## Phase 2 — Haute

### 5. Système pub 4 emplacements

**Fichiers** :
```
platform/ads/
├── index.js                    ← middleware, lit ads.enabled
└── cta-fallbacks.js            ← CTA maison par slot
content/themes/theme-custom/partials/ads/
├── sidebar.hbs                 ← 300x250
├── in-chapter.hbs              ← natif entre chapitres
├── footer.hbs                  ← 728x90
└── exit-intent.hbs             ← popup exit intent
```

**Règle** : `ads.enabled=false` → CTA maison. `ads.enabled=true` → ExoClick/JuicyAds. Zéro refactoring pour basculer.

**Tests** :
- [ ] `ads.enabled=false` → tous emplacements affichent CTA maison
- [ ] `ads.enabled=true` → emplacements affichent tags réseau pub
- [ ] Aucun JS pub chargé quand `ads.enabled=false`

---

### 6. Page /ecoute — player HTML5 + PWA offline

**Dépend de** : #3 (r2-signer partagé)

**Fichiers** :
```
platform/audio/
└── index.js                    ← génère URLs signées MP3 R2 (TTL 2h), vérifie tier
content/themes/theme-custom/
├── ecoute.hbs                  ← accès intime + collector uniquement
├── assets/js/audio-player.js   ← player HTML5 natif, tracklist, progress
├── assets/js/sw.js             ← Service Worker : cache MP3 offline
└── manifest.json               ← PWA manifest
```

**Tests** :
- [ ] Membre `intime` → URLs MP3 signées retournées, player fonctionnel
- [ ] Membre `lecteur` → 403 avec CTA upgrade
- [ ] Visiteur non-membre → redirect inscription
- [ ] URL MP3 expirée → re-fetch automatique depuis player
- [ ] Service Worker installé → track mise en cache → lecture offline confirmée
- [ ] Mobile Chrome + Safari : player fonctionnel, PWA installable

---

### 7. Chatbot texte Claude API

**Fichiers** :
```
platform/chatbot/
├── index.js                    ← endpoint chat, orchestration quota + Claude
├── claude-client.js            ← @anthropic-ai/sdk, system prompt personnage
├── quota.js                    ← lit/écrit quota par membre
└── system-prompt.txt           ← prompt personnage (fichier texte hors code)
content/themes/theme-custom/
├── partials/chatbot.hbs
└── assets/js/chatbot.js        ← fetch streaming, affichage progressif, gestion quota UI
```

**Quotas** (depuis `platform/config.js`) :
```
free:      3 messages lifetime
lecteur:   0 — pas d'accès
intime:    illimité
collector: illimité
```

**Dépendances** : `@anthropic-ai/sdk@^0.24`

**Tests** :
- [ ] Membre `free` : 3 messages puis blocage avec CTA upgrade
- [ ] Membre `lecteur` : accès refusé
- [ ] Membre `intime` : messages illimités
- [ ] Streaming réponse Claude visible progressivement dans UI
- [ ] System prompt personnage appliqué (ton/style correct)
- [ ] Rate limit Claude API → message d'erreur gracieux

---

### 8. Packs crédits chatbot one-shot

**Dépend de** : #1 (payments), #7 (chatbot quota)

**Produits** (dans `platform/purchases/products.js`) :
```
chatbot-pack-20:    4.99€  → +20 messages
chatbot-pack-50:    9.99€  → +50 messages
chatbot-pack-150:  24.99€  → +150 messages
chatbot-unlimited: 19.99€  → illimité 30j
```

**Fichiers** :
```
platform/chatbot/
└── credits.js                  ← achat pack → crédite quota membre, CTA upgrade Collector si épuisé
```

**Tests** :
- [ ] Achat pack → webhook → quota crédité immédiatement
- [ ] Pack épuisé → CTA upgrade Collector affiché
- [ ] Pack illimité 30j → expiration auto après 30j → retour quota tier

---

## Phase 3 — Moyenne

### 9. Script FFmpeg MP4

**Fichiers** :
```
scripts/
└── generate_video.py           ← CLI autonome
```

**Usage** :
```bash
python generate_video.py --audio file.mp3 --image cover.jpg --outro cta.jpg --output out.mp4 --format 16:9
```

**Logique** : image statique + audio → vidéo principale → dernière image CTA 5s en fin. Output H.264.

**Dépendances** : `ffmpeg` (système), `Pillow`

**Tests** :
- [ ] Output MP4 durée = durée MP3
- [ ] Dernière image CTA présente 5s en fin
- [ ] Formats 16:9 et 1:1 fonctionnels via flag

---

### 10. Affiliation Rewardful

**Fichiers** :
```
platform/affiliates/
├── index.js                    ← middleware tracking, client_reference_id dans Stripe Checkout
└── programs.js                 ← deux programmes distincts
content/themes/theme-custom/
└── partials/rewardful-script.hbs
```

**Note** : attribution gérée nativement par Rewardful ↔ Stripe. Seul le script tracking + `client_reference_id` à coder.

**Tests** :
- [ ] Lien affilié → cookie tracking posé
- [ ] Conversion → commission dans dashboard Rewardful
- [ ] Deux programmes : tracking isolé par programme

---

## Phase 4 — Collector

### 11. Chat vocal bidirectionnel

**Latence cible** : 2-4s

**Fichiers** :
```
platform/voice-chat/
├── index.js                    ← WebSocket endpoint
├── transcriber.js              ← Web Speech API côté client → texte
├── claude-client.js            ← réutilise platform/chatbot/claude-client.js
└── tts.js                      ← ElevenLabs streaming TTS → audio chunks
```

**Optimisation latence** : stream Claude → stream ElevenLabs en parallèle dès premiers tokens.

**Dépendances** : `ws`, ElevenLabs REST streaming

---

### 12. Génération images IA

**Fichiers** :
```
platform/image-gen/
├── index.js                    ← reçoit contexte conversation → génère prompt → appel Runpod
├── prompt-builder.js           ← Claude analyse contexte + personnage → prompt FLUX optimisé
└── runpod-client.js            ← appel Runpod API async → poll résultat → retourne URL image
```

**Stack Runpod** : FLUX.1-dev + DreamBooth fine-tuné sur personnage principal + ControlNet poses — déployé séparément, appelé via REST.

---

### 13. Chapitres bonus Collector-only

**Pas de service custom** — Ghost natif :
- Tag `collector-only` sur posts
- Access control via Ghost membership tier check natif
- Email notification dédiée (template Mailgun distinct de la newsletter)

```
platform/notifications/
└── collector-notifier.js       ← écoute webhook Ghost post.published + tag collector-only → Mailgun
```

---

## Setup local (dev)

### Prérequis

```bash
node ≥ 20 | yarn | python3 | ffmpeg
```

### Services simulés

| Service réel | Local |
|---|---|
| Cloudflare R2 | MinIO Docker (compatible S3 API) |
| Stripe | Stripe CLI `stripe listen --forward-to localhost:2368/...` |
| Mollie | Mode test (API key test disponible) |
| Mailgun | Mailpit Docker (SMTP :1025, UI :8025) |
| MailerLite | Ngrok tunnel → webhook MailerLite |
| Runpod | Mock response en Phase 4 |

```yaml
# docker-compose.dev.yml
services:
  minio:
    image: minio/minio
    ports: ["9000:9000", "9001:9001"]
    environment:
      MINIO_ROOT_USER: dev
      MINIO_ROOT_PASSWORD: devpassword
    command: server /data --console-address ":9001"

  mailpit:
    image: axllent/mailpit
    ports: ["1025:1025", "8025:8025"]
```

### Checklist avant Phase 1

- [ ] `yarn dev` → Ghost sur :2368 sans erreur
- [ ] MinIO accessible :9001, bucket `platform-files` créé
- [ ] Mailpit accessible :8025
- [ ] `stripe listen` actif, `whsec_...` copié dans `.env.local`
- [ ] `platform/config.js` skeleton créé
- [ ] Branch `platform-custom` créée sur fork GitHub

---

## Phase 5 — Thème

### 14. Thème custom from scratch

**Fichiers** :
```
content/themes/theme-custom/
├── index.hbs               ← liste articles
├── post.hbs                ← page article/chapitre
├── page.hbs                ← pages statiques
├── tag.hbs                 ← archives par tag
├── ecoute.hbs              ← page audio (réutilise Phase 2)
├── error.hbs               ← page erreur
├── partials/
│   ├── header.hbs
│   ├── footer.hbs
│   ├── email-capture.hbs   ← réutilise Phase 1
│   ├── chatbot.hbs         ← réutilise Phase 2
│   ├── paywall.hbs         ← CTA upgrade selon tier
│   └── ads/                ← réutilise Phase 2
│       ├── sidebar.hbs
│       ├── in-chapter.hbs
│       ├── footer.hbs
│       └── exit-intent.hbs
├── assets/
│   ├── css/
│   │   └── main.css        ← mobile first
│   └── js/
│       ├── email-capture.js  ← réutilise Phase 1
│       ├── chatbot.js        ← réutilise Phase 2
│       ├── audio-player.js   ← réutilise Phase 2
│       └── sw.js             ← Service Worker PWA (réutilise Phase 2)
├── package.json
└── manifest.json           ← PWA manifest

```

**Règles** :
- Mobile first, CSS vanilla ou Tailwind
- Access control via helpers Ghost natifs (`{{#has tier="..."}}`  )
- Tags Ghost : `free-preview`, `lecteur`, `intime`, `collector`, `collector-only`
- Activer via Ghost Admin → Design

---

## État d'avancement

| # | Feature | Statut |
|---|---|---|
| 1 | Abstraction paiement Stripe/Mollie | ⬜ À faire |
| 2 | Achats one-shot + webhooks Bookvault/Printful | ⬜ À faire |
| 3 | URLs signées R2 + watermark PDF | ⬜ À faire |
| 4 | Formulaire capture email inline | ⬜ À faire |
| 5 | Système pub 4 emplacements | ⬜ À faire |
| 6 | Page /ecoute — player HTML5 + PWA | ⬜ À faire |
| 7 | Chatbot texte Claude API | ⬜ À faire |
| 8 | Packs crédits chatbot | ⬜ À faire |
| 9 | Script FFmpeg MP4 | ⬜ À faire |
| 10 | Affiliation Rewardful | ⬜ À faire |
| 11 | Chat vocal bidirectionnel | ⬜ À faire |
| 12 | Génération images IA | ⬜ À faire |
| 13 | Chapitres bonus Collector-only | ⬜ À faire |
| 14 | Thème custom from scratch | ⬜ À faire (Phase 5 — dernier) |
