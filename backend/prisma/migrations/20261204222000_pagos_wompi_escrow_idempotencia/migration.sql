-- CreateEnum
CREATE TYPE "EscrowStatus" AS ENUM ('NONE', 'HELD_IN_ESCROW', 'READY_FOR_PAYOUT', 'RELEASED_TO_OWNER', 'REFUNDED_ON_CANCEL', 'FROZEN_INCIDENT');

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "amountInCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "currency" TEXT NOT NULL DEFAULT 'COP',
ADD COLUMN     "escrowStatus" "EscrowStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "externalTransactionId" TEXT,
ADD COLUMN     "failureReason" TEXT,
ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "integritySignature" TEXT,
ADD COLUMN     "ownerNetAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "payoutReference" TEXT,
ADD COLUMN     "platformFeeAmount" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'WOMPI',
ADD COLUMN     "releasedAt" TIMESTAMP(3),
ADD COLUMN     "releasedByUserId" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "method" SET DEFAULT 'PENDING',
ALTER COLUMN "status" SET DEFAULT 'PENDING',
ALTER COLUMN "paidAt" DROP NOT NULL,
ALTER COLUMN "paidAt" DROP DEFAULT;

-- CreateTable
CREATE TABLE "PaymentWebhookEvent" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'WOMPI',
    "eventType" TEXT NOT NULL,
    "reference" TEXT,
    "transactionId" TEXT,
    "status" TEXT,
    "checksum" TEXT NOT NULL,
    "timestamp" INTEGER NOT NULL,
    "rawPayload" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PaymentWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PaymentWebhookEvent_eventId_key" ON "PaymentWebhookEvent"("eventId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_idempotencyKey_key" ON "Payment"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_externalTransactionId_key" ON "Payment"("externalTransactionId");
