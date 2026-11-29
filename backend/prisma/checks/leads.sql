-- Run after db:migrate. All check records are rolled back.
BEGIN;

DO $$
DECLARE
  test_email text := gen_random_uuid()::text || '@example.test';
  test_company_id uuid := gen_random_uuid();
BEGIN
  INSERT INTO companies (id, domain, provider)
  VALUES (test_company_id, test_company_id::text || '.example.test', 'synthetic');

  -- API records may have an email without a contact name, role, or location.
  INSERT INTO leads (id, email, company_id, provider)
  VALUES (gen_random_uuid(), test_email, test_company_id, 'synthetic');

  BEGIN
    INSERT INTO leads (id, email, provider)
    VALUES (gen_random_uuid(), test_email, 'synthetic');
    RAISE EXCEPTION 'Duplicate email was accepted';
  EXCEPTION
    WHEN unique_violation THEN NULL;
  END;

  BEGIN
    INSERT INTO leads (id, email, provider)
    VALUES (gen_random_uuid(), upper(test_email), 'synthetic');
    RAISE EXCEPTION 'Unnormalized email was accepted';
  EXCEPTION
    WHEN check_violation THEN NULL;
  END;

  RAISE NOTICE 'Lead checks passed: company relation, partial contact, duplicate rejection, normalized email.';
END $$;

ROLLBACK;
