-- Categories an agent may read through data_run.
ALTER TABLE "Agent" ADD COLUMN "dataCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
