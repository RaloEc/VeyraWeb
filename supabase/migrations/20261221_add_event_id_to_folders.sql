-- Add event_id to folders so folders can live inside Smart Notebooks (events)
ALTER TABLE public.folders
  ADD COLUMN IF NOT EXISTS event_id text REFERENCES public.events(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_folders_event_id
  ON public.folders(event_id)
  WHERE event_id IS NOT NULL;
