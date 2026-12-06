ALTER TABLE "competitions" ADD COLUMN "goal_days" integer;--> statement-breakpoint
ALTER TABLE "competitions" ADD COLUMN "auto_credit" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "competitions" ADD COLUMN "allow_manual" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "competitions" DROP CONSTRAINT "competitions_kind_check";--> statement-breakpoint
ALTER TABLE "competitions" DROP CONSTRAINT "competitions_metric_check";--> statement-breakpoint
ALTER TABLE "competitions" DROP CONSTRAINT "competitions_kind_metric_check";--> statement-breakpoint
ALTER TABLE "competitions" DROP CONSTRAINT "competitions_window_check";--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_kind_check" CHECK ("competitions"."kind" in ('timed', 'race', 'test', 'checkin')) NOT VALID;--> statement-breakpoint
ALTER TABLE "competitions" VALIDATE CONSTRAINT "competitions_kind_check";--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_metric_check" CHECK ("competitions"."metric" in (
        'workout_count', 'distance', 'minutes', 'active_days',
        'max_reps', 'heaviest_single', 'fastest_time', 'checkin_days'
      )) NOT VALID;--> statement-breakpoint
ALTER TABLE "competitions" VALIDATE CONSTRAINT "competitions_metric_check";--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_kind_metric_check" CHECK ((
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
      ) or (
        "competitions"."kind" = 'checkin'
        and "competitions"."metric" = 'checkin_days'
        and "competitions"."target_value" is null
      )) NOT VALID;--> statement-breakpoint
ALTER TABLE "competitions" VALIDATE CONSTRAINT "competitions_kind_metric_check";--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_window_check" CHECK ((
        "competitions"."kind" = 'race'
        and "competitions"."ends_at" is null
      ) or (
        "competitions"."kind" in ('timed', 'test', 'checkin')
        and "competitions"."ends_at" is not null
        and "competitions"."ends_at" > "competitions"."starts_at"
        and "competitions"."ends_at" <= "competitions"."starts_at" + interval '31 days 1 hour'
      )) NOT VALID;--> statement-breakpoint
ALTER TABLE "competitions" VALIDATE CONSTRAINT "competitions_window_check";--> statement-breakpoint
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_goal_days_check" CHECK ((
        case
          when "competitions"."kind" <> 'checkin' then "competitions"."goal_days" is null
          else
            "competitions"."goal_days" is not null
            and "competitions"."goal_days" between 1 and 31
            and "competitions"."ends_at" is not null
            and "competitions"."goal_days" <= (
              (
                (timezone("competitions"."time_zone", "competitions"."ends_at"))::date
                - (timezone("competitions"."time_zone", "competitions"."starts_at"))::date
              ) + 1
            )
        end
      )) NOT VALID;--> statement-breakpoint
ALTER TABLE "competitions" VALIDATE CONSTRAINT "competitions_goal_days_check";--> statement-breakpoint
CREATE TABLE "competition_checkins" (
	"competition_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"group_id" uuid NOT NULL,
	"local_date" date NOT NULL,
	"source" text NOT NULL,
	"workout_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "competition_checkins_competition_id_user_id_local_date_pk" PRIMARY KEY("competition_id","user_id","local_date"),
	CONSTRAINT "competition_checkins_source_check" CHECK ("competition_checkins"."source" in ('manual', 'workout')),
	CONSTRAINT "competition_checkins_workout_id_check" CHECK ("competition_checkins"."source" = 'workout' or "competition_checkins"."workout_id" is null)
);
--> statement-breakpoint
ALTER TABLE "competition_checkins" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "competition_checkins" ADD CONSTRAINT "competition_checkins_competition_id_competitions_id_fk" FOREIGN KEY ("competition_id") REFERENCES "public"."competitions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_checkins" ADD CONSTRAINT "competition_checkins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_checkins" ADD CONSTRAINT "competition_checkins_workout_id_workout_sessions_id_fk" FOREIGN KEY ("workout_id") REFERENCES "public"."workout_sessions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_checkins" ADD CONSTRAINT "competition_checkins_entry_fk" FOREIGN KEY ("competition_id","user_id") REFERENCES "public"."competition_entries"("competition_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competition_checkins" ADD CONSTRAINT "competition_checkins_competition_group_fk" FOREIGN KEY ("competition_id","group_id") REFERENCES "public"."competitions"("id","group_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "competition_checkins_user_id_idx" ON "competition_checkins" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "competition_checkins_competition_date_idx" ON "competition_checkins" USING btree ("competition_id","local_date");--> statement-breakpoint
CREATE INDEX "competition_checkins_workout_id_idx" ON "competition_checkins" USING btree ("workout_id");
