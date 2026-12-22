-- AlterTable
ALTER TABLE "agent_runs" ADD COLUMN     "leaseExpiresAt" TIMESTAMP(3),
ADD COLUMN     "leaseOwner" TEXT;

-- CreateIndex
CREATE INDEX "agent_runs_status_leaseExpiresAt_idx" ON "agent_runs"("status", "leaseExpiresAt");
