UPDATE servers SET status = 'shutdown'
WHERE status IN ('offline', 'stopped', 'shutting_down');

UPDATE servers SET status = 'inactive'
WHERE status IN ('unknown', 'suspended', 'decommissioned');

UPDATE servers SET status = 'provisioning'
WHERE status IN ('booting', 'rebooting', 'migrating', 'rebuilding', 'cloning', 'restoring');