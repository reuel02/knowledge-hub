-- ==============================================================================
-- Knowledge Hub — 0003_storage_buckets.sql
-- Private storage bucket and object policies for flashcard TTS audio files.
-- Objects are stored at: {user_id}/{flashcard_id}/{hash}.mp3
-- ==============================================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'flashcard-audio',
  'flashcard-audio',
  FALSE,
  10485760, -- 10 MB
  ARRAY['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/webm']
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY flashcard_audio_select_own ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'flashcard-audio'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY flashcard_audio_insert_own ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'flashcard-audio'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY flashcard_audio_update_own ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'flashcard-audio'
    AND (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'flashcard-audio'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY flashcard_audio_delete_own ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'flashcard-audio'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
