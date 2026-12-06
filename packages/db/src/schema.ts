import {
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export type WorkoutConfig = Record<string, unknown>;

export const workoutDefinitionSourceTypes = [
  "manual",
  "ai_generated",
  "photo_import",
] as const;

export const workoutBlockTypes = [
  "straight_sets",
  "rounds",
  "for_time",
  "amrap",
  "emom",
  "interval",
  "work",
  "rest",
  "freeform",
] as const;

export const workoutSessionMetricTypes = [
  "duration",
  "distance",
  "calories",
  "rounds",
  "score",
  "pace",
  "other",
] as const;

export const runWorkoutSubtypes = ["distance", "tempo", "interval"] as const;
export const workoutFormats = ["amrap", "for_time", "emom", "rounds"] as const;
export const workoutSessionSegmentTypes = ["work", "recovery"] as const;
export const workoutDistanceUnits = ["m", "km", "mi"] as const;

export const communityPostReactionTypes = ["fire", "strong", "clap"] as const;

export const crewNotificationAlertTypes = [
  "crew_workout",
  "crew_comment",
  "crew_reaction",
  "crew_post",
  "mute_all",
] as const;

export const communityPostKinds = ["workout", "general"] as const;

export const generalPublicationPhotoContentTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
] as const;

export const generalPublicationUploadStatuses = [
  "reserved",
  "uploaded",
  "failed",
  "consumed",
  "expired",
] as const;

export const GENERAL_POST_BODY_MAX = 2000;
export const GENERAL_POST_PHOTO_MAX = 6;
export const GENERAL_POST_PHOTO_MAX_BYTES = 10 * 1024 * 1024;
export const GENERAL_POST_CREW_MAX = 10;

export const users = pgTable("users", {
  id: uuid().primaryKey(),
  displayName: text("display_name").notNull(),
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }),
  termsVersion: text("terms_version"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const groupMemberRole = pgEnum("group_member_role", [
  "owner",
  "member",
]);

export const groups = pgTable(
  "groups",
  {
    id: uuid().defaultRandom().primaryKey(),
    name: text().notNull(),
    inviteCode: text("invite_code").notNull().unique(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    photoPath: text("photo_path"),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("groups_owner_id_idx").on(table.ownerId)],
);

export const groupMembers = pgTable(
  "group_members",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: groupMemberRole().notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    leftAt: timestamp("left_at", { withTimezone: true }),
    contentVisibleAfter: timestamp("content_visible_after", { withTimezone: true })
      .default(sql`'-infinity'`)
      .notNull(),
    ownerNoticeAt: timestamp("owner_notice_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.groupId, table.userId] }),
    index("group_members_user_id_idx").on(table.userId),
    index("group_members_group_active_idx").on(table.groupId),
  ],
);

export const crewNotificationPrefs = pgTable(
  "crew_notification_prefs",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    alertType: text("alert_type").notNull(),
    enabled: boolean().notNull().default(true),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.groupId, table.alertType] }),
    index("crew_notification_prefs_group_id_idx").on(table.groupId),
    check(
      "crew_notification_prefs_alert_type_check",
      sql`${table.alertType} in ('crew_workout', 'crew_comment', 'crew_reaction', 'crew_post', 'mute_all')`,
    ),
  ],
);

export const workouts = pgTable(
  "workouts",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    workoutType: text("workout_type").notNull(),
    title: text().notNull(),
    name: text(),
    durationMinutes: integer("duration_minutes"),
    effort: integer(),
    caption: text(),
    photoPath: text("photo_path"),
    notes: text(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("workouts_group_completed_at_idx").on(
      table.groupId,
      table.completedAt,
    ),
    index("workouts_group_occurred_at_idx").on(
      table.groupId,
      table.occurredAt,
    ),
    index("workouts_user_id_idx").on(table.userId),
    check("workouts_effort_range_check", sql`${table.effort} is null or ${table.effort} between 1 and 5`),
  ],
);

