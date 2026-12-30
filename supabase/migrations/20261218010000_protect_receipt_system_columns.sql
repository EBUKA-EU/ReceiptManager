-- Stop users from changing the fields of a receipt that the system or an
-- admin controls.
--
-- The "Users can update own receipts" and "Users can create own receipts"
-- policies limit WHICH ROWS a user can write, but not WHICH COLUMNS. Through
-- the Supabase API a signed-in user could therefore:
--   - mark their own receipt as validated (validation_status, validation_reason,
--     validated_at, ai_extracted_data);
--   - undo an admin's soft delete, or soft-delete in an admin's name
--     (deleted_at, deleted_by, delete_reason);
--   - move created_at back in time, which skips the upload cooldown and the
--     monthly receipt limit, as both count receipts by created_at.
--
-- A column REVOKE (as used for profiles) cannot be used here: admins
-- soft-delete and restore receipts with their own session, which has the same
-- database role as a normal user. This trigger checks the caller's app role.
--
-- Only requests made with a user's session (the authenticated and anon roles)
-- are restricted. The service role key, the SQL editor and other SECURITY
-- DEFINER functions are not affected.

begin;

create or replace function public.protect_receipt_system_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    -- New receipts from a user's session always start unvalidated and live.
    -- The server saves AI results with the service role.
    new.validation_status := 'pending';
    new.validation_reason := null;
    new.validated_at := null;
    new.ai_extracted_data := '{}'::jsonb;
    new.deleted_at := null;
    new.deleted_by := null;
    new.delete_reason := null;
    new.created_at := now();
    return new;
  end if;

  -- UPDATE: these never change through a user's session, admins included.
  if new.id is distinct from old.id
     or new.user_id is distinct from old.user_id
     or new.created_at is distinct from old.created_at
     or new.validation_status is distinct from old.validation_status
     or new.validation_reason is distinct from old.validation_reason
     or new.validated_at is distinct from old.validated_at
     or new.ai_extracted_data is distinct from old.ai_extracted_data then
    raise exception 'This receipt field cannot be changed.'
      using errcode = '42501';
  end if;

  if public.authorize('receipts.update.all') then
    -- Admins may soft-delete and restore, but only in their own name.
    if new.deleted_by is distinct from old.deleted_by
       and new.deleted_by is not null
       and new.deleted_by is distinct from auth.uid() then
      raise exception 'deleted_by must be the admin making the change.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  -- Normal users: soft delete is admin-only, and a receipt an admin removed
  -- cannot be edited.
  if new.deleted_at is distinct from old.deleted_at
     or new.deleted_by is distinct from old.deleted_by
     or new.delete_reason is distinct from old.delete_reason then
    raise exception 'Only an admin can delete or restore a receipt.'
      using errcode = '42501';
  end if;

  if old.deleted_at is not null then
    raise exception 'This receipt was removed by an admin and cannot be edited.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists protect_receipt_system_columns_before_write on public.receipts;
create trigger protect_receipt_system_columns_before_write
  before insert or update on public.receipts
  for each row
  execute function public.protect_receipt_system_columns();

commit;
