-- DropForeignKey
ALTER TABLE "ChallengeWinner" DROP CONSTRAINT "ChallengeWinner_cookLogId_fkey";

-- AddForeignKey
ALTER TABLE "ChallengeWinner" ADD CONSTRAINT "ChallengeWinner_cookLogId_fkey" FOREIGN KEY ("cookLogId") REFERENCES "CookLog"("id") ON DELETE CASCADE ON UPDATE CASCADE;
