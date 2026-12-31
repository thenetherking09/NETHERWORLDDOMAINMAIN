-- One-time migration: Remove duplicate Hall of Fame gallery_items
-- Keeps the row with the lowest display_order for each media_asset_id
-- and deletes all others.

DELETE FROM public.gallery_items
WHERE id IN (
  SELECT id FROM (
    SELECT id, media_asset_id, display_order,
      ROW_NUMBER() OVER (PARTITION BY media_asset_id ORDER BY display_order ASC) AS rn
    FROM public.gallery_items
    WHERE corridor_id = 'SECOND_GALLERY_HALL_OF_FAME'
  ) ranked
  WHERE rn > 1
);

-- Re-number display_order sequentially after cleanup
WITH reordered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY display_order ASC) AS new_order
  FROM public.gallery_items
  WHERE corridor_id = 'SECOND_GALLERY_HALL_OF_FAME'
)
UPDATE public.gallery_items gi
SET display_order = r.new_order
FROM reordered r
WHERE gi.id = r.id;
