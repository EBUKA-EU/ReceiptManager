-- Migration: Add AI validation fields to receipts table
-- Issue #87: Add Receipt Validation Fields to Database
-- Extends receipts with validation_status, validation_reason, validated_at, and ai_extracted_data.
-- Existing receipts are defaulted to 'pending' status and are otherwise unaffected.

ALTER TABLE public.receipts
  ADD COLUMN IF NOT EXISTS validation_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (validation_status IN ('pending', 'valid', 'invalid')),
  ADD COLUMN IF NOT EXISTS validation_reason TEXT,
  ADD COLUMN IF NOT EXISTS validated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ai_extracted_data JSONB DEFAULT '{}'::jsonb;

-- Index for filtering receipts by validation status (e.g. admin moderation views)
CREATE INDEX IF NOT EXISTS idx_receipts_validation_status
  ON public.receipts (validation_status);

COMMENT ON COLUMN public.receipts.validation_status IS
  'AI validation result: pending (not yet validated), valid (confirmed receipt), invalid (rejected file)';

COMMENT ON COLUMN public.receipts.validation_reason IS
  'Human-readable explanation from AI when validation_status is invalid';

COMMENT ON COLUMN public.receipts.validated_at IS
  'Timestamp when AI validation was last performed on this receipt';

COMMENT ON COLUMN public.receipts.ai_extracted_data IS
  'Structured JSON of AI-extracted fields: merchant_name, amount, date, currency, etc.';
