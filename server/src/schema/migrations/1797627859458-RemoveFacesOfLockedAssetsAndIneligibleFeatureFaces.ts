import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    UPDATE person
    SET "faceAssetId" = NULL, "thumbnailPath" = ''
    FROM asset_face
    INNER JOIN asset ON asset.id = asset_face."assetId"
    WHERE person."faceAssetId" = asset_face.id
      AND (
        asset."ownerId" != person."ownerId"
        OR asset.visibility::text NOT IN ('timeline', 'archive')
        OR asset."deletedAt" IS NOT NULL
        OR asset_face."deletedAt" IS NOT NULL
        OR asset_face."isVisible" IS NOT TRUE
      )
  `.execute(db);
  await sql`
    DELETE FROM asset_face
    USING asset
    WHERE asset.id = asset_face."assetId"
      AND asset.visibility::text = 'locked'
  `.execute(db);
  await sql`
    UPDATE asset_job_status
    SET "facesRecognizedAt" = NULL
    FROM asset
    WHERE asset.id = asset_job_status."assetId"
      AND asset.visibility::text = 'locked'
      AND asset_job_status."facesRecognizedAt" IS NOT NULL
  `.execute(db);
}

export async function down(): Promise<void> {}
