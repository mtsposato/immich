import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`
    DELETE FROM face_search
    USING asset_face
    WHERE face_search."faceId" = asset_face.id
      AND asset_face."deletedAt" IS NOT NULL
  `.execute(db);
  await sql`UPDATE asset_face SET "personGroupId" = NULL WHERE "deletedAt" IS NOT NULL`.execute(db);
}

export async function down(): Promise<void> {
}
