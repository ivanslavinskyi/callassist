import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, expect, it } from "vitest";
import postgres from "postgres";
import { isolatedTestDatabase } from "../db/isolated-test-database";
import { PostgresContentRepository } from "./postgres-content-repository";
import { seededContentPages, seededEditorialCollections } from "./seed-content";

// Reproduce the observed production layout, which intentionally differs from seeds.
const order = ["hero", "problem", "use_cases", "example", "how_it_works", "safety_privacy", "languages", "faq", "cta"];
const database = isolatedTestDatabase();
let sql: postgres.Sql;
let repository: PostgresContentRepository;

beforeAll(async () => {
  await database.setup();
  sql = postgres(database.url, { max: 1 });
  repository = new PostgresContentRepository(database.url);
  await repository.initializeSeedContent(seededContentPages.map(page => ({
    ...page, sections: page.key === "support"
      ? page.sections.filter(section => !section.links?.some(link => link.kind === "email" && link.address === "info@shprohli.ch"))
      : page.sections
  })));
  await repository.initializeSeedEditorialCollections(seededEditorialCollections);
  const [landing] = await sql`SELECT * FROM content_editorial_revisions WHERE collection_id=(SELECT id FROM content_editorial_collections WHERE key='landing') ORDER BY revision_number DESC LIMIT 1`;
  const snapshot = landing!.snapshot.map((block: { blockType: string }) => ({
    ...block, sortOrder: order.indexOf(block.blockType), enabled: block.blockType !== "languages"
  }));
  // A saved draft must also remain byte-for-byte unchanged by deployment/startup.
  for (const [number, status] of [[2, "published"], [3, "draft"]] as const) {
    await sql`INSERT INTO content_editorial_revisions(id,collection_id,revision_number,status,snapshot,created_by_user_id,created_at,updated_at,published_at,required_locales)
      VALUES(gen_random_uuid(),${landing!.collection_id},${number},${status},${sql.json(snapshot)},NULL,now(),now(),${status === "published" ? new Date() : null},${sql.json(landing!.required_locales)})`;
  }
});

afterAll(async () => {
  await repository?.close();
  await sql?.end();
  await database.teardown();
});

it("preserves published and draft landing layout through support migration and repeated startup", async () => {
  const editorialBefore = await sql`SELECT * FROM content_editorial_revisions ORDER BY id`;
  const collectionsBefore = await sql`SELECT * FROM content_editorial_collections ORDER BY id`;
  const migration = await readFile(new URL("../db/migrations/0117_support_general_contact.sql", import.meta.url), "utf8");
  await sql.begin(tx => tx.unsafe(migration));
  for (let startup = 0; startup < 2; startup++) {
    await repository.initializeSeedContent(seededContentPages);
    await repository.initializeSeedEditorialCollections(seededEditorialCollections);
  }
  expect(await sql`SELECT * FROM content_editorial_revisions ORDER BY id`).toEqual(editorialBefore);
  expect(await sql`SELECT * FROM content_editorial_collections ORDER BY id`).toEqual(collectionsBefore);
  for (const locale of ["de", "en", "fr", "it", "rm", "ru", "uk"]) {
    const landing = await repository.getPublishedLanding(locale);
    expect(landing!.blocks.map(block => block.blockType)).toEqual(order.filter(type => type !== "languages"));
  }
  const contacts = await sql`SELECT l.locale FROM content_page_revision_localizations l
    JOIN content_page_revisions r ON r.id=l.revision_id JOIN content_pages p ON p.id=r.page_id
    WHERE p.key='support' AND r.revision_number=(SELECT max(revision_number) FROM content_page_revisions WHERE page_id=p.id AND status='published')
      AND l.sections @> '[{"links":[{"kind":"email","address":"info@shprohli.ch"}]}]'::jsonb`;
  expect(contacts).toHaveLength(7);
});
