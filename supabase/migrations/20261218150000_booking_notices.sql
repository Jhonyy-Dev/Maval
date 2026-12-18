-- Booking requests reach the owner's WhatsApp at once (the `visits` feed reads them), with the visit they came from.
alter table public.bookings add column if not exists notified boolean not null default false;
alter table public.bookings add column if not exists visit_id uuid;
alter table public.bookings add column if not exists lang text;
-- Bookings made before this change were already seen in the exit notices.
update public.bookings set notified = true where created_at < now() - interval '2 hours';
