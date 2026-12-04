CREATE TABLE IF NOT EXISTS "task_execution_events" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL,
	"task_id" text NOT NULL,
	"user_id" text NOT NULL,
	"from_status" text,
	"to_status" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_execution_events_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "task_execution_events_task_id_tasks_id_fk" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "task_execution_events_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "task_execution_events_sprint_idx" ON "task_execution_events" USING btree ("project_id","occurred_at");
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "use_sprints" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "use_story_points" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "task_execution_events" ADD COLUMN IF NOT EXISTS "story_points" integer;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_preferences" (
	"user_id" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE cascade,
	"permissions" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"provider" text DEFAULT 'local-ollama' NOT NULL,
	"local_model" text DEFAULT 'gemma4:e2b' NOT NULL,
	"keep_chat_text" boolean DEFAULT false NOT NULL,
	"daily_limit" integer DEFAULT 20 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_suggestions" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL REFERENCES "projects"("id") ON DELETE cascade,
	"requester_id" text NOT NULL REFERENCES "user"("id"),
	"kind" text NOT NULL,
	"task_id" text REFERENCES "tasks"("id") ON DELETE set null,
	"provider" text NOT NULL,
	"decision" text DEFAULT 'open' NOT NULL,
	"scopes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"output" jsonb,
	"chat_text" text,
	"result_branch_id" text REFERENCES "branches"("id") ON DELETE set null,
	"prompt_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "ai_suggestions" ADD COLUMN IF NOT EXISTS "chat_text" text;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_suggestions_requester_day_idx" ON "ai_suggestions" USING btree ("requester_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sprints" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL REFERENCES "projects"("id") ON DELETE cascade,
	"name" text NOT NULL,
	"goal" text DEFAULT '' NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'planned' NOT NULL,
	"retrospective" text DEFAULT '' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL REFERENCES "user"("id"),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sprints_project_dates_idx" ON "sprints" USING btree ("project_id","starts_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sprint_tasks" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL REFERENCES "projects"("id") ON DELETE cascade,
	"sprint_id" text NOT NULL REFERENCES "sprints"("id") ON DELETE cascade,
	"task_id" text NOT NULL REFERENCES "tasks"("id") ON DELETE cascade,
	"added_by" text NOT NULL REFERENCES "user"("id"),
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	"story_points_at_scope" integer
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sprint_tasks_scope_idx" ON "sprint_tasks" USING btree ("sprint_id","added_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sprint_tasks_project_task_idx" ON "sprint_tasks" USING btree ("project_id","task_id","removed_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "user_stories" (
	"id" text PRIMARY KEY NOT NULL,
	"project_id" text NOT NULL REFERENCES "projects"("id") ON DELETE cascade,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"created_by" text NOT NULL REFERENCES "user"("id"),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_stories_project_idx" ON "user_stories" USING btree ("project_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "story_tasks" (
	"story_id" text NOT NULL REFERENCES "user_stories"("id") ON DELETE cascade,
	"task_id" text NOT NULL REFERENCES "tasks"("id") ON DELETE cascade,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "story_tasks_story_id_task_id_pk" PRIMARY KEY("story_id","task_id")
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "story_tasks_task_idx" ON "story_tasks" USING btree ("task_id");
