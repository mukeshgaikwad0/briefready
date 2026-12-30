-- BriefReady Phase 3 & 5 Migration:
-- Adds 'brief_ready' notification type and indexes for idempotent integrations.

ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check,
  ADD CONSTRAINT notifications_type_check
    CHECK (type IN (
      'request_new',
      'assigned',
      'conflict_detected',
      'comment_mention',
      'reply_received',
      'brief_ready',
      'member_joined'
    ));

-- Ensure webhook_events lookup by integration and status is fast
CREATE INDEX IF NOT EXISTS webhook_events_integration_status_idx
  ON public.webhook_events (integration_id, processing_status, received_at DESC);

-- Prevent duplicate active integrations of the same provider per org if desired later
CREATE INDEX IF NOT EXISTS integrations_org_provider_idx
  ON public.integrations (organization_id, provider, status);
