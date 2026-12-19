-- Restore < and > in text saved while the app HTML-encoded them.
--
-- Until this change, the server's text sanitizer stored "<" as "&lt;" and ">"
-- as "&gt;", so they showed up encoded in the app and in exports. New text is
-- now stored as typed (React escapes it when displaying). This turns the
-- encoded characters already in the database back into < and >.
--
-- Only rows that contain an encoded bracket are touched. "&" itself was never
-- encoded, so no other text changes. Safe to run more than once.

begin;

update public.receipts
set
  merchant_name = replace(replace(merchant_name, '&lt;', '<'), '&gt;', '>'),
  category = replace(replace(category, '&lt;', '<'), '&gt;', '>'),
  notes = replace(replace(notes, '&lt;', '<'), '&gt;', '>')
where merchant_name ~ '&(lt|gt);'
   or category ~ '&(lt|gt);'
   or notes ~ '&(lt|gt);';

update public.contact_messages
set
  name = replace(replace(name, '&lt;', '<'), '&gt;', '>'),
  message = replace(replace(message, '&lt;', '<'), '&gt;', '>')
where name ~ '&(lt|gt);'
   or message ~ '&(lt|gt);';

update public.team_members
set
  display_name = replace(replace(display_name, '&lt;', '<'), '&gt;', '>'),
  title = replace(replace(title, '&lt;', '<'), '&gt;', '>'),
  bio = replace(replace(bio, '&lt;', '<'), '&gt;', '>')
where display_name ~ '&(lt|gt);'
   or title ~ '&(lt|gt);'
   or bio ~ '&(lt|gt);';

update public.profiles
set full_name = replace(replace(full_name, '&lt;', '<'), '&gt;', '>')
where full_name ~ '&(lt|gt);';

commit;
