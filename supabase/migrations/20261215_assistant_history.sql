-- Historial sincronizado de Index Assistant (threads + mensajes)
-- Retención recomendada: 90 días (limpieza vía purge_old_assistant_history o cron).
-- Borrado manual: delete_assistant_history() elimina físicamente los hilos y mensajes del usuario.

CREATE TABLE IF NOT EXISTS public.assistant_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Nueva conversación',
  created_at_ms bigint NOT NULL,
  updated_at_ms bigint NOT NULL,
  last_modified_ms bigint NOT NULL,
  deleted smallint NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_assistant_threads_user_updated
  ON public.assistant_threads(user_id, updated_at_ms DESC)
  WHERE deleted = 0;

CREATE TABLE IF NOT EXISTS public.assistant_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.assistant_threads(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  references_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  proposal_json jsonb DEFAULT NULL,
  proposal_status text CHECK (proposal_status IN ('pending', 'confirmed', 'discarded')),
  attachment_meta jsonb DEFAULT NULL,
  input_tokens integer DEFAULT NULL,
  output_tokens integer DEFAULT NULL,
  created_at_ms bigint NOT NULL,
  last_modified_ms bigint NOT NULL,
  deleted smallint NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_assistant_messages_thread_created
  ON public.assistant_messages(thread_id, created_at_ms ASC)
  WHERE deleted = 0;

ALTER TABLE public.assistant_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assistant_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own assistant_threads" ON public.assistant_threads;
CREATE POLICY "Users manage own assistant_threads"
  ON public.assistant_threads FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users manage own assistant_messages" ON public.assistant_messages;
CREATE POLICY "Users manage own assistant_messages"
  ON public.assistant_messages FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Borrado físico real del historial del usuario autenticado (Ajuste 5)
CREATE OR REPLACE FUNCTION public.delete_assistant_history()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  DELETE FROM public.assistant_messages WHERE user_id = auth.uid();
  DELETE FROM public.assistant_threads WHERE user_id = auth.uid();
END;
$$;

REVOKE ALL ON FUNCTION public.delete_assistant_history() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_assistant_history() TO authenticated;

-- Purga de retención (90 días) y filas marcadas deleted = 1
CREATE OR REPLACE FUNCTION public.purge_old_assistant_history()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cutoff_ms bigint := (EXTRACT(EPOCH FROM now()) * 1000)::bigint - (90::bigint * 86400 * 1000);
  removed_count integer := 0;
BEGIN
  DELETE FROM public.assistant_threads
  WHERE deleted = 1 OR updated_at_ms < cutoff_ms;
  GET DIAGNOSTICS removed_count = ROW_COUNT;
  RETURN removed_count;
END;
$$;
