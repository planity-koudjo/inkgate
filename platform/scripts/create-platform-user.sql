-- Create a restricted MySQL user for the platform/ application.
-- Run once as root before first deploy, or after any new migration adds a platform_* table.
--
-- Replace <PASSWORD> with a strong random value and set PLATFORM_DB_PASSWORD accordingly.
-- Replace ghost_dev with PLATFORM_DB_NAME if different in your environment.
--
-- Usage:
--   mysql -u root -p ghost_dev < platform/scripts/create-platform-user.sql

CREATE USER IF NOT EXISTS 'platform_user'@'%' IDENTIFIED BY '<PASSWORD>';

GRANT SELECT, INSERT, UPDATE, DELETE
    ON ghost_dev.platform_member_pseudos
    TO 'platform_user'@'%';

GRANT SELECT, INSERT, UPDATE, DELETE
    ON ghost_dev.platform_webhook_dedup
    TO 'platform_user'@'%';

GRANT SELECT, INSERT, UPDATE, DELETE
    ON ghost_dev.platform_orders
    TO 'platform_user'@'%';

FLUSH PRIVILEGES;

-- Migrations (scripts/migrate.js) still require root — run them separately:
--   PLATFORM_DB_USER=root PLATFORM_DB_PASSWORD=<root_pw> node platform/scripts/migrate.js
