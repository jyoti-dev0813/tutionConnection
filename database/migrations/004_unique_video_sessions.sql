DELETE FROM video_sessions a
USING video_sessions b
WHERE a.class_schedule_id = b.class_schedule_id
  AND a.created_at > b.created_at;

DELETE FROM video_sessions a
USING video_sessions b
WHERE a.class_schedule_id = b.class_schedule_id
  AND a.id > b.id;

ALTER TABLE video_sessions
  DROP CONSTRAINT IF EXISTS video_sessions_class_schedule_id_key;

ALTER TABLE video_sessions
  ADD CONSTRAINT video_sessions_class_schedule_id_key UNIQUE (class_schedule_id);
