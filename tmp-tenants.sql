SELECT t.id, t.code, t.status, c."dbName", c."dbHost", c."dbUser"
FROM tenants t
LEFT JOIN tenant_db_configs c ON c."tenantId" = t.id;
