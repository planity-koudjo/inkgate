# Bookvault API

> Source officielle (à consulter si l'API change) :
> https://api.bookvault.app/v3/docs
> OpenAPI JSON : https://api.bookvault.app/v3/swagger/docs/v3
> Guide setup : https://help.bookvault.app/api-setup

---

## Authentification (appels vers Bookvault)

HTTP Basic Auth — l'API key sert à la fois de username et de password.

```
Authorization: Basic bv_YOUR_API_KEY
```

Générer la clé : portail Bookvault → Apps → "Generate New Key". Affichée une seule fois.

---

## Créer une commande

```
POST https://api.bookvault.app/v3/Order
```

Query param optionnel : `?payMethod=Credit|Upfront|Draft|Saved`

Corps minimal :

```json
{
  "DocRef": "INKGATE-ORDER-001",
  "DispatchRequest": {
    "RequestedService": "Cheapest"
  },
  "Address": {
    "Addressee": "Jane Smith",
    "Address1": "123 Main St",
    "Town": "London",
    "County": "Greater London",
    "Postcode": "SW1A 1AA",
    "Country": {},
    "TelNumber": "+441234567890",
    "Email": "jane@example.com"
  },
  "OrderLines": [
    {
      "LineNumber": 1,
      "ISBN": "9781234567890",
      "Quantity": 1
    }
  ]
}
```

La réponse contient `PodRef` (ID interne Bookvault), `OrderCost`, `Tracking`, `Progress`.

Autres endpoints utiles :
- `GET /Order?PodRef=123` — récupérer une commande
- `DELETE /Order?PodRef=123` — annuler (statut Created ou Acknowledged uniquement)
- `POST /ValidateOrder?type=Full` — valider sans créer
- `POST /Proof` — même signature que POST /Order, crée une épreuve sans déclenchement fulfillment

Cycle de vie du statut :
```
Created → Acknowledged → SentToPrint → Batched → Printed → Dispatched → Invoiced
```

---

## Webhooks sortants (Bookvault → inkgate)

Bookvault POST vers **ton** serveur quand une commande change de statut (principalement au `Dispatched`).

**Configuration** : lors de l'enregistrement de l'app via `POST /App`, fournir `WebHookURL`.

```json
{
  "Type": "WooCommerce",
  "Name": "inkgate",
  "URL": "https://inkgate.fr/",
  "WebHookURL": "https://inkgate.fr/platform/webhooks/fulfillment/bookvault"
}
```

Payload entrant (schéma non publié officiellement) — contient les infos de dispatch + tracking :

```json
{
  "PodRef": 12345,
  "DocRef": "INKGATE-ORDER-001",
  "Status": "Dispatched",
  "Tracking": {
    "TrackingNumber": "JD123456789GB",
    "CombinedURL": "https://track.example.com/JD123456789GB",
    "ServName": "Royal Mail 1st Class",
    "Tracked": true
  }
}
```

**Vérification de signature** : aucune signature HMAC documentée. Sécuriser l'endpoint par URL secrète ou IP allowlist.

---

## Sandbox / Tests

Pas de sandbox dédié. Options :

| Méthode | Usage |
|---|---|
| `POST /Order?payMethod=Draft` ou `Status: "Draft"` | Commande non envoyée à l'impression |
| `POST /ValidateOrder?type=Full` | Valider le payload sans créer |
| `POST /Proof` | Épreuve physique, pas de fulfillment |
| Plans `test_*` | Comptes de test sur la prod (`test_myBookVAULT`, etc.) |

---

## Variables d'environnement nécessaires

```
BOOKVAULT_API_KEY=bv_...
BOOKVAULT_WEBHOOK_URL=https://inkgate.fr/platform/webhooks/fulfillment/bookvault
```
