ALTER TABLE "AdmissionIntakeLink"
  ADD COLUMN "formFields" JSONB NOT NULL DEFAULT '{"name":"required","phone":"required","preference":"optional"}',
  ADD CONSTRAINT "AdmissionIntakeLink_formFields_check" CHECK (
    jsonb_typeof("formFields") = 'object'
    AND "formFields" ?& ARRAY['name','phone','preference']
    AND ("formFields" - ARRAY['name','phone','preference']) = '{}'::jsonb
    AND COALESCE("formFields"->>'name' IN ('required','optional','desk'), false)
    AND COALESCE("formFields"->>'phone' IN ('required','optional','desk'), false)
    AND COALESCE("formFields"->>'preference' IN ('required','optional','desk'), false)
    AND ('required' IN ("formFields"->>'name',"formFields"->>'phone'))
  );

ALTER TABLE "AdmissionApplication" DROP CONSTRAINT "AdmissionApplication_state",
  ADD CONSTRAINT "AdmissionApplication_state" CHECK (
    ("status" = 'PENDING' AND "studentId" IS NULL AND ("name" IS NOT NULL OR "phone" IS NOT NULL) AND "reviewedAt" IS NULL) OR
    ("status" = 'DECLINED' AND "studentId" IS NULL AND "name" IS NULL AND "phone" IS NULL AND "reviewedAt" IS NOT NULL) OR
    ("status" IN ('NEEDS_SEAT','APPROVED') AND "studentId" IS NOT NULL AND "name" IS NULL AND "phone" IS NULL AND "reviewedAt" IS NOT NULL)
  );
