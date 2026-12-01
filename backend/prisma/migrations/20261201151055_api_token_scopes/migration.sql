-- CreateEnum
CREATE TYPE "ApiTokenScope" AS ENUM ('DIARY_READ', 'DIARY_WRITE');

-- AlterTable
ALTER TABLE "ApiToken" ADD COLUMN     "scopes" "ApiTokenScope"[] DEFAULT ARRAY['DIARY_READ']::"ApiTokenScope"[];
