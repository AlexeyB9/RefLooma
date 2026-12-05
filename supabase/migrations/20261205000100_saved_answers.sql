BEGIN;

CREATE TABLE public.saved_answers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    question text NOT NULL CHECK (char_length(question) BETWEEN 4 AND 1500),
    answer text NOT NULL CHECK (char_length(answer) BETWEEN 1 AND 12000),
    sources jsonb NOT NULL CHECK (jsonb_typeof(sources) = 'array'),
    mode text NOT NULL CHECK (mode IN ('answer', 'diagnostic')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX saved_answers_owner_created_at ON public.saved_answers (user_id, created_at DESC);
ALTER TABLE public.saved_answers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.saved_answers FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.saved_answers TO authenticated;

CREATE POLICY saved_answers_select_own ON public.saved_answers FOR SELECT TO authenticated
USING ((SELECT auth.uid()) = user_id);

CREATE POLICY saved_answers_insert_own ON public.saved_answers FOR INSERT TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY saved_answers_delete_own ON public.saved_answers FOR DELETE TO authenticated
USING ((SELECT auth.uid()) = user_id);

COMMIT;
