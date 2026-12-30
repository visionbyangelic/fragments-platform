-- 022: reactions off by default for new walls (30 Dec 2026).
--
-- Angelic's call: a new wall starts quiet, no likes or
-- reactions until the owner turns them on in the gate.
-- Changing the column default only affects rows inserted
-- after this runs; every existing wall keeps exactly the
-- setting it already has. The app also writes false
-- explicitly at creation, so this is the backstop for any
-- other insert path.

alter table public.profiles
  alter column reactions_enabled set default false;
