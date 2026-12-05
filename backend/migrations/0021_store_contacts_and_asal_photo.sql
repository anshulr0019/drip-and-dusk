-- The owner uses one number for calls and WhatsApp and supplied this Instagram profile.
INSERT INTO store_settings (id, data)
VALUES (1, json_object(
  'supportPhone', '917021915706',
  'whatsapp', '917021915706',
  'instagramUrl', 'https://www.instagram.com/drip_and_dusk/'
))
ON CONFLICT(id) DO UPDATE SET
  data = json_patch(store_settings.data, excluded.data),
  revision = store_settings.revision + 1
WHERE json_extract(store_settings.data, '$.supportPhone') IS NOT '917021915706'
   OR json_extract(store_settings.data, '$.whatsapp') IS NOT '917021915706'
   OR json_extract(store_settings.data, '$.instagramUrl') IS NOT 'https://www.instagram.com/drip_and_dusk/';

-- Fill the placeholder while preserving any owner photo, pricing, and inventory.
UPDATE products
SET data = json_set(data, '$.image', 'assets/nov-329.webp', '$.imageScale', 0.855, '$.photoPending', json('false')),
    revision = revision + 1
WHERE id = 'lattafa-asal-al-teeb-man-bottle-100ml'
  AND json_extract(data, '$.image') = 'assets/community-photo-pending.webp';
