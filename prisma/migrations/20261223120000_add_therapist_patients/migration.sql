-- Vínculo terapeuta-paciente com consentimento explícito do paciente.
-- Substitui therapists.profile->patientIds, que o próprio terapeuta podia forjar.
CREATE TYPE "PatientLinkStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

CREATE TABLE "therapist_patients" (
    "therapistId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "PatientLinkStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "therapist_patients_pkey" PRIMARY KEY ("therapistId", "userId")
);

CREATE INDEX "therapist_patients_userId_status_idx" ON "therapist_patients"("userId", "status");

ALTER TABLE "therapist_patients" ADD CONSTRAINT "therapist_patients_therapistId_fkey"
    FOREIGN KEY ("therapistId") REFERENCES "therapists"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "therapist_patients" ADD CONSTRAINT "therapist_patients_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Vínculos antigos entram como PENDING: não há como saber quais foram forjados,
-- então o paciente precisa confirmar. O dado original no profile não é apagado.
INSERT INTO "therapist_patients" ("therapistId", "userId")
SELECT DISTINCT t."id", u."id"
FROM "therapists" t
CROSS JOIN LATERAL jsonb_array_elements_text(
    CASE WHEN jsonb_typeof(t."profile"->'patientIds') = 'array'
         THEN t."profile"->'patientIds' ELSE '[]'::jsonb END
) AS p("userId")
JOIN "users" u ON u."id" = p."userId" AND u."role" <> 'ADMIN';
