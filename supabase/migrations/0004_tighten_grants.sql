-- Signed-in-only and admin-only functions: not callable by visitors
revoke execute on function public.is_admin() from anon;
revoke execute on function public.gen_code(int) from anon, authenticated;
revoke execute on function public.create_my_card(text) from anon;
revoke execute on function public.claim_card(text) from anon;
revoke execute on function public.assign_card(text, uuid, uuid, text) from anon;
revoke execute on function public.release_card(text) from anon;
revoke execute on function public.admin_create_cards(int, uuid) from anon;
revoke execute on function public.admin_stats() from anon;
alter function public.touch_updated_at() set search_path = public;
alter function public.lock_profile_owner() set search_path = public;
