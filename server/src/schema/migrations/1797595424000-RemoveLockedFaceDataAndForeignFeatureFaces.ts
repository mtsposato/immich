import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    UPDATE person
    SET "faceAssetId" = NULL, "thumbnailPath" = ''
    FROM asset_face
    WHERE asset_face.id = person."faceAssetId"
      AND (asset_face."ownerId" != person."ownerId" OR asset_face."assetVisibility"::text = 'locked')
  `.execute(db);
  await sql`
    DELETE FROM asset_face
    WHERE "sourceType"::text = 'machine-learning'
      AND "assetVisibility"::text = 'locked'
  `.execute(db);
  await sql`
    UPDATE asset_job_status
    SET "facesRecognizedAt" = NULL
    FROM asset
    WHERE asset.id = asset_job_status."assetId"
      AND asset.visibility::text = 'locked'
  `.execute(db);
}

export async function down(): Promise<void> {}
