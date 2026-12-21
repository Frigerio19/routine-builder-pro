
-- workout_programs: la consulta hot-path es WHERE client_id = ? AND user_id = ? AND is_latest = true
CREATE INDEX IF NOT EXISTS idx_workout_programs_client_latest
  ON public.workout_programs (client_id, user_id)
  WHERE is_latest = true;

-- También necesario para listar todas las versiones por cliente
CREATE INDEX IF NOT EXISTS idx_workout_programs_user_client
  ON public.workout_programs (user_id, client_id, updated_at DESC);

-- program_blocks: se filtran por program_id y se ordenan por order_index
CREATE INDEX IF NOT EXISTS idx_program_blocks_program
  ON public.program_blocks (program_id, order_index);

-- program_items: idem, por block_id
CREATE INDEX IF NOT EXISTS idx_program_items_block
  ON public.program_items (block_id, order_index);

-- template_blocks / template_items: mismo patrón
CREATE INDEX IF NOT EXISTS idx_template_blocks_template
  ON public.template_blocks (template_id, order_index);

CREATE INDEX IF NOT EXISTS idx_template_items_block
  ON public.template_items (block_id, order_index);

-- workout_sessions: sin índices salvo el PK. Cubre semana actual + calendario
CREATE INDEX IF NOT EXISTS idx_workout_sessions_program_client_week
  ON public.workout_sessions (program_id, user_id, client_id, week_number);

CREATE INDEX IF NOT EXISTS idx_workout_sessions_program_completed
  ON public.workout_sessions (program_id, user_id, client_id, completed_at DESC);

-- exercise_set_logs: cubre get_set_logs_by_token y get_exercise_history_by_token
CREATE INDEX IF NOT EXISTS idx_set_logs_user_client_item_date
  ON public.exercise_set_logs (user_id, client_id, item_id, logged_at DESC);

-- exercises: biblioteca por coach + filtro de estado
CREATE INDEX IF NOT EXISTS idx_exercises_user_status
  ON public.exercises (user_id, status);

-- clients: listado del coach
CREATE INDEX IF NOT EXISTS idx_clients_user_status
  ON public.clients (user_id, status);

-- workout_templates: listado del coach
CREATE INDEX IF NOT EXISTS idx_workout_templates_user
  ON public.workout_templates (user_id, updated_at DESC);

-- ANALYZE para que el planner conozca los nuevos índices
ANALYZE public.workout_programs;
ANALYZE public.program_blocks;
ANALYZE public.program_items;
ANALYZE public.template_blocks;
ANALYZE public.template_items;
ANALYZE public.workout_sessions;
ANALYZE public.exercise_set_logs;
ANALYZE public.exercises;
ANALYZE public.clients;
ANALYZE public.workout_templates;
