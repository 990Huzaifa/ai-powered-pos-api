SELECT t.code, t.status, t."isActive", c.database
FROM tenants t
LEFT JOIN tenant_db_configs c ON c."tenantId" = t.id;
