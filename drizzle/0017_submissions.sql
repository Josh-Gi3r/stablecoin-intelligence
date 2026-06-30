-- 0017_submissions.sql
--
-- Adds two tables that back the public "Add your stablecoin" and "Add your
-- company" CTAs on /stablecoins and /fx-directory. Submissions land here
-- with status='pending' for manual review before being promoted into the
-- live directory.
--
-- Logos are NOT uploaded — the website URL is captured and the existing
-- Logo component resolves a favicon at render time.
--
-- To apply in prod: drizzle-kit migrate, OR psql against the live DB with
-- this file. Idempotent (CREATE TABLE IF NOT EXISTS) so it's safe to re-run.

CREATE TABLE IF NOT EXISTS "stablecoinSubmissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"ticker" text NOT NULL,
	"name" text NOT NULL,
	"website" text NOT NULL,
	"issuer" text,
	"backingType" text,
	"peggedTo" text,
	"chains" text,
	"contractAddresses" text,
	"coingeckoId" text,
	"twitter" text,
	"linkedin" text,
	"telegram" text,
	"description" text,
	"submitterEmail" text,
	"submitterName" text,
	"submitterIp" text,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"reviewNotes" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"reviewedAt" timestamp
);

CREATE TABLE IF NOT EXISTS "companySubmissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"website" text NOT NULL,
	"section" text NOT NULL,
	"category" text,
	"tagline" text,
	"description" text,
	"stage" text,
	"funding" text,
	"chains" text,
	"currencies" text,
	"investors" text,
	"founded" text,
	"twitter" text,
	"linkedin" text,
	"submitterEmail" text,
	"submitterName" text,
	"submitterIp" text,
	"status" varchar(20) DEFAULT 'pending' NOT NULL,
	"reviewNotes" text,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"reviewedAt" timestamp
);
