-- Keep the database constraint aligned with the ten-contact Domain Search batch.
-- Existing rows remain valid; no contact records or usage counters are removed.
ALTER TABLE "contact_searches"
  DROP CONSTRAINT "contact_searches_request_limit_check";

ALTER TABLE "contact_searches"
  ADD CONSTRAINT "contact_searches_request_limit_check"
  CHECK ("request_limit" BETWEEN 1 AND 10);
