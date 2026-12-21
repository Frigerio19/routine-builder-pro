WITH ordered_program_items AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY block_id
      ORDER BY group_start_order, group_kind, order_index, id
    ) - 1 AS new_order_index
  FROM (
    SELECT
      pi.id,
      pi.block_id,
      pi.order_index,
      CASE
        WHEN pi.superset_group_id IS NOT NULL THEN MIN(pi.order_index) OVER (PARTITION BY pi.block_id, pi.superset_group_id)
        ELSE pi.order_index
      END AS group_start_order,
      CASE WHEN pi.superset_group_id IS NOT NULL THEN 0 ELSE 1 END AS group_kind
    FROM public.program_items pi
  ) ranked
), updated_program_items AS (
  UPDATE public.program_items pi
  SET order_index = opi.new_order_index
  FROM ordered_program_items opi
  WHERE pi.id = opi.id
    AND pi.order_index IS DISTINCT FROM opi.new_order_index
  RETURNING pi.id
), ordered_template_items AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY block_id
      ORDER BY group_start_order, group_kind, order_index, id
    ) - 1 AS new_order_index
  FROM (
    SELECT
      ti.id,
      ti.block_id,
      ti.order_index,
      CASE
        WHEN ti.superset_group_id IS NOT NULL THEN MIN(ti.order_index) OVER (PARTITION BY ti.block_id, ti.superset_group_id)
        ELSE ti.order_index
      END AS group_start_order,
      CASE WHEN ti.superset_group_id IS NOT NULL THEN 0 ELSE 1 END AS group_kind
    FROM public.template_items ti
  ) ranked
)
UPDATE public.template_items ti
SET order_index = oti.new_order_index
FROM ordered_template_items oti
WHERE ti.id = oti.id
  AND ti.order_index IS DISTINCT FROM oti.new_order_index;