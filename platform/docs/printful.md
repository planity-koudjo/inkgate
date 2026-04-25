# Printful API

> Source officielle (à consulter si l'API change) :
> v1 (stable) : https://developers.printful.com/docs/
> v2 (beta) : https://developers.printful.com/docs/v2-beta/
> Tokens : https://developers.printful.com/tokens
> Simulateur webhook : https://www.printful.com/api/webhook-simulator

---

## Authentification

```
Authorization: Bearer {private_token}
```

Pour les appels multi-stores, ajouter :
```
X-PF-Store-Id: {store_id}
```

Token généré sur https://developers.printful.com/tokens — choisir les scopes `orders` et `webhooks`. Affiché une seule fois.

---

## Créer une commande

### v1

```
POST https://api.printful.com/orders
```

```json
{
  "external_id": "INKGATE-ORDER-001",
  "recipient": {
    "name": "Jane Smith",
    "address1": "123 Main St",
    "city": "Paris",
    "country_code": "FR",
    "zip": "75001",
    "email": "jane@example.com"
  },
  "items": [
    {
      "variant_id": 1234,
      "quantity": 1,
      "retail_price": "19.99",
      "files": [
        { "url": "https://cdn.inkgate.fr/prints/poster_1.jpg" }
      ]
    }
  ]
}
```

Commande créée en **draft** par défaut. Confirmer avec :
```
POST https://api.printful.com/orders/{id}/confirm
```

### v2

```
POST https://api.printful.com/v2/orders
```

Différences v2 : `order_items` (au lieu de `items`), `catalog_variant_id` + `source: "catalog"`.

Confirmer : `POST https://api.printful.com/v2/orders/{order_id}/confirm`

---

## Webhooks (Printful → inkgate)

### Configuration

```
POST https://api.printful.com/webhooks
```

```json
{
  "url": "https://inkgate.fr/platform/webhooks/fulfillment/printful",
  "types": ["package_shipped", "order_failed", "order_canceled"]
}
```

### Événements v1

| Event | Déclencheur |
|---|---|
| `package_shipped` | Colis expédié, tracking disponible |
| `package_returned` | Colis retourné |
| `order_created` | Commande créée |
| `order_updated` | Commande modifiée |
| `order_failed` | Échec fulfillment |
| `order_canceled` | Commande annulée |
| `order_put_hold` | Commande en attente |
| `order_remove_hold` | Attente levée |
| `order_refunded` | Remboursement |
| `stock_updated` | Stock modifié |

### Événements v2 (noms renommés)

`package_shipped` → `shipment_sent` | `package_returned` → `shipment_returned` | + `shipment_delivered`, `catalog_price_changed`, `mockup_task_finished`

### Structure du payload entrant

```json
{
  "type": "package_shipped",
  "store": 12345,
  "created": 1714000000,
  "retries": 0,
  "data": {
    "shipment": {
      "id": 1,
      "carrier": "USPS",
      "service": "Priority Mail",
      "tracking_number": "9400111899220024216916",
      "tracking_url": "https://tools.usps.com/go/TrackConfirmAction?tLabels=...",
      "created": 1714000000,
      "ship_date": "2026-04-25",
      "shipped_at": 1714000000,
      "reshipment": false,
      "items": [
        { "item_id": 1, "quantity": 1 }
      ]
    },
    "order": {
      "id": 99999,
      "external_id": "INKGATE-ORDER-001",
      "status": "fulfilled"
    }
  }
}
```

Printful **retry** automatiquement si réponse non-200 : intervalles 1, 4, 16, 64, 256, 1024 minutes.

### Vérification de signature

**v1** : pas de signature HMAC documentée. Sécuriser par URL secrète.

**v2** : signing annoncé ("request signing") mais en beta — header exact non publié. Contacter devsupport@printful.com pour les détails.

---

## Sandbox / Tests

Pas de sandbox séparé (`sandbox.api.printful.com` n'existe pas).

| Méthode | Usage |
|---|---|
| Webhook simulator | https://www.printful.com/api/webhook-simulator — envoie un payload sample vers ton URL |
| Draft orders | Créer une commande sans confirmer → pas de facturation |
| Store dédié | Créer un "Manual Order / API Store" isolé dans le compte Printful |

---

## Variables d'environnement nécessaires

```
PRINTFUL_API_KEY=...
PRINTFUL_STORE_ID=...
PRINTFUL_WEBHOOK_SECRET=...   # v2 uniquement, quand disponible
```
