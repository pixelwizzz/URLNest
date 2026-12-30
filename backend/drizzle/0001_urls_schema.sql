CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE SEQUENCE "public"."urls_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 100000 CACHE 1;--> statement-breakpoint
CREATE TABLE "urls" (
	"id" bigint PRIMARY KEY DEFAULT nextval('urls_id_seq') NOT NULL,
	"short_code" varchar(32) NOT NULL,
	"original_url" text NOT NULL,
	"user_id" bigint NOT NULL,
	"is_custom" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "urls_short_code_unique" UNIQUE("short_code"),
	CONSTRAINT "urls_original_url_length_check" CHECK (char_length("urls"."original_url") <= 2048)
);
--> statement-breakpoint
ALTER TABLE "urls" ADD CONSTRAINT "urls_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "urls_active_created_idx" ON "urls" USING btree ("created_at" desc,"id" desc) WHERE "urls"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "urls_short_code_trgm_idx" ON "urls" USING gin ("short_code" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "urls_original_url_trgm_idx" ON "urls" USING gin ("original_url" gin_trgm_ops);