import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`CREATE OR REPLACE FUNCTION asset_face_update_asset_state()
  RETURNS TRIGGER
  LANGUAGE PLPGSQL
  AS $$
    BEGIN
      UPDATE asset_face
      SET "ownerId" = NEW."ownerId", "assetVisibility" = NEW."visibility", "assetDeletedAt" = NEW."deletedAt"
      WHERE "assetId" = NEW."id";
      IF NEW."visibility" = 'locked' AND OLD."visibility" != 'locked' THEN
        INSERT INTO asset_face_audit ("assetFaceId", "assetId")
        SELECT "id", "assetId"
        FROM asset_face
        WHERE "assetId" = NEW."id";
        DELETE FROM face_search
        WHERE "faceId" IN (SELECT "id" FROM asset_face WHERE "assetId" = NEW."id");
        UPDATE asset_job_status
        SET "facesRecognizedAt" = NULL
        WHERE "assetId" = NEW."id";
      ELSIF OLD."visibility" = 'locked' AND NEW."visibility" != 'locked' THEN
        UPDATE asset_face
        SET "updatedAt" = clock_timestamp()
        WHERE "assetId" = NEW."id";
      END IF;
      RETURN NULL;
    END
  $$;`.execute(db);
  await sql`UPDATE "migration_overrides" SET "value" = '{"type":"function","name":"asset_face_update_asset_state","sql":"CREATE OR REPLACE FUNCTION asset_face_update_asset_state()\\n  RETURNS TRIGGER\\n  LANGUAGE PLPGSQL\\n  AS $$\\n    BEGIN\\n      UPDATE asset_face\\n      SET \\"ownerId\\" = NEW.\\"ownerId\\", \\"assetVisibility\\" = NEW.\\"visibility\\", \\"assetDeletedAt\\" = NEW.\\"deletedAt\\"\\n      WHERE \\"assetId\\" = NEW.\\"id\\";\\n      IF NEW.\\"visibility\\" = ''locked'' AND OLD.\\"visibility\\" != ''locked'' THEN\\n        INSERT INTO asset_face_audit (\\"assetFaceId\\", \\"assetId\\")\\n        SELECT \\"id\\", \\"assetId\\"\\n        FROM asset_face\\n        WHERE \\"assetId\\" = NEW.\\"id\\";\\n        DELETE FROM face_search\\n        WHERE \\"faceId\\" IN (SELECT \\"id\\" FROM asset_face WHERE \\"assetId\\" = NEW.\\"id\\");\\n        UPDATE asset_job_status\\n        SET \\"facesRecognizedAt\\" = NULL\\n        WHERE \\"assetId\\" = NEW.\\"id\\";\\n      ELSIF OLD.\\"visibility\\" = ''locked'' AND NEW.\\"visibility\\" != ''locked'' THEN\\n        UPDATE asset_face\\n        SET \\"updatedAt\\" = clock_timestamp()\\n        WHERE \\"assetId\\" = NEW.\\"id\\";\\n      END IF;\\n      RETURN NULL;\\n    END\\n  $$;"}'::jsonb WHERE "name" = 'function_asset_face_update_asset_state';`.execute(db);
  await sql`INSERT INTO "asset_face_audit" ("assetFaceId", "assetId") SELECT "id", "assetId" FROM "asset_face" WHERE "assetVisibility"::text = 'locked';`.execute(db);
  await sql`DELETE FROM "face_search" USING "asset_face" WHERE "face_search"."faceId" = "asset_face"."id" AND "asset_face"."assetVisibility"::text = 'locked';`.execute(db);
  await sql`UPDATE "asset_job_status" SET "facesRecognizedAt" = NULL FROM "asset" WHERE "asset"."id" = "asset_job_status"."assetId" AND "asset"."visibility"::text = 'locked';`.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`CREATE OR REPLACE FUNCTION public.asset_face_update_asset_state()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
    BEGIN
      UPDATE asset_face
      SET "ownerId" = NEW."ownerId", "assetVisibility" = NEW."visibility", "assetDeletedAt" = NEW."deletedAt"
      WHERE "assetId" = NEW."id";
      RETURN NULL;
    END
  $function$
`.execute(db);
  await sql`UPDATE "migration_overrides" SET "value" = '{"sql":"CREATE OR REPLACE FUNCTION asset_face_update_asset_state()\\n  RETURNS TRIGGER\\n  LANGUAGE PLPGSQL\\n  AS $$\\n    BEGIN\\n      UPDATE asset_face\\n      SET \\"ownerId\\" = NEW.\\"ownerId\\", \\"assetVisibility\\" = NEW.\\"visibility\\", \\"assetDeletedAt\\" = NEW.\\"deletedAt\\"\\n      WHERE \\"assetId\\" = NEW.\\"id\\";\\n      RETURN NULL;\\n    END\\n  $$;","name":"asset_face_update_asset_state","type":"function"}'::jsonb WHERE "name" = 'function_asset_face_update_asset_state';`.execute(db);
}
