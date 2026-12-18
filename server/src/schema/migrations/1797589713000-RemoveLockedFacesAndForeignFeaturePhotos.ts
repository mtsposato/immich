import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    UPDATE person
    SET "faceAssetId" = NULL, "thumbnailPath" = ''
    FROM asset_face
    WHERE person."faceAssetId" = asset_face.id
      AND (
        asset_face."ownerId" != person."ownerId"
        OR asset_face."assetVisibility"::text = 'locked'
        OR asset_face."assetDeletedAt" IS NOT NULL
      )
  `.execute(db);
  await sql`
    UPDATE asset_job_status
    SET "facesRecognizedAt" = NULL
    FROM asset
    WHERE asset_job_status."assetId" = asset.id
      AND asset.visibility::text = 'locked'
  `.execute(db);
  await sql`DELETE FROM asset_face WHERE "assetVisibility"::text = 'locked'`.execute(db);
}

export async function down(): Promise<void> {}
