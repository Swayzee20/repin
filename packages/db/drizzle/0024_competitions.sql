CREATE TABLE "competition_entries" (
	"competition_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	"joined_at" timestamp with time zone NOT NULL,
	"withdrawn_at" timestamp with time zone,
	"removed_by" uuid,
	"removed_at" timestamp with time zone,
	"final_value" numeric(14, 3),
	"final_rank" integer,
	"reached_at" timestamp with time zone,
	"source_session_id" uuid,
	CONSTRAINT "competition_entries_competition_id_user_id_pk" PRIMARY KEY("competition_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "competition_entries" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "competitions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"created_by" uuid,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"metric" text NOT NULL,
	"sport_filter" text,
	"min_minutes_per_day" integer,
	"target_value" numeric(14, 3),
	"movement_id" uuid,
	"movement_name" text,
	"pr_key" text,
	"display_unit" text,
	"time_zone" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"join_closes_at" timestamp with time zone,
	"credit_closes_at" timestamp with time zone,
	"state" text DEFAULT 'scheduled' NOT NULL,
	"settled_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"approval_status" text DEFAULT 'pending' NOT NULL,
	"requested_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	"decided_by" uuid,
	"source_competition_id" uuid,
	CONSTRAINT "competitions_id_group_id_unique" UNIQUE("id","group_id"),
	CONSTRAINT "competitions_kind_check" CHECK ("competitions"."kind" in ('timed', 'race', 'test')),
	CONSTRAINT "competitions_metric_check" CHECK ("competitions"."metric" in (
        'workout_count', 'distance', 'minutes', 'active_days',
        'max_reps', 'heaviest_single', 'fastest_time'
      )),
	CONSTRAINT "competitions_state_check" CHECK ("competitions"."state" in ('scheduled', 'active', 'settling', 'ended', 'cancelled')),
	CONSTRAINT "competitions_approval_status_check" CHECK ("competitions"."approval_status" in (
        'pending', 'approved', 'declined', 'expired', 'withdrawn'
      )),
	CONSTRAINT "competitions_title_check" CHECK (length(btrim("competitions"."title")) between 1 and 60),
	CONSTRAINT "competitions_time_zone_check" CHECK (length(btrim("competitions"."time_zone")) between 1 and 64),
	CONSTRAINT "competitions_display_unit_check" CHECK ("competitions"."display_unit" is null or "competitions"."display_unit" in ('mi', 'km', 'm', 'lb', 'kg')),
	CONSTRAINT "competitions_kind_metric_check" CHECK ((
        "competitions"."kind" = 'timed'
        and "competitions"."metric" in ('workout_count', 'distance', 'minutes', 'active_days')
        and "competitions"."target_value" is null
      ) or (
        "competitions"."kind" = 'race'
        and "competitions"."metric" in ('distance', 'minutes', 'workout_count')
        and "competitions"."target_value" is not null
        and "competitions"."target_value" > 0
      ) or (
        "competitions"."kind" = 'test'
        and "competitions"."metric" in ('max_reps', 'heaviest_single', 'fastest_time')
        and "competitions"."target_value" is null
      )),
	CONSTRAINT "competitions_sport_filter_check" CHECK ((
        "competitions"."metric" = 'distance'
        and "competitions"."sport_filter" is not null
        and "competitions"."sport_filter" in ('run', 'walk', 'cycling', 'run_walk')
      ) or (
        "competitions"."metric" <> 'distance'
        and (
          "competitions"."sport_filter" is null
          or "competitions"."sport_filter" in (
            'run', 'walk', 'cycling', 'run_walk',
            'strength_training', 'powerlifting', 'hiit',
            'functional_fitness', 'other'
          )
        )
      )),
	CONSTRAINT "competitions_window_check" CHECK ((
        "competitions"."kind" = 'race'
        and "competitions"."ends_at" is null
      ) or (
        "competitions"."kind" in ('timed', 'test')
        and "competitions"."ends_at" is not null
        and "competitions"."ends_at" > "competitions"."starts_at"
        and "competitions"."ends_at" <= "competitions"."starts_at" + interval '31 days 1 hour'
      )),
	CONSTRAINT "competitions_scheduled_until_approved_check" CHECK ("competitions"."approval_status" = 'approved' or "competitions"."state" = 'scheduled'),
	CONSTRAINT "competitions_cancelled_at_check" CHECK ((
        "competitions"."state" = 'cancelled'
        and "competitions"."cancelled_at" is not null
      ) or (
        "competitions"."state" <> 'cancelled'
        and "competitions"."cancelled_at" is null
      )),
	CONSTRAINT "competitions_min_minutes_check" CHECK ((
        "competitions"."min_minutes_per_day" is null
      ) or (
        "competitions"."metric" = 'active_days'
        and "competitions"."min_minutes_per_day" > 0
      ))
);
--> statement-breakpoint
ALTER TABLE "competitions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "competition_entries" ADD CONSTRAINT "competition_entries_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_entries" ADD CONSTRAINT "competition_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_entries" ADD CONSTRAINT "competition_entries_removed_by_users_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_entries" ADD CONSTRAINT "competition_entries_source_session_id_workout_sessions_id_fk" FOREIGN KEY ("source_session_id") REFERENCES "public"."workout_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_entries" ADD CONSTRAINT "competition_entries_competition_group_fk" FOREIGN KEY ("competition_id","group_id") REFERENCES "public"."competitions"("id","group_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_movement_id_movements_id_fk" FOREIGN KEY ("movement_id") REFERENCES "public"."movements"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_source_competition_id_fk" FOREIGN KEY ("source_competition_id") REFERENCES "public"."competitions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "competition_entries_user_id_idx" ON "competition_entries" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "competition_entries_active_idx" ON "competition_entries" USING btree ("competition_id") WHERE "competition_entries"."withdrawn_at" is null and "competition_entries"."removed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "competitions_group_creator_pending_unique" ON "competitions" USING btree ("group_id","created_by") WHERE "competitions"."approval_status" = 'pending';--> statement-breakpoint
CREATE INDEX "competitions_group_state_ends_idx" ON "competitions" USING btree ("group_id","state","ends_at");--> statement-breakpoint
CREATE INDEX "competitions_group_starts_idx" ON "competitions" USING btree ("group_id","starts_at");--> statement-breakpoint
CREATE INDEX "competitions_group_approval_requested_idx" ON "competitions" USING btree ("group_id","approval_status","requested_at");