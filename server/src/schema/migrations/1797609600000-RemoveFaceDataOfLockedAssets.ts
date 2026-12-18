import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    WITH reset AS (
      UPDATE person
      SET "faceAssetId" = NULL, "thumbnailPath" = ''
      FROM (
        SELECT person."ownerId", person."personGroupId", person."thumbnailPath"
        FROM person
        LEFT JOIN asset_face ON asset_face.id = person."faceAssetId"
        LEFT JOIN asset ON asset.id = asset_face."assetId"
        WHERE (person."faceAssetId" IS NULL AND person."thumbnailPath" != '')
          OR asset."ownerId" != person."ownerId"
          OR asset.visibility::text NOT IN ('timeline', 'archive')
          OR asset."deletedAt" IS NOT NULL
          OR asset."isOffline"
      ) AS previous
      WHERE person."ownerId" = previous."ownerId"
        AND person."personGroupId" = previous."personGroupId"
      RETURNING previous."thumbnailPath"
    )
    INSERT INTO system_metadata ("key", "value")
    SELECT 'person-thumbnail-cleanup', jsonb_build_object('paths', jsonb_agg(reset."thumbnailPath"))
    FROM reset
    WHERE reset."thumbnailPath" != ''
    HAVING count(*) > 0
    ON CONFLICT ("key") DO UPDATE
    SET "value" = jsonb_build_object('paths', (system_metadata."value" -> 'paths') || (EXCLUDED."value" -> 'paths'))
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
  `.execute(db);
}

export async function down(): Promise<void> {}
