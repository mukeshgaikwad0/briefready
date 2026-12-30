-- Adds 'brief_ready' status to public.requests to support the Unified Requests Inbox filter.
ALTER TABLE public.requests
  DROP CONSTRAINT IF EXISTS requests_status_check,
  ADD CONSTRAINT requests_status_check
    CHECK (status IN (
      'new',
      'analyzing',
      'needs_review',
      'awaiting_client',
      'brief_ready',
      'conflict',
      'approved',
      'converted',
      'archived'
    ));
