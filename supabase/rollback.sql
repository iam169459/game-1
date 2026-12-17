-- Reverse of schema.sql. Run to remove the Device Tycoon cloud schema.
-- This deletes cloud save data; take a database dump first.

drop table if exists public.simulation_ticks cascade;
drop table if exists public.simulation_events cascade;
drop table if exists public.backup_records cascade;
drop table if exists public.companies cascade;
drop table if exists public.profiles cascade;

drop trigger if exists on_auth_user_login on auth.users;
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.touch_last_login();
drop function if exists public.handle_new_user();
drop function if exists public.admin_stats();
