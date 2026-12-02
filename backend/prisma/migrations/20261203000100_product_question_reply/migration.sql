BEGIN;
ALTER TABLE "lead_responses" DROP CONSTRAINT "lead_responses_classification_check";
ALTER TABLE "lead_responses" ADD CONSTRAINT "lead_responses_classification_check"
CHECK ("classification" IN ('interested', 'not_interested', 'product_question', 'follow_up_required', 'unsubscribe', 'review_needed'));
COMMIT;
