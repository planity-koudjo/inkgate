# Scripts platform/

## migrate-and-grant.js — À faire quand ?

### Obligatoire si un fichier a été ajouté dans `platform/migrations/`

```bash
PLATFORM_DB_USER=root PLATFORM_DB_PASSWORD=<root_pw> node platform/scripts/migrate-and-grant.js
```

Ce script fait deux choses :
1. Applique les migrations en attente (`CREATE TABLE`, etc.) — nécessite root
2. Re-grant `SELECT/INSERT/UPDATE/DELETE` à `platform_user` sur toutes les tables `platform_*`

Si aucune migration n'est en attente, il affiche "already up to date" et re-grant quand même (idempotent, sans danger).

### Pas nécessaire si

- Déploiement sans nouveau fichier dans `platform/migrations/` → le process app (`platform_user`) tourne déjà avec les bons droits
- Changement uniquement dans `platform/src/` → aucune action DB requise

---

## create-platform-user.sql — À faire une seule fois

```bash
mysql -u root -p ghost_dev < platform/scripts/create-platform-user.sql
```

Crée l'user `platform_user` restreint. À exécuter **une seule fois** lors du premier déploiement, avant de lancer `migrate-and-grant.js`.

Remplacer `<PASSWORD>` dans le fichier par un mot de passe fort, puis injecter la même valeur dans `PLATFORM_DB_PASSWORD`.

---

## migrate.js — Usage avancé

```bash
PLATFORM_DB_USER=root PLATFORM_DB_PASSWORD=<root_pw> node platform/scripts/migrate.js
```

Migrations uniquement, sans re-grant. Utile en dev local où root est utilisé directement.
