-- Seed the public support number where the owner has not set one.
INSERT INTO store_settings (id, data)
VALUES (1, json_object('supportPhone', '917021915706'))
ON CONFLICT(id) DO UPDATE SET
  data = json_set(store_settings.data, '$.supportPhone', '917021915706'),
  revision = store_settings.revision + 1
WHERE COALESCE(json_extract(store_settings.data, '$.supportPhone'), '') = '';
