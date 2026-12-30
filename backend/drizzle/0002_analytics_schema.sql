CREATE TABLE "app_settings" (
	"id" boolean PRIMARY KEY DEFAULT true NOT NULL,
	"raw_retention_days" integer DEFAULT 90 NOT NULL,
	"visitor_retention_days" integer DEFAULT 90 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_settings_singleton_check" CHECK ("app_settings"."id" = true),
	CONSTRAINT "app_settings_raw_retention_check" CHECK ("app_settings"."raw_retention_days" between 1 and 3650),
	CONSTRAINT "app_settings_visitor_retention_check" CHECK ("app_settings"."visitor_retention_days" between 1 and 3650)
);
--> statement-breakpoint
CREATE TABLE "click_events" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "click_events_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"event_id" uuid NOT NULL,
	"url_id" bigint NOT NULL,
	"clicked_at" timestamp with time zone NOT NULL,
	"country" char(2),
	"browser" varchar(64) NOT NULL,
	"device" text NOT NULL,
	"referrer_host" varchar(255),
	"visitor_hash" "bytea",
	"is_bot" boolean DEFAULT false NOT NULL,
	CONSTRAINT "click_events_event_id_unique" UNIQUE("event_id"),
	CONSTRAINT "click_events_device_check" CHECK ("click_events"."device" in ('desktop', 'mobile', 'tablet', 'other'))
);
--> statement-breakpoint
CREATE TABLE "daily_analytics" (
	"url_id" bigint NOT NULL,
	"date" date NOT NULL,
	"total_clicks" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "daily_analytics_url_id_date_pk" PRIMARY KEY("url_id","date")
);
--> statement-breakpoint
CREATE TABLE "daily_dimension_analytics" (
	"url_id" bigint NOT NULL,
	"date" date NOT NULL,
	"dimension" text NOT NULL,
	"value" varchar(255) NOT NULL,
	"clicks" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "daily_dimension_analytics_url_id_date_dimension_value_pk" PRIMARY KEY("url_id","date","dimension","value"),
	CONSTRAINT "daily_dimension_analytics_dimension_check" CHECK ("daily_dimension_analytics"."dimension" in ('country', 'device', 'browser', 'referrer'))
);
--> statement-breakpoint
CREATE TABLE "daily_visitors" (
	"url_id" bigint NOT NULL,
	"date" date NOT NULL,
	"visitor_hash" "bytea" NOT NULL,
	CONSTRAINT "daily_visitors_url_id_date_visitor_hash_pk" PRIMARY KEY("url_id","date","visitor_hash")
);
--> statement-breakpoint
ALTER TABLE "click_events" ADD CONSTRAINT "click_events_url_id_urls_id_fk" FOREIGN KEY ("url_id") REFERENCES "public"."urls"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_analytics" ADD CONSTRAINT "daily_analytics_url_id_urls_id_fk" FOREIGN KEY ("url_id") REFERENCES "public"."urls"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_dimension_analytics" ADD CONSTRAINT "daily_dimension_analytics_url_id_urls_id_fk" FOREIGN KEY ("url_id") REFERENCES "public"."urls"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_visitors" ADD CONSTRAINT "daily_visitors_url_id_urls_id_fk" FOREIGN KEY ("url_id") REFERENCES "public"."urls"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "click_events_url_clicked_at_idx" ON "click_events" USING btree ("url_id","clicked_at" desc);--> statement-breakpoint
CREATE INDEX "click_events_clicked_at_idx" ON "click_events" USING btree ("clicked_at");--> statement-breakpoint
CREATE INDEX "daily_analytics_date_idx" ON "daily_analytics" USING btree ("date");--> statement-breakpoint
CREATE INDEX "daily_dimension_analytics_dim_date_idx" ON "daily_dimension_analytics" USING btree ("dimension","date");--> statement-breakpoint
CREATE INDEX "daily_visitors_date_hash_idx" ON "daily_visitors" USING btree ("date","visitor_hash");--> statement-breakpoint
INSERT INTO "app_settings" ("id", "raw_retention_days", "visitor_retention_days") VALUES (true, 90, 90) ON CONFLICT ("id") DO NOTHING;