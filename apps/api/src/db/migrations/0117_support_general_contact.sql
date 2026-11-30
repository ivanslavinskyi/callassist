-- Add general enquiries without rewriting historical publications or other content.
-- Fresh installations receive the same section from seed-content.
CREATE OR REPLACE FUNCTION pg_temp.support_general_contact(sections jsonb, locale text)
RETURNS jsonb LANGUAGE sql AS $function$
  SELECT CASE
    WHEN NOT ($copy${"de":{"heading":"Allgemeine Fragen","paragraphs":["Für allgemeine Fragen zu Shprohli kontaktieren Sie uns per E-Mail."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]},"en":{"heading":"General enquiries","paragraphs":["For general questions about Shprohli, contact us by email."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]},"fr":{"heading":"Questions générales","paragraphs":["Pour toute question générale sur Shprohli, contactez-nous par e-mail."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]},"it":{"heading":"Domande generali","paragraphs":["Per domande generali su Shprohli, contattaci via e-mail."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]},"rm":{"heading":"Dumondas generalas","paragraphs":["Per dumondas generalas davart Shprohli ans contactai per e-mail."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]},"ru":{"heading":"Общие вопросы","paragraphs":["По общим вопросам о Shprohli напишите нам на электронную почту."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]},"uk":{"heading":"Загальні питання","paragraphs":["Із загальних питань про Shprohli напишіть нам на електронну пошту."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]}}$copy$::jsonb ? locale)
      OR EXISTS (SELECT 1 FROM jsonb_array_elements(sections) s,
        jsonb_array_elements(COALESCE(s->'links','[]'::jsonb)) l
        WHERE l->>'kind'='email' AND l->>'address'='info@shprohli.ch')
    THEN sections
    ELSE sections || jsonb_build_array($copy${"de":{"heading":"Allgemeine Fragen","paragraphs":["Für allgemeine Fragen zu Shprohli kontaktieren Sie uns per E-Mail."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]},"en":{"heading":"General enquiries","paragraphs":["For general questions about Shprohli, contact us by email."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]},"fr":{"heading":"Questions générales","paragraphs":["Pour toute question générale sur Shprohli, contactez-nous par e-mail."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]},"it":{"heading":"Domande generali","paragraphs":["Per domande generali su Shprohli, contattaci via e-mail."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]},"rm":{"heading":"Dumondas generalas","paragraphs":["Per dumondas generalas davart Shprohli ans contactai per e-mail."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]},"ru":{"heading":"Общие вопросы","paragraphs":["По общим вопросам о Shprohli напишите нам на электронную почту."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]},"uk":{"heading":"Загальні питання","paragraphs":["Із загальних питань про Shprohli напишіть нам на електронну пошту."],"bullets":[],"links":[{"kind":"email","label":"info@shprohli.ch","address":"info@shprohli.ch"}]}}$copy$::jsonb -> locale)
  END;
$function$;

DO $migration$
DECLARE page record; revision record; next_id uuid; next_number integer;
BEGIN
  LOCK TABLE content_page_revisions, content_page_revision_localizations IN SHARE ROW EXCLUSIVE MODE;
  FOR page IN SELECT * FROM content_pages WHERE key='support' LOOP
    SELECT * INTO revision FROM content_page_revisions
      WHERE page_id=page.id AND status='published' ORDER BY revision_number DESC LIMIT 1;
    IF FOUND AND EXISTS (SELECT 1 FROM content_page_revision_localizations
      WHERE revision_id=revision.id AND sections<>pg_temp.support_general_contact(sections,locale)) THEN
      next_id := gen_random_uuid();
      SELECT max(revision_number)+1 INTO next_number FROM content_page_revisions WHERE page_id=page.id;
      INSERT INTO content_page_revisions(id,page_id,revision_number,status,requires_reacceptance,created_by_user_id,created_at,updated_at,published_at,required_locales)
        VALUES(next_id,page.id,next_number,'published',false,NULL,now(),now(),now(),revision.required_locales);
      INSERT INTO content_page_revision_localizations(id,revision_id,locale,title,summary,sections,seo_title,seo_description,source_revision_number,created_at,updated_at)
        SELECT gen_random_uuid(),next_id,locale,title,summary,pg_temp.support_general_contact(sections,locale),seo_title,seo_description,next_number,now(),now()
        FROM content_page_revision_localizations WHERE revision_id=revision.id;
      UPDATE content_pages SET updated_at=now() WHERE id=page.id;
    END IF;
    -- Preserve existing draft edits and add only the missing contact section.
    UPDATE content_page_revision_localizations l
      SET sections=pg_temp.support_general_contact(l.sections,l.locale),updated_at=now()
      FROM content_page_revisions r
      WHERE r.id=l.revision_id AND r.page_id=page.id AND r.status='draft'
        AND l.sections<>pg_temp.support_general_contact(l.sections,l.locale);
  END LOOP;
END;
$migration$;