export const movements = pgTable(
  "movements",
  {
    id: uuid().defaultRandom().primaryKey(),
    name: text().notNull(),
    slug: text().notNull().unique(),
    category: text(),
    equipment: text(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("movements_name_idx").on(table.name)],
);

export const workoutDefinitions = pgTable(
  "workout_definitions",
  {
    id: uuid().defaultRandom().primaryKey(),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    title: text().notNull(),
    description: text(),
    sourceType: text("source_type").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("workout_definitions_created_by_user_id_idx").on(
      table.createdByUserId,
    ),
    check(
      "workout_definitions_source_type_check",
      sql`${table.sourceType} in ('manual', 'ai_generated', 'photo_import')`,
    ),
  ],
);

export const workoutBlocks = pgTable(
  "workout_blocks",
  {
    id: uuid().defaultRandom().primaryKey(),
    workoutDefinitionId: uuid("workout_definition_id")
      .notNull()
      .references(() => workoutDefinitions.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    type: text().notNull(),
    title: text(),
    rounds: integer(),
    durationSeconds: integer("duration_seconds"),
    config: jsonb().$type<WorkoutConfig>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("workout_blocks_workout_definition_id_idx").on(
      table.workoutDefinitionId,
    ),
    uniqueIndex("workout_blocks_definition_position_unique").on(
      table.workoutDefinitionId,
      table.position,
    ),
    check("workout_blocks_position_check", sql`${table.position} >= 0`),
    check(
      "workout_blocks_type_check",
      sql`${table.type} in ('straight_sets', 'rounds', 'for_time', 'amrap', 'emom', 'interval', 'work', 'rest', 'freeform')`,
    ),
    check(
      "workout_blocks_rounds_check",
      sql`${table.rounds} is null or ${table.rounds} > 0`,
    ),
    check(
      "workout_blocks_duration_seconds_check",
      sql`${table.durationSeconds} is null or ${table.durationSeconds} > 0`,
    ),
  ],
);

export const blockMovements = pgTable(
  "block_movements",
  {
    id: uuid().defaultRandom().primaryKey(),
    workoutBlockId: uuid("workout_block_id")
      .notNull()
      .references(() => workoutBlocks.id, { onDelete: "cascade" }),
    movementId: uuid("movement_id").references(() => movements.id, {
      onDelete: "set null",
    }),
    movementName: text("movement_name").notNull(),
    position: integer().notNull(),
    targetSets: integer("target_sets"),
    targetRepsMin: integer("target_reps_min"),
    targetRepsMax: integer("target_reps_max"),
    targetSeconds: integer("target_seconds"),
    targetDistance: numeric("target_distance", {
      precision: 12,
      scale: 3,
      mode: "number",
    }),
    targetCalories: integer("target_calories"),
    targetLoad: numeric("target_load", {
      precision: 12,
      scale: 3,
      mode: "number",
    }),
    repType: text("rep_type"),
    isShared: boolean("is_shared").default(false).notNull(),
    participant: text(),
    notes: text(),
    config: jsonb().$type<WorkoutConfig>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("block_movements_workout_block_id_idx").on(table.workoutBlockId),
    index("block_movements_movement_id_idx").on(table.movementId),
    uniqueIndex("block_movements_block_position_unique").on(
      table.workoutBlockId,
      table.position,
    ),
    check("block_movements_position_check", sql`${table.position} >= 0`),
    check(
      "block_movements_target_sets_check",
      sql`${table.targetSets} is null or ${table.targetSets} > 0`,
    ),
    check(
      "block_movements_target_reps_min_check",
      sql`${table.targetRepsMin} is null or ${table.targetRepsMin} > 0`,
    ),
    check(
      "block_movements_target_reps_max_check",
      sql`${table.targetRepsMax} is null or ${table.targetRepsMax} > 0`,
    ),
    check(
      "block_movements_target_reps_range_check",
      sql`${table.targetRepsMin} is null or ${table.targetRepsMax} is null or ${table.targetRepsMax} >= ${table.targetRepsMin}`,
    ),
    check(
      "block_movements_target_seconds_check",
      sql`${table.targetSeconds} is null or ${table.targetSeconds} > 0`,
    ),
    check(
      "block_movements_target_distance_check",
      sql`${table.targetDistance} is null or ${table.targetDistance} > 0`,
    ),
    check(
      "block_movements_target_calories_check",
      sql`${table.targetCalories} is null or ${table.targetCalories} > 0`,
    ),
    check(
      "block_movements_target_load_check",
      sql`${table.targetLoad} is null or ${table.targetLoad} > 0`,
    ),
  ],
);

export const workoutSessions = pgTable(
  "workout_sessions",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workoutDefinitionId: uuid("workout_definition_id").references(
      () => workoutDefinitions.id,
      { onDelete: "set null" },
    ),
    workoutType: text("workout_type").notNull(),
    workoutSubtype: text("workout_subtype").$type<(typeof runWorkoutSubtypes)[number]>(),
    workoutFormat: text("workout_format").$type<(typeof workoutFormats)[number]>(),
    formatDurationSeconds: integer("format_duration_seconds"),
    formatIntervalSeconds: integer("format_interval_seconds"),
    formatRounds: integer("format_rounds"),
    timeCapSeconds: integer("time_cap_seconds"),
    scoreFinished: boolean("score_finished"),
    scoreTimeSeconds: integer("score_time_seconds"),
    scoreRounds: integer("score_rounds"),
    scoreReps: integer("score_reps"),
    name: text(),
    durationMinutes: integer("duration_minutes"),
    effort: integer(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    notes: text(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("workout_sessions_user_occurred_at_idx").on(
      table.userId,
      table.occurredAt,
    ),
    index("workout_sessions_workout_definition_id_idx").on(
      table.workoutDefinitionId,
    ),
    check(
      "workout_sessions_effort_range_check",
      sql`${table.effort} is null or ${table.effort} between 1 and 5`,
    ),
    check(
      "workout_sessions_subtype_check",
      sql`${table.workoutSubtype} is null or (${table.workoutType} = 'run' and ${table.workoutSubtype} in ('distance', 'tempo', 'interval'))`,
    ),
    check(
      "workout_sessions_format_check",
      sql`${table.workoutFormat} is null or (${table.workoutType} = 'functional_fitness' and ${table.workoutFormat} in ('amrap', 'for_time', 'emom', 'rounds'))`,
    ),
    check(
      "workout_sessions_format_columns_null_check",
      sql`${table.workoutFormat} is not null or (
        ${table.formatDurationSeconds} is null
        and ${table.formatIntervalSeconds} is null
        and ${table.formatRounds} is null
        and ${table.timeCapSeconds} is null
        and ${table.scoreFinished} is null
        and ${table.scoreTimeSeconds} is null
        and ${table.scoreRounds} is null
        and ${table.scoreReps} is null
      )`,
    ),
    check(
      "workout_sessions_positive_values_check",
      sql`(
        ${table.formatDurationSeconds} is null or ${table.formatDurationSeconds} > 0
      ) and (
        ${table.formatIntervalSeconds} is null or ${table.formatIntervalSeconds} > 0
      ) and (
        ${table.formatRounds} is null or ${table.formatRounds} > 0
      ) and (
        ${table.timeCapSeconds} is null or ${table.timeCapSeconds} > 0
      ) and (
        ${table.scoreTimeSeconds} is null or ${table.scoreTimeSeconds} > 0
      ) and (
        ${table.scoreRounds} is null or ${table.scoreRounds} >= 0
      ) and (
        ${table.scoreReps} is null or ${table.scoreReps} >= 0
      )`,
    ),
    check(
      "workout_sessions_amrap_shape_check",
      sql`${table.workoutFormat} <> 'amrap' or (
        ${table.timeCapSeconds} is null
        and ${table.scoreFinished} is null
        and ${table.scoreTimeSeconds} is null
        and ${table.formatIntervalSeconds} is null
        and ${table.formatRounds} is null
        and (${table.scoreReps} is null or ${table.scoreRounds} is not null)
      )`,
    ),
    check(
      "workout_sessions_for_time_shape_check",
      sql`${table.workoutFormat} <> 'for_time' or (
        ${table.formatDurationSeconds} is null
        and ${table.formatIntervalSeconds} is null
        and ${table.scoreRounds} is null
        and (
          (
            ${table.scoreFinished} is null
            and ${table.scoreTimeSeconds} is null
            and ${table.scoreReps} is null
          ) or (
            ${table.scoreFinished} = true
            and ${table.scoreTimeSeconds} is not null
            and ${table.scoreReps} is null
            and (${table.timeCapSeconds} is null or ${table.scoreTimeSeconds} <= ${table.timeCapSeconds})
          ) or (
            ${table.scoreFinished} = false
            and ${table.scoreReps} is not null
            and ${table.scoreTimeSeconds} is null
            and ${table.timeCapSeconds} is not null
          )
        )
      )`,
    ),
    check(
      "workout_sessions_emom_shape_check",
      sql`${table.workoutFormat} <> 'emom' or (
        ${table.timeCapSeconds} is null
        and ${table.scoreFinished} is null
        and ${table.scoreTimeSeconds} is null
        and ${table.formatRounds} is null
      )`,
    ),
    check(
      "workout_sessions_rounds_shape_check",
      sql`${table.workoutFormat} <> 'rounds' or (
        ${table.formatDurationSeconds} is null
        and ${table.formatIntervalSeconds} is null
        and ${table.timeCapSeconds} is null
        and ${table.scoreFinished} is null
        and ${table.scoreRounds} is null
        and ${table.scoreReps} is null
      )`,
    ),
  ],
);

export const workoutSessionMetrics = pgTable(
  "workout_session_metrics",
  {
    id: uuid().defaultRandom().primaryKey(),
    workoutSessionId: uuid("workout_session_id")
      .notNull()
      .references(() => workoutSessions.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    metricType: text("metric_type").notNull(),
    label: text(),
    numericValue: numeric("numeric_value", {
      precision: 14,
      scale: 3,
      mode: "number",
    }),
    textValue: text("text_value"),
    unit: text(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("workout_session_metrics_workout_session_id_idx").on(
      table.workoutSessionId,
    ),
    uniqueIndex("workout_session_metrics_session_position_unique").on(
      table.workoutSessionId,
      table.position,
    ),
    check(
      "workout_session_metrics_position_check",
      sql`${table.position} >= 0`,
    ),
    check(
      "workout_session_metrics_metric_type_check",
      sql`${table.metricType} in ('duration', 'distance', 'calories', 'rounds', 'score', 'pace', 'other')`,
    ),
    check(
      "workout_session_metrics_value_check",
      sql`${table.numericValue} is not null or ${table.textValue} is not null`,
    ),
    check(
      "workout_session_metrics_distance_unit_check",
      sql`${table.metricType} <> 'distance' or ${table.unit} in ('m', 'km', 'mi')`,
    ),
  ],
);

export const workoutSessionSegments = pgTable(
  "workout_session_segments",
  {
    id: uuid().defaultRandom().primaryKey(),
    workoutSessionId: uuid("workout_session_id")
      .notNull()
      .references(() => workoutSessions.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    segmentType: text("segment_type")
      .$type<(typeof workoutSessionSegmentTypes)[number]>()
      .notNull(),
    distance: numeric({ precision: 12, scale: 3, mode: "number" }),
    distanceUnit: text("distance_unit").$type<(typeof workoutDistanceUnits)[number]>(),
    durationSeconds: integer("duration_seconds"),
    recoverySeconds: integer("recovery_seconds"),
    notes: text(),
    configuration: jsonb().$type<WorkoutConfig>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("workout_session_segments_workout_session_id_idx").on(
      table.workoutSessionId,
    ),
    uniqueIndex("workout_session_segments_session_position_unique").on(
      table.workoutSessionId,
      table.position,
    ),
    check("workout_session_segments_position_check", sql`${table.position} >= 0`),
    check(
      "workout_session_segments_type_check",
      sql`${table.segmentType} in ('work', 'recovery')`,
    ),
    check(
      "workout_session_segments_distance_check",
      sql`(${table.distance} is null and ${table.distanceUnit} is null) or (${table.distance} > 0 and ${table.distanceUnit} in ('m', 'km', 'mi'))`,
    ),
    check(
      "workout_session_segments_duration_check",
      sql`${table.durationSeconds} is null or ${table.durationSeconds} > 0`,
    ),
    check(
      "workout_session_segments_recovery_check",
      sql`${table.recoverySeconds} is null or ${table.recoverySeconds} > 0`,
    ),
    check(
      "workout_session_segments_result_check",
      sql`${table.distance} is not null or ${table.durationSeconds} is not null or ${table.recoverySeconds} is not null`,
    ),
  ],
);

export const sessionMovementResults = pgTable(
  "session_movement_results",
  {
    id: uuid().defaultRandom().primaryKey(),
    workoutSessionId: uuid("workout_session_id")
      .notNull()
      .references(() => workoutSessions.id, { onDelete: "cascade" }),
    blockMovementId: uuid("block_movement_id").references(
      () => blockMovements.id,
      { onDelete: "set null" },
    ),
    movementId: uuid("movement_id").references(() => movements.id, {
      onDelete: "set null",
    }),
    movementName: text("movement_name").notNull(),
    position: integer().notNull(),
    notes: text(),
    config: jsonb().$type<WorkoutConfig>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("session_movement_results_workout_session_id_idx").on(
      table.workoutSessionId,
    ),
    index("session_movement_results_block_movement_id_idx").on(
      table.blockMovementId,
    ),
    index("session_movement_results_movement_id_idx").on(table.movementId),
    uniqueIndex("session_movement_results_session_position_unique").on(
      table.workoutSessionId,
      table.position,
    ),
    check(
      "session_movement_results_position_check",
      sql`${table.position} >= 0`,
    ),
  ],
);

export const setResults = pgTable(
  "set_results",
  {
    id: uuid().defaultRandom().primaryKey(),
    sessionMovementResultId: uuid("session_movement_result_id")
      .notNull()
      .references(() => sessionMovementResults.id, { onDelete: "cascade" }),
    position: integer().notNull(),
    reps: integer(),
    load: numeric({ precision: 12, scale: 3, mode: "number" }),
    loadUnit: text("load_unit"),
    durationSeconds: integer("duration_seconds"),
    distance: numeric({ precision: 12, scale: 3, mode: "number" }),
    distanceUnit: text("distance_unit"),
    calories: integer(),
    completed: boolean().default(true).notNull(),
    notes: text(),
    config: jsonb().$type<WorkoutConfig>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("set_results_session_movement_result_id_idx").on(
      table.sessionMovementResultId,
    ),
    uniqueIndex("set_results_movement_position_unique").on(
      table.sessionMovementResultId,
      table.position,
    ),
    check("set_results_position_check", sql`${table.position} >= 0`),
    check("set_results_reps_check", sql`${table.reps} is null or ${table.reps} >= 0`),
    check("set_results_load_check", sql`${table.load} is null or ${table.load} >= 0`),
    check(
      "set_results_duration_seconds_check",
      sql`${table.durationSeconds} is null or ${table.durationSeconds} >= 0`,
    ),
    check(
      "set_results_distance_check",
      sql`${table.distance} is null or ${table.distance} >= 0`,
    ),
    check(
      "set_results_calories_check",
      sql`${table.calories} is null or ${table.calories} >= 0`,
    ),
    check(
      "set_results_distance_unit_check",
      sql`(${table.distance} is null) = (${table.distanceUnit} is null) and (${table.distanceUnit} is null or ${table.distanceUnit} in ('m', 'km', 'mi'))`,
    ),
  ],
);

export const generalPublications = pgTable(
  "general_publications",
  {
    id: uuid().defaultRandom().primaryKey(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text(),
    revision: integer().notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("general_publications_author_id_idx").on(table.authorId),
    check(
      "general_publications_body_check",
      sql`${table.body} is null or length(${table.body}) <= 2000`,
    ),
    check(
      "general_publications_revision_check",
      sql`${table.revision} >= 1`,
    ),
  ],
).enableRLS();

export const generalPublicationPhotos = pgTable(
  "general_publication_photos",
  {
    id: uuid().defaultRandom().primaryKey(),
    publicationId: uuid("publication_id")
      .notNull()
      .references(() => generalPublications.id, { onDelete: "cascade" }),
    storagePath: text("storage_path").notNull(),
    sortOrder: integer("sort_order").notNull(),
    contentType: text("content_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("general_publication_photos_publication_sort_unique").on(
      table.publicationId,
      table.sortOrder,
    ),
    uniqueIndex("general_publication_photos_storage_path_unique").on(
      table.storagePath,
    ),
    check(
      "general_publication_photos_sort_check",
      sql`${table.sortOrder} between 0 and 5`,
    ),
    check(
      "general_publication_photos_size_check",
      sql`${table.byteSize} > 0 and ${table.byteSize} <= 10485760`,
    ),
    check(
      "general_publication_photos_type_check",
      sql`${table.contentType} in ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif')`,
    ),
  ],
).enableRLS();

export const generalPublicationLinks = pgTable(
  "general_publication_links",
  {
    id: uuid().defaultRandom().primaryKey(),
    publicationId: uuid("publication_id")
      .notNull()
      .references(() => generalPublications.id, { onDelete: "cascade" }),
    url: text().notNull(),
    position: integer().notNull(),
    previewTitle: text("preview_title"),
    previewDescription: text("preview_description"),
    previewImageUrl: text("preview_image_url"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("general_publication_links_publication_position_unique").on(
      table.publicationId,
      table.position,
    ),
    check(
      "general_publication_links_position_check",
      sql`${table.position} >= 0`,
    ),
    check(
      "general_publication_links_url_check",
      sql`length(btrim(${table.url})) between 1 and 2048`,
    ),
  ],
).enableRLS();

export const generalPublicationUploadReservations = pgTable(
  "general_publication_upload_reservations",
  {
    id: uuid().defaultRandom().primaryKey(),
    publicationId: uuid("publication_id")
      .notNull()
      .references(() => generalPublications.id, { onDelete: "cascade" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    assetId: uuid("asset_id").notNull(),
    storagePath: text("storage_path").notNull(),
    contentType: text("content_type").notNull(),
    byteSize: integer("byte_size").notNull(),
    status: text().notNull().default("reserved"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }),
  },
  (table) => [
    uniqueIndex("general_publication_upload_reservations_path_unique").on(
      table.storagePath,
    ),
    uniqueIndex("general_publication_upload_reservations_asset_unique").on(
      table.publicationId,
      table.assetId,
    ),
    index("general_publication_upload_reservations_author_idx").on(
      table.authorId,
    ),
    check(
      "general_publication_upload_reservations_status_check",
      sql`${table.status} in ('reserved', 'uploaded', 'failed', 'consumed', 'expired')`,
    ),
    check(
      "general_publication_upload_reservations_size_check",
      sql`${table.byteSize} > 0 and ${table.byteSize} <= 10485760`,
    ),
    check(
      "general_publication_upload_reservations_type_check",
      sql`${table.contentType} in ('image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif')`,
    ),
  ],
).enableRLS();

export const communityPosts = pgTable(
  "community_posts",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    kind: text().notNull().default("workout"),
    workoutSessionId: uuid("workout_session_id")
      .references(() => workoutSessions.id, { onDelete: "cascade" }),
    publicationId: uuid("publication_id")
      .references(() => generalPublications.id, { onDelete: "cascade" }),
    caption: text(),
    photoPath: text("photo_path"),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedBy: uuid("removed_by").references(() => users.id, { onDelete: "set null" }),
    editedAt: timestamp("edited_at", { withTimezone: true }),
    reactionPushLastSentAt: timestamp("reaction_push_last_sent_at", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("community_posts_group_created_at_idx").on(
      table.groupId,
      table.createdAt,
    ),
    index("community_posts_group_created_id_idx").on(
      table.groupId,
      table.createdAt,
      table.id,
    ),
    index("community_posts_workout_session_id_idx").on(
      table.workoutSessionId,
    ),
    index("community_posts_publication_id_idx").on(table.publicationId),
    uniqueIndex("community_posts_id_group_unique").on(table.id, table.groupId),
    uniqueIndex("community_posts_group_session_unique")
      .on(table.groupId, table.workoutSessionId)
      .where(sql`${table.workoutSessionId} is not null`),
    uniqueIndex("community_posts_group_publication_unique")
      .on(table.groupId, table.publicationId)
      .where(sql`${table.publicationId} is not null`),
    check(
      "community_posts_kind_check",
      sql`${table.kind} in ('workout', 'general')`,
    ),
    check(
      "community_posts_kind_shape_check",
      sql`(
        ${table.kind} = 'workout'
        and ${table.workoutSessionId} is not null
        and ${table.publicationId} is null
      ) or (
        ${table.kind} = 'general'
        and ${table.publicationId} is not null
        and ${table.workoutSessionId} is null
      )`,
    ),
  ],
);

export const communityPostReactions = pgTable(
  "community_post_reactions",
  {
    id: uuid().defaultRandom().primaryKey(),
    communityPostId: uuid("community_post_id")
      .notNull()
      .references(() => communityPosts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reactionType: text("reaction_type").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("community_post_reactions_post_user_unique").on(
      table.communityPostId,
      table.userId,
    ),
    index("community_post_reactions_user_id_idx").on(table.userId),
    check(
      "community_post_reactions_type_check",
      sql`${table.reactionType} in ('fire', 'strong', 'clap')`,
    ),
  ],
);

export const communityPostComments = pgTable(
  "community_post_comments",
  {
    id: uuid().defaultRandom().primaryKey(),
    communityPostId: uuid("community_post_id")
      .notNull()
      .references(() => communityPosts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    text: text().notNull(),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedBy: uuid("removed_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("community_post_comments_post_created_at_idx").on(
      table.communityPostId,
      table.createdAt,
      table.id,
    ),
    index("community_post_comments_user_id_idx").on(table.userId),
    check(
      "community_post_comments_text_check",
      sql`length(btrim(${table.text})) between 1 and 2000`,
    ),
  ],
);

export const crewPinnedPosts = pgTable(
  "crew_pinned_posts",
  {
    groupId: uuid("group_id")
      .primaryKey()
      .references(() => groups.id, { onDelete: "cascade" }),
    postId: uuid("post_id")
      .notNull()
      .references(() => communityPosts.id, { onDelete: "cascade" }),
    pinnedBy: uuid("pinned_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    pinnedAt: timestamp("pinned_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("crew_pinned_posts_post_id_idx").on(table.postId),
    foreignKey({
      columns: [table.postId, table.groupId],
      foreignColumns: [communityPosts.id, communityPosts.groupId],
      name: "crew_pinned_posts_post_same_crew_fk",
    }),
  ],
).enableRLS();

export const pushNotificationDedupe = pgTable(
  "push_notification_dedupe",
  {
    id: uuid().defaultRandom().primaryKey(),
    recipientUserId: uuid("recipient_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    eventKey: text("event_key").notNull(),
    alertType: text("alert_type").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("push_notification_dedupe_recipient_event_unique").on(
      table.recipientUserId,
      table.eventKey,
    ),
    check(
      "push_notification_dedupe_alert_type_check",
      sql`${table.alertType} in ('crew_workout', 'crew_comment', 'crew_reaction', 'crew_post')`,
    ),
    check(
      "push_notification_dedupe_event_key_check",
      sql`length(btrim(${table.eventKey})) between 1 and 200`,
    ),
  ],
).enableRLS();

export const personalRecordKinds = [
  "heaviest_single",
  "distance_time",
  "amrap",
  "for_time",
] as const;

export const personalRecordSources = ["logged", "backfill"] as const;

export const personalRecords = pgTable(
  "personal_records",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    key: text().notNull(),
    metricLoadKg: numeric("metric_load_kg", {
      precision: 12,
      scale: 3,
      mode: "number",
    }),
    metricDurationSeconds: integer("metric_duration_seconds"),
    metricRounds: integer("metric_rounds"),
    metricReps: integer("metric_reps"),
    metricFinished: boolean("metric_finished"),
    displayUnit: text("display_unit"),
    displayLabel: text("display_label").notNull(),
    displayValue: text("display_value").notNull(),
    source: text().notNull(),
    baselineOnly: boolean("baseline_only").notNull().default(false),
    celebrated: boolean().notNull().default(false),
    sourceSessionId: uuid("source_session_id").references(
      () => workoutSessions.id,
      { onDelete: "set null" },
    ),
    sourceSetId: uuid("source_set_id").references(() => setResults.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("personal_records_user_kind_key_unique").on(
      table.userId,
      table.kind,
      table.key,
    ),
    index("personal_records_user_id_idx").on(table.userId),
    index("personal_records_source_session_id_idx").on(table.sourceSessionId),
    check(
      "personal_records_kind_check",
      sql`${table.kind} in ('heaviest_single', 'distance_time', 'amrap', 'for_time')`,
    ),
    check(
      "personal_records_source_check",
      sql`${table.source} in ('logged', 'backfill')`,
    ),
    check(
      "personal_records_key_check",
      sql`length(btrim(${table.key})) between 1 and 4000`,
    ),
  ],
);

export const communityPostPrs = pgTable(
  "community_post_prs",
  {
    id: uuid().defaultRandom().primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => communityPosts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text().notNull(),
    key: text().notNull(),
    metricLoadKg: numeric("metric_load_kg", {
      precision: 12,
      scale: 3,
      mode: "number",
    }),
    metricDurationSeconds: integer("metric_duration_seconds"),
    metricRounds: integer("metric_rounds"),
    metricReps: integer("metric_reps"),
    metricFinished: boolean("metric_finished"),
    displayLabel: text("display_label").notNull(),
    displayValue: text("display_value").notNull(),
    sourceSessionId: uuid("source_session_id").references(
      () => workoutSessions.id,
      { onDelete: "set null" },
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("community_post_prs_post_kind_key_unique").on(
      table.postId,
      table.kind,
      table.key,
    ),
    uniqueIndex("community_post_prs_user_kind_key_unique").on(
      table.userId,
      table.kind,
      table.key,
    ),
    index("community_post_prs_post_id_idx").on(table.postId),
    check(
      "community_post_prs_kind_check",
      sql`${table.kind} in ('heaviest_single', 'distance_time', 'amrap', 'for_time')`,
    ),
    check(
      "community_post_prs_key_check",
      sql`length(btrim(${table.key})) between 1 and 4000`,
    ),
  ],
);

export const contentReportTargetTypes = ["post", "comment"] as const;
export const contentReportReasons = [
  "spam",
  "harassment",
  "hate",
  "sexual",
  "violence_self_harm",
  "false_info",
  "other",
] as const;
export const contentReportStatuses = ["open", "removed", "dismissed"] as const;

export const contentReports = pgTable(
  "content_reports",
  {
    id: uuid().defaultRandom().primaryKey(),
    reporterId: uuid("reporter_id")
      .references(() => users.id, { onDelete: "set null" }),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    targetUserId: uuid("target_user_id")
      .references(() => users.id, { onDelete: "set null" }),
    reason: text().notNull(),
    details: text(),
    status: text().notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    resolvedBy: uuid("resolved_by").references(() => users.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    uniqueIndex("content_reports_reporter_target_unique").on(
      table.reporterId,
      table.targetType,
      table.targetId,
    ),
    index("content_reports_group_status_created_idx").on(
      table.groupId,
      table.status,
      table.createdAt,
    ),
    index("content_reports_status_created_idx").on(
      table.status,
      table.createdAt,
    ),
    check(
      "content_reports_target_type_check",
      sql`${table.targetType} in ('post', 'comment')`,
    ),
    check(
      "content_reports_reason_check",
      sql`${table.reason} in ('spam', 'harassment', 'hate', 'sexual', 'violence_self_harm', 'false_info', 'other')`,
    ),
    check(
      "content_reports_status_check",
      sql`${table.status} in ('open', 'removed', 'dismissed')`,
    ),
    check(
      "content_reports_details_check",
      sql`(
        ${table.reason} <> 'other'
        and (${table.details} is null or length(btrim(${table.details})) between 1 and 500)
      ) or (
        ${table.reason} = 'other'
        and length(btrim(${table.details})) between 1 and 500
      )`,
    ),
  ],
);

export const contentReportEvidence = pgTable(
  "content_report_evidence",
  {
    id: uuid().defaultRandom().primaryKey(),
    reportId: uuid("report_id").references(() => contentReports.id, {
      onDelete: "set null",
    }),
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    snapshot: jsonb().notNull(),
    mediaPaths: text("media_paths").array().notNull().default(sql`'{}'`),
    authorErasedAt: timestamp("author_erased_at", { withTimezone: true }),
    retainUntil: timestamp("retain_until", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("content_report_evidence_report_unique").on(table.reportId),
    index("content_report_evidence_retain_until_idx").on(table.retainUntil),
    index("content_report_evidence_target_idx").on(
      table.targetType,
      table.targetId,
    ),
    check(
      "content_report_evidence_target_type_check",
      sql`${table.targetType} in ('post', 'comment')`,
    ),
  ],
).enableRLS();

export const userBlocks = pgTable(
  "user_blocks",
  {
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.blockerId, table.blockedId] }),
    index("user_blocks_blocked_id_idx").on(table.blockedId),
    check(
      "user_blocks_distinct_check",
      sql`${table.blockerId} <> ${table.blockedId}`,
    ),
  ],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Group = typeof groups.$inferSelect;
export type NewGroup = typeof groups.$inferInsert;
export type GroupMember = typeof groupMembers.$inferSelect;
export type Workout = typeof workouts.$inferSelect;
export type NewWorkout = typeof workouts.$inferInsert;
export type Movement = typeof movements.$inferSelect;
export type NewMovement = typeof movements.$inferInsert;
export type WorkoutDefinition = typeof workoutDefinitions.$inferSelect;
export type NewWorkoutDefinition = typeof workoutDefinitions.$inferInsert;
export type WorkoutBlock = typeof workoutBlocks.$inferSelect;
export type NewWorkoutBlock = typeof workoutBlocks.$inferInsert;
export type BlockMovement = typeof blockMovements.$inferSelect;
export type NewBlockMovement = typeof blockMovements.$inferInsert;
export type WorkoutSession = typeof workoutSessions.$inferSelect;
export type NewWorkoutSession = typeof workoutSessions.$inferInsert;
export type WorkoutSessionMetric = typeof workoutSessionMetrics.$inferSelect;
export type NewWorkoutSessionMetric = typeof workoutSessionMetrics.$inferInsert;
export type WorkoutSessionSegment = typeof workoutSessionSegments.$inferSelect;
export type NewWorkoutSessionSegment = typeof workoutSessionSegments.$inferInsert;
export type SessionMovementResult = typeof sessionMovementResults.$inferSelect;
export type NewSessionMovementResult = typeof sessionMovementResults.$inferInsert;
export type SetResult = typeof setResults.$inferSelect;
export type NewSetResult = typeof setResults.$inferInsert;
export type CommunityPost = typeof communityPosts.$inferSelect;
export type NewCommunityPost = typeof communityPosts.$inferInsert;
export type CommunityPostReaction = typeof communityPostReactions.$inferSelect;
export type NewCommunityPostReaction = typeof communityPostReactions.$inferInsert;
export type CommunityPostComment = typeof communityPostComments.$inferSelect;
export type NewCommunityPostComment = typeof communityPostComments.$inferInsert;
export type PersonalRecord = typeof personalRecords.$inferSelect;
export type NewPersonalRecord = typeof personalRecords.$inferInsert;
export type CommunityPostPr = typeof communityPostPrs.$inferSelect;
export type NewCommunityPostPr = typeof communityPostPrs.$inferInsert;

export const goalKinds = ["volume", "time", "lift"] as const;
export const goalMetrics = [
  "workout_count",
  "distance",
  "minutes",
  "load",
  "time",
] as const;
export const goalSchedules = ["one_time", "weekly", "monthly"] as const;
export const goalStates = [
  "active",
  "reached",
  "expired",
  "archived",
  "needs_review",
] as const;
export const goalPeriodStates = ["pending", "reached", "invalidated"] as const;
export const goalCompletionMethods = ["auto", "manual"] as const;

export const goals = pgTable(
  "goals",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text().notNull(),
    kind: text().notNull(),
    metric: text().notNull(),
    sportFilter: text("sport_filter"),
    targetValue: numeric("target_value", {
      precision: 14,
      scale: 3,
      mode: "number",
    }).notNull(),
    displayUnit: text("display_unit"),
    prKind: text("pr_kind"),
    prKey: text("pr_key"),
    movementId: uuid("movement_id").references(() => movements.id, {
      onDelete: "set null",
    }),
    movementName: text("movement_name"),
    lane: text(),
    schedule: text().notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }),
    timeZone: text("time_zone").notNull(),
    weekStartsOn: text("week_starts_on").notNull().default("sunday"),
    activationAt: timestamp("activation_at", { withTimezone: true }).notNull(),
    definitionVersion: integer("definition_version").notNull().default(1),
    state: text().notNull().default("active"),
    activeSlot: integer("active_slot"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("goals_id_user_id_unique").on(table.id, table.userId),
    uniqueIndex("goals_user_active_slot_unique")
      .on(table.userId, table.activeSlot)
      .where(sql`${table.activeSlot} is not null`),
    index("goals_user_state_idx").on(table.userId, table.state),
    index("goals_user_activation_idx").on(table.userId, table.activationAt),
    check(
      "goals_kind_check",
      sql`${table.kind} in ('volume', 'time', 'lift')`,
    ),
    check(
      "goals_metric_check",
      sql`${table.metric} in ('workout_count', 'distance', 'minutes', 'load', 'time')`,
    ),
    check(
      "goals_schedule_check",
      sql`${table.schedule} in ('one_time', 'weekly', 'monthly')`,
    ),
    check(
      "goals_state_check",
      sql`${table.state} in ('active', 'reached', 'expired', 'archived', 'needs_review')`,
    ),
    check(
      "goals_week_starts_on_check",
      sql`${table.weekStartsOn} = 'sunday'`,
    ),
    check("goals_target_positive_check", sql`${table.targetValue} > 0`),
    check(
      "goals_time_zone_check",
      sql`length(btrim(${table.timeZone})) between 1 and 64`,
    ),
    check(
      "goals_title_check",
      sql`length(btrim(${table.title})) between 1 and 120`,
    ),
    check(
      "goals_slot_state_check",
      sql`(
        ${table.state} = 'active'
        and ${table.activeSlot} is not null
        and ${table.activeSlot} between 1 and 5
      ) or (
        ${table.state} <> 'active'
        and ${table.activeSlot} is null
      )`,
    ),
    check(
      "goals_archived_at_check",
      sql`(
        ${table.state} = 'archived'
        and ${table.archivedAt} is not null
      ) or (
        ${table.state} <> 'archived'
        and ${table.archivedAt} is null
      )`,
    ),
    check(
      "goals_definition_check",
      sql`(
        ${table.kind} = 'volume'
        and ${table.metric} in ('workout_count', 'distance', 'minutes')
        and ${table.prKind} is null
        and ${table.prKey} is null
        and (
          (
            ${table.schedule} in ('weekly', 'monthly')
          ) or (
            ${table.schedule} = 'one_time'
            and ${table.deadlineAt} is not null
          )
        )
        and (
          ${table.sportFilter} is null
          or (
            ${table.metric} = 'distance'
            and ${table.sportFilter} in ('run', 'walk', 'cycling')
          )
          or (
            ${table.metric} in ('workout_count', 'minutes')
            and ${table.sportFilter} in (
              'run', 'walk', 'cycling', 'strength_training', 'powerlifting',
              'hiit', 'functional_fitness', 'other'
            )
          )
        )
      ) or (
        ${table.kind} = 'time'
        and ${table.metric} = 'time'
        and ${table.schedule} = 'one_time'
        and ${table.prKind} = 'distance_time'
        and ${table.prKey} is not null
        and ${table.sportFilter} in ('run', 'walk', 'cycling')
      ) or (
        ${table.kind} = 'lift'
        and ${table.metric} = 'load'
        and ${table.schedule} = 'one_time'
        and ${table.prKind} = 'heaviest_single'
        and ${table.prKey} is not null
      )`,
    ),
  ],
).enableRLS();

export const goalPeriods = pgTable(
  "goal_periods",
  {
    id: uuid().defaultRandom().primaryKey(),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    definitionVersion: integer("definition_version").notNull(),
    periodKey: text("period_key").notNull(),
    periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
    periodEnd: timestamp("period_end", { withTimezone: true }),
    eligibleStart: timestamp("eligible_start", { withTimezone: true }).notNull(),
    activationAt: timestamp("activation_at", { withTimezone: true }).notNull(),
    timeZone: text("time_zone").notNull(),
    kind: text().notNull(),
    metric: text().notNull(),
    sportFilter: text("sport_filter"),
    prKind: text("pr_kind"),
    prKey: text("pr_key"),
    displayUnit: text("display_unit"),
    targetValue: numeric("target_value", {
      precision: 14,
      scale: 3,
      mode: "number",
    }).notNull(),
    creditClosesAt: timestamp("credit_closes_at", { withTimezone: true }),
    archiveCutoffAt: timestamp("archive_cutoff_at", { withTimezone: true }),
    state: text().notNull().default("pending"),
    completionMethod: text("completion_method"),
    reachedAt: timestamp("reached_at", { withTimezone: true }),
    recordedAt: timestamp("recorded_at", { withTimezone: true }),
    sourceSessionId: uuid("source_session_id").references(
      () => workoutSessions.id,
      { onDelete: "set null" },
    ),
    sourceSetId: uuid("source_set_id").references(() => setResults.id, {
      onDelete: "set null",
    }),
    originatingPostId: uuid("originating_post_id").references(
      () => communityPosts.id,
      { onDelete: "set null" },
    ),
    evidence: jsonb(),
    progressValue: numeric("progress_value", {
      precision: 14,
      scale: 3,
      mode: "number",
    }),
    celebrated: boolean().notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("goal_periods_id_user_id_unique").on(table.id, table.userId),
    uniqueIndex("goal_periods_goal_version_key_unique").on(
      table.goalId,
      table.definitionVersion,
      table.periodKey,
    ),
    index("goal_periods_user_id_idx").on(table.userId),
    index("goal_periods_goal_id_idx").on(table.goalId),
    index("goal_periods_source_session_id_idx").on(table.sourceSessionId),
    foreignKey({
      columns: [table.goalId, table.userId],
      foreignColumns: [goals.id, goals.userId],
      name: "goal_periods_goal_user_fk",
    }).onDelete("cascade"),
    check(
      "goal_periods_state_check",
      sql`${table.state} in ('pending', 'reached', 'invalidated')`,
    ),
    check(
      "goal_periods_method_check",
      sql`${table.completionMethod} is null or ${table.completionMethod} in ('auto', 'manual')`,
    ),
    check(
      "goal_periods_target_positive_check",
      sql`${table.targetValue} > 0`,
    ),
    check(
      "goal_periods_key_check",
      sql`length(btrim(${table.periodKey})) between 1 and 64`,
    ),
  ],
).enableRLS();

export const communityPostGoals = pgTable(
  "community_post_goals",
  {
    id: uuid().defaultRandom().primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => communityPosts.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    goalPeriodId: uuid("goal_period_id")
      .notNull()
      .references(() => goalPeriods.id, { onDelete: "cascade" }),
    sourceSessionId: uuid("source_session_id").references(
      () => workoutSessions.id,
      { onDelete: "set null" },
    ),
    displayLabel: text("display_label").notNull(),
    displayValue: text("display_value").notNull(),
    reachedAt: timestamp("reached_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("community_post_goals_period_unique").on(table.goalPeriodId),
    uniqueIndex("community_post_goals_post_period_unique").on(
      table.postId,
      table.goalPeriodId,
    ),
    index("community_post_goals_post_id_idx").on(table.postId),
    index("community_post_goals_user_id_idx").on(table.userId),
    foreignKey({
      columns: [table.goalPeriodId, table.userId],
      foreignColumns: [goalPeriods.id, goalPeriods.userId],
      name: "community_post_goals_period_user_fk",
    }).onDelete("cascade"),
    check(
      "community_post_goals_label_check",
      sql`length(btrim(${table.displayLabel})) between 1 and 120`,
    ),
    check(
      "community_post_goals_value_check",
      sql`length(btrim(${table.displayValue})) between 1 and 120`,
    ),
  ],
).enableRLS();

export type Goal = typeof goals.$inferSelect;
export type NewGoal = typeof goals.$inferInsert;
export type GoalPeriod = typeof goalPeriods.$inferSelect;
export type NewGoalPeriod = typeof goalPeriods.$inferInsert;
export type CommunityPostGoal = typeof communityPostGoals.$inferSelect;
export type NewCommunityPostGoal = typeof communityPostGoals.$inferInsert;
export type ContentReport = typeof contentReports.$inferSelect;
export type NewContentReport = typeof contentReports.$inferInsert;
export type ContentReportEvidence = typeof contentReportEvidence.$inferSelect;
export type NewContentReportEvidence = typeof contentReportEvidence.$inferInsert;
export type GeneralPublication = typeof generalPublications.$inferSelect;
export type NewGeneralPublication = typeof generalPublications.$inferInsert;
export type CrewPinnedPost = typeof crewPinnedPosts.$inferSelect;
export type UserBlock = typeof userBlocks.$inferSelect;
export type NewUserBlock = typeof userBlocks.$inferInsert;
export type CrewNotificationPref = typeof crewNotificationPrefs.$inferSelect;
export type NewCrewNotificationPref = typeof crewNotificationPrefs.$inferInsert;

export const devicePushTokens = pgTable(
  "device_push_tokens",
  {
    id: uuid().defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expoPushToken: text("expo_push_token").notNull(),
    platform: text().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    supportsPostTargets: boolean("supports_post_targets").notNull().default(false),
  },
  (table) => [
    uniqueIndex("device_push_tokens_expo_push_token_unique").on(
      table.expoPushToken,
    ),
    index("device_push_tokens_user_id_idx").on(table.userId),
    check(
      "device_push_tokens_platform_check",
      sql`${table.platform} in ('ios', 'android', 'web')`,
    ),
  ],
);

export type DevicePushToken = typeof devicePushTokens.$inferSelect;
export type NewDevicePushToken = typeof devicePushTokens.$inferInsert;

export const competitionKinds = ["timed", "race", "test", "checkin"] as const;
export const competitionMetrics = [
  "workout_count",
  "distance",
  "minutes",
  "active_days",
  "max_reps",
  "heaviest_single",
  "fastest_time",
  "checkin_days",
] as const;
export const competitionStates = [
  "scheduled",
  "active",
  "settling",
  "ended",
  "cancelled",
] as const;
export const competitionApprovalStatuses = [
  "pending",
  "approved",
  "declined",
  "expired",
  "withdrawn",
] as const;
export const competitionDisplayUnits = ["mi", "km", "m", "lb", "kg"] as const;
export const competitionSportFilters = [
  "run",
  "walk",
  "cycling",
  "run_walk",
  "strength_training",
  "powerlifting",
  "hiit",
  "functional_fitness",
  "other",
] as const;
export const competitionDistanceSports = [
  "run",
  "walk",
  "cycling",
  "run_walk",
] as const;

export const competitions = pgTable(
  "competitions",
  {
    id: uuid().defaultRandom().primaryKey(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    title: text().notNull(),
    kind: text().notNull(),
    metric: text().notNull(),
    sportFilter: text("sport_filter"),
    minMinutesPerDay: integer("min_minutes_per_day"),
    goalDays: integer("goal_days"),
    autoCredit: boolean("auto_credit").notNull().default(false),
    allowManual: boolean("allow_manual").notNull().default(true),
    targetValue: numeric("target_value", {
      precision: 14,
      scale: 3,
      mode: "number",
    }),
    movementId: uuid("movement_id").references(() => movements.id, {
      onDelete: "set null",
    }),
    movementName: text("movement_name"),
    prKey: text("pr_key"),
    displayUnit: text("display_unit"),
    timeZone: text("time_zone").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    joinClosesAt: timestamp("join_closes_at", { withTimezone: true }),
    creditClosesAt: timestamp("credit_closes_at", { withTimezone: true }),
    state: text().notNull().default("scheduled"),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    approvalStatus: text("approval_status").notNull().default("pending"),
    requestedAt: timestamp("requested_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    decidedBy: uuid("decided_by").references(() => users.id, {
      onDelete: "set null",
    }),
    sourceCompetitionId: uuid("source_competition_id"),
  },
  (table) => [
    unique("competitions_id_group_id_unique").on(table.id, table.groupId),
    uniqueIndex("competitions_group_creator_pending_unique")
      .on(table.groupId, table.createdBy)
      .where(sql`${table.approvalStatus} = 'pending'`),
    index("competitions_group_state_ends_idx").on(
      table.groupId,
      table.state,
      table.endsAt,
    ),
    index("competitions_group_starts_idx").on(table.groupId, table.startsAt),
    index("competitions_group_approval_requested_idx").on(
      table.groupId,
      table.approvalStatus,
      table.requestedAt,
    ),
    foreignKey({
      columns: [table.sourceCompetitionId],
      foreignColumns: [table.id],
      name: "competitions_source_competition_id_fk",
    }).onDelete("set null"),
    check(
      "competitions_kind_check",
      sql`${table.kind} in ('timed', 'race', 'test', 'checkin')`,
    ),
    check(
      "competitions_metric_check",
      sql`${table.metric} in (
        'workout_count', 'distance', 'minutes', 'active_days',
        'max_reps', 'heaviest_single', 'fastest_time', 'checkin_days'
      )`,
    ),
    check(
      "competitions_state_check",
      sql`${table.state} in ('scheduled', 'active', 'settling', 'ended', 'cancelled')`,
    ),
    check(
      "competitions_approval_status_check",
      sql`${table.approvalStatus} in (
        'pending', 'approved', 'declined', 'expired', 'withdrawn'
      )`,
    ),
    check(
      "competitions_title_check",
      sql`length(btrim(${table.title})) between 1 and 60`,
    ),
    check(
      "competitions_time_zone_check",
      sql`length(btrim(${table.timeZone})) between 1 and 64`,
    ),
    check(
      "competitions_display_unit_check",
      sql`${table.displayUnit} is null or ${table.displayUnit} in ('mi', 'km', 'm', 'lb', 'kg')`,
    ),
    check(
      "competitions_kind_metric_check",
      sql`(
        ${table.kind} = 'timed'
        and ${table.metric} in ('workout_count', 'distance', 'minutes', 'active_days')
        and ${table.targetValue} is null
      ) or (
        ${table.kind} = 'race'
        and ${table.metric} in ('distance', 'minutes', 'workout_count')
        and ${table.targetValue} is not null
        and ${table.targetValue} > 0
      ) or (
        ${table.kind} = 'test'
        and ${table.metric} in ('max_reps', 'heaviest_single', 'fastest_time')
        and ${table.targetValue} is null
      ) or (
        ${table.kind} = 'checkin'
        and ${table.metric} = 'checkin_days'
        and ${table.targetValue} is null
      )`,
    ),
    check(
      "competitions_sport_filter_check",
      sql`(
        ${table.metric} = 'distance'
        and ${table.sportFilter} is not null
        and ${table.sportFilter} in ('run', 'walk', 'cycling', 'run_walk')
      ) or (
        ${table.metric} <> 'distance'
        and (
          ${table.sportFilter} is null
          or ${table.sportFilter} in (
            'run', 'walk', 'cycling', 'run_walk',
            'strength_training', 'powerlifting', 'hiit',
            'functional_fitness', 'other'
          )
        )
      )`,
    ),
    check(
      "competitions_window_check",
      sql`(
        ${table.kind} = 'race'
        and ${table.endsAt} is null
      ) or (
        ${table.kind} in ('timed', 'test', 'checkin')
        and ${table.endsAt} is not null
        and ${table.endsAt} > ${table.startsAt}
        and ${table.endsAt} <= ${table.startsAt} + interval '31 days 1 hour'
      )`,
    ),
    check(
      "competitions_scheduled_until_approved_check",
      sql`${table.approvalStatus} = 'approved' or ${table.state} = 'scheduled'`,
    ),
    check(
      "competitions_cancelled_at_check",
      sql`(
        ${table.state} = 'cancelled'
        and ${table.cancelledAt} is not null
      ) or (
        ${table.state} <> 'cancelled'
        and ${table.cancelledAt} is null
      )`,
    ),
    check(
      "competitions_min_minutes_check",
      sql`(
        ${table.minMinutesPerDay} is null
      ) or (
        ${table.metric} = 'active_days'
        and ${table.minMinutesPerDay} > 0
      )`,
    ),
    check(
      "competitions_goal_days_check",
      sql`(
        case
          when ${table.kind} <> 'checkin' then ${table.goalDays} is null
          else
            ${table.goalDays} is not null
            and ${table.goalDays} between 1 and 31
            and ${table.endsAt} is not null
            and ${table.goalDays} <= (
              (
                (timezone(${table.timeZone}, ${table.endsAt}))::date
                - (timezone(${table.timeZone}, ${table.startsAt}))::date
              ) + 1
            )
        end
      )`,
    ),
  ],
).enableRLS();

export const competitionEntries = pgTable(
  "competition_entries",
  {
    competitionId: uuid("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    groupId: uuid("group_id").notNull(),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull(),
    withdrawnAt: timestamp("withdrawn_at", { withTimezone: true }),
    removedBy: uuid("removed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    finalValue: numeric("final_value", {
      precision: 14,
      scale: 3,
      mode: "number",
    }),
    finalRank: integer("final_rank"),
    reachedAt: timestamp("reached_at", { withTimezone: true }),
    sourceSessionId: uuid("source_session_id").references(
      () => workoutSessions.id,
      { onDelete: "set null" },
    ),
  },
  (table) => [
    primaryKey({ columns: [table.competitionId, table.userId] }),
    index("competition_entries_user_id_idx").on(table.userId),
    index("competition_entries_active_idx")
      .on(table.competitionId)
      .where(sql`${table.withdrawnAt} is null and ${table.removedAt} is null`),
    foreignKey({
      columns: [table.competitionId, table.groupId],
      foreignColumns: [competitions.id, competitions.groupId],
      name: "competition_entries_competition_group_fk",
    }).onDelete("cascade"),
  ],
).enableRLS();

export const competitionCheckinSources = ["manual", "workout"] as const;

export const competitionCheckins = pgTable(
  "competition_checkins",
  {
    competitionId: uuid("competition_id")
      .notNull()
      .references(() => competitions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    groupId: uuid("group_id").notNull(),
    localDate: date("local_date").notNull(),
    source: text().notNull(),
    workoutId: uuid("workout_id").references(() => workoutSessions.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.competitionId, table.userId, table.localDate] }),
    index("competition_checkins_user_id_idx").on(table.userId),
    index("competition_checkins_competition_date_idx").on(
      table.competitionId,
      table.localDate,
    ),
    index("competition_checkins_workout_id_idx").on(table.workoutId),
    foreignKey({
      columns: [table.competitionId, table.userId],
      foreignColumns: [competitionEntries.competitionId, competitionEntries.userId],
      name: "competition_checkins_entry_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.competitionId, table.groupId],
      foreignColumns: [competitions.id, competitions.groupId],
      name: "competition_checkins_competition_group_fk",
    }).onDelete("cascade"),
    check(
      "competition_checkins_source_check",
      sql`${table.source} in ('manual', 'workout')`,
    ),
    check(
      "competition_checkins_workout_id_check",
      sql`${table.source} = 'workout' or ${table.workoutId} is null`,
    ),
  ],
).enableRLS();

export type Competition = typeof competitions.$inferSelect;
export type NewCompetition = typeof competitions.$inferInsert;
export type CompetitionEntry = typeof competitionEntries.$inferSelect;
export type NewCompetitionEntry = typeof competitionEntries.$inferInsert;
export type CompetitionCheckin = typeof competitionCheckins.$inferSelect;
export type NewCompetitionCheckin = typeof competitionCheckins.$inferInsert;
