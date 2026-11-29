CREATE TABLE "teaser_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cabin_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approved_at" timestamp with time zone,
	"declined_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "cabin" ADD COLUMN "teaser_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "teaser_request" ADD CONSTRAINT "teaser_request_cabin_id_cabin_id_fk" FOREIGN KEY ("cabin_id") REFERENCES "public"."cabin"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teaser_request" ADD CONSTRAINT "teaser_request_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "teaser_request_once_idx" ON "teaser_request" USING btree ("cabin_id","user_id");--> statement-breakpoint
CREATE INDEX "teaser_request_user_idx" ON "teaser_request" USING btree ("user_id","created_at");