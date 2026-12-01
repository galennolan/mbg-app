-- ============================================================
-- Migrasi: RPC Admin Reset Password Petugas (Super Admin Only)
-- Memungkinkan Super Admin mereset password akun petugas langsung
-- dari menu Kelola Pengguna (/admin/pengguna) termasuk akun email internal.
-- ============================================================

create extension if not exists pgcrypto;

create or replace function public.admin_reset_user_password(
  target_user_id uuid,
  new_password text
)
returns void
language plpgsql
security definer
set search_path = public, auth, extensions
as $$ 
begin
  if not public.is_super_admin() then
    raise exception 'Hanya Super Admin yang dapat mereset kata sandi pengguna lain.';
  end if;

  if new_password is null or length(trim(new_password)) < 6 then
    raise exception 'Kata sandi baru minimal 6 karakter.';
  end if;

  update auth.users
  set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf', 10)),
      email_confirmed_at = coalesce(email_confirmed_at, now()),
      updated_at = now()
  where id = target_user_id;

  if not found then
    raise exception 'Akun auth.users dengan ID tersebut tidak ditemukan.';
  end if;
end;
$$;

revoke all on function public.admin_reset_user_password(uuid, text) from public;
grant execute on function public.admin_reset_user_password(uuid, text) to authenticated;
