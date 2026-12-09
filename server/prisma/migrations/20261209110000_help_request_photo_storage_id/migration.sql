-- Fișierul pozei încărcate direct pe o cerere de ajutor, ca ștergerea contului să o poată șterge (U1, GDPR)
ALTER TABLE "HelpRequest" ADD COLUMN "photoStorageId" TEXT;
