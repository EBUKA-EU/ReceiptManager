-- Make Storage itself refuse files that are too big or of the wrong type. The
-- app already checks both, but a signed-in user can also upload straight to
-- their own Storage folder without going through the app.
--
-- Keep these in step with the limits in app/api/receipts and the avatar routes.
-- Files that are already stored are not changed.

begin;

update storage.buckets
set file_size_limit = 5242880, -- 5 MB
    allowed_mime_types = array['image/jpeg', 'image/png', 'application/pdf']
where id = 'receipts-private';

update storage.buckets
set file_size_limit = 2097152, -- 2 MB
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/gif', 'image/webp']
where id = 'avatars';

commit;
