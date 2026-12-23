create table if not exists public.user_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  name text not null default '',
  avatar_id text,
  updated_at timestamptz not null default now()
);

create table if not exists public.game_groups (
  id uuid primary key default gen_random_uuid(),
  host_user_id uuid not null references auth.users(id) on delete cascade,
  invite_code text not null unique,
  game_key text not null default 'blobfahrer',
  status text not null default 'lobby' check (status in ('lobby', 'playing', 'finished')),
  game_state jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.game_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.game_groups(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  avatar_id text,
  is_host boolean not null default false,
  joined_at timestamptz not null default now(),
  unique (group_id, user_id)
);

-- Only authenticated members can read their room. Invitation codes are
-- capabilities; guests must explicitly join through an authenticated RPC.
-- The script is idempotent and can also migrate the original schema.
create schema if not exists blobba_private;
revoke all on schema blobba_private from public;
grant usage on schema blobba_private to authenticated;

create or replace function blobba_private.is_game_member(room_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.game_members
    where group_id = room_id and user_id = (select auth.uid())
  );
$$;

create or replace function blobba_private.is_game_host(room_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.game_groups
    where id = room_id and host_user_id = (select auth.uid())
  );
$$;

revoke all on function blobba_private.is_game_member(uuid) from public, anon;
revoke all on function blobba_private.is_game_host(uuid) from public, anon;
grant execute on function blobba_private.is_game_member(uuid), blobba_private.is_game_host(uuid) to authenticated;

alter table public.user_profiles enable row level security;
alter table public.game_groups enable row level security;
alter table public.game_members enable row level security;

-- Remove the original broad read/insert rules.
drop policy if exists "profiles own read" on public.user_profiles;
drop policy if exists "profiles own upsert" on public.user_profiles;
drop policy if exists "groups authenticated read" on public.game_groups;
drop policy if exists "groups authenticated insert" on public.game_groups;
drop policy if exists "groups host update" on public.game_groups;
drop policy if exists "groups member read" on public.game_groups;
drop policy if exists "groups participant update" on public.game_groups;
drop policy if exists "members group read" on public.game_members;
drop policy if exists "members self insert" on public.game_members;
drop policy if exists "members self or host delete" on public.game_members;

revoke all on public.user_profiles, public.game_groups, public.game_members from anon, authenticated;
grant select, insert, update on public.user_profiles to authenticated;
grant select on public.game_groups, public.game_members to authenticated;
grant update(status, game_state, updated_at) on public.game_groups to authenticated;
grant delete on public.game_members to authenticated;

create policy "profiles own read" on public.user_profiles
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "profiles own upsert" on public.user_profiles
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "groups member read" on public.game_groups
  for select to authenticated using (
    host_user_id = (select auth.uid()) or blobba_private.is_game_member(id)
  );
-- Host starts/finishes the game and repairs departures; the active player can
-- also advance state. Column grants prevent changing host or invitation code.
-- Access to the old row is checked before a turn moves to another player.
create policy "groups participant update" on public.game_groups
  for update to authenticated using (
    host_user_id = (select auth.uid()) or (
      blobba_private.is_game_member(id) and status = 'playing' and
      coalesce(game_state->'players', game_state->'gamePlayers')
        -> (game_state->>'currentPlayerIndex')::integer ->> 'id' = (select auth.uid())::text
    )
  ) with check (host_user_id = (select auth.uid()) or blobba_private.is_game_member(id));

create policy "members group read" on public.game_members
  for select to authenticated using (blobba_private.is_game_member(group_id) or blobba_private.is_game_host(group_id));

create policy "members self or host delete" on public.game_members
  for delete to authenticated using (
    (select auth.uid()) = user_id and not blobba_private.is_game_host(group_id)
    or blobba_private.is_game_host(group_id) and (select auth.uid()) <> user_id
  );

-- Creating a lobby and joining it are atomic and trust only auth.uid(), not a
-- host flag or user id supplied by a browser.
-- Both design collections are valid stable avatar IDs. Validate before
-- inserting a new member; never change legacy members or hybrid roster slots.
create or replace function blobba_private.valid_avatar_id(p_avatar_id text)
returns boolean language sql immutable set search_path=''
as $$
  select coalesce(p_avatar_id = any(array[
    'octi-classic', 'octi-cowboy', 'octi-pirate', 'octi-monkey', 'octi-astronaut',
    'octi-knight', 'octi-wizard', 'octi-surfer', 'octi-chef', 'octi-ninja',
    'octi-robot', 'octi-detective', 'octi-dj', 'octi-viking', 'octi-king',
    'octi-gamer', 'octi-skeleton', 'octi-explorer', 'octi-disco', 'octi-dragon',
    'bier', 'shot', 'becher', 'cocktail', 'whisky',
    'wein', 'champagner', 'wuerfel', 'bierpong'
  ]::text[]),false);
$$;
revoke all on function blobba_private.valid_avatar_id(text) from public,anon,authenticated;

create or replace function public.blobba_create_group(p_game_key text, p_name text, p_avatar_id text)
returns public.game_groups language plpgsql security definer set search_path = ''
as $$
declare room public.game_groups;
begin
  if auth.uid() is null then raise exception 'Anmeldung erforderlich'; end if;
  if p_game_key not in ('blobfahrer', 'klatschen') then raise exception 'Unbekanntes Spiel'; end if;
  if not blobba_private.valid_avatar_id(p_avatar_id) then raise exception 'Bitte wähle ein gültiges Profilbild.'; end if;
  insert into public.game_groups(host_user_id, invite_code, game_key, status)
  values (auth.uid(), upper(left(replace(gen_random_uuid()::text, '-', ''),16)), p_game_key, 'lobby')
  returning * into room;
  insert into public.game_members(group_id,user_id,name,avatar_id,is_host)
  values (room.id,auth.uid(),left(coalesce(nullif(btrim(p_name), ''),'Spieler'),24),left(p_avatar_id,80),true);
  return room;
end;
$$;

create or replace function public.blobba_join_group(p_invite_code text, p_name text, p_avatar_id text)
returns public.game_groups language plpgsql security definer set search_path = ''
as $$
declare room public.game_groups;
begin
  if auth.uid() is null then raise exception 'Anmeldung erforderlich'; end if;
  select * into room from public.game_groups
    where invite_code=upper(btrim(p_invite_code)) for update;
  if not found then raise exception 'Gruppe nicht gefunden'; end if;
  -- Reconnects do not change the stored identity, even in old rooms with
  -- null or duplicate avatars. All new joins serialize on the same group row.
  if blobba_private.is_game_member(room.id) then return room; end if;
  if room.status <> 'lobby' then
    raise exception 'Das Spiel hat bereits begonnen oder ist beendet';
  end if;
  if (select count(*) from public.game_members where group_id=room.id) >= 20 then
    raise exception 'Die Gruppe ist voll';
  end if;
  if not blobba_private.valid_avatar_id(p_avatar_id) then
    raise exception 'Bitte wähle ein gültiges Profilbild.';
  end if;
  if exists(select 1 from public.game_members where group_id=room.id and avatar_id=p_avatar_id) then
    raise exception 'Dieses Profilbild ist bereits vergeben. Wähle ein anderes.';
  end if;
  insert into public.game_members(group_id,user_id,name,avatar_id,is_host)
  values (room.id,auth.uid(),left(coalesce(nullif(btrim(p_name), ''),'Spieler'),24),p_avatar_id,room.host_user_id=auth.uid());
  return room;
end;
$$;

revoke all on function public.blobba_create_group(text,text,text) from public, anon;
revoke all on function public.blobba_join_group(text,text,text) from public, anon;
grant execute on function public.blobba_create_group(text,text,text), public.blobba_join_group(text,text,text) to authenticated;

-- A leaving host passes ownership to the earliest remaining member. The
-- group is marked finished if no members remain. This is serialized with join.
create or replace function public.blobba_leave_group(p_group_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare room public.game_groups;
next_host uuid;
begin
  if auth.uid() is null then raise exception 'Anmeldung erforderlich'; end if;
  select * into room from public.game_groups where id=p_group_id for update;
  if not found or not blobba_private.is_game_member(p_group_id) then return; end if;
  delete from public.game_members where group_id=p_group_id and user_id=auth.uid();
  if room.host_user_id=auth.uid() then
    select user_id into next_host from public.game_members where group_id=p_group_id
      order by joined_at, id limit 1;
    if next_host is null then
      update public.game_groups set status='finished', game_state=null, updated_at=now() where id=p_group_id;
    else
      update public.game_groups set host_user_id=next_host,updated_at=now() where id=p_group_id;
      update public.game_members set is_host=true where group_id=p_group_id and user_id=next_host;
    end if;
  end if;
end;
$$;
revoke all on function public.blobba_leave_group(uuid) from public, anon;
grant execute on function public.blobba_leave_group(uuid) to authenticated;

-- Trigger a room event when membership changes, including DELETEs (Realtime
-- DELETE filters can't reliably be scoped by the deleted row's group_id).
create or replace function blobba_private.touch_game_group()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.game_groups set updated_at=now() where id=coalesce(new.group_id,old.group_id);
  return null;
end;
$$;
revoke all on function blobba_private.touch_game_group() from public, anon, authenticated;
drop trigger if exists blobba_members_changed on public.game_members;
create trigger blobba_members_changed after insert or update or delete on public.game_members
for each row execute function blobba_private.touch_game_group();

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='game_groups') then
    alter publication supabase_realtime add table public.game_groups;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='game_members') then
    alter publication supabase_realtime add table public.game_members;
  end if;
end $$;
-- A game player (slot) is distinct from the account/device controlling it.
alter table public.game_groups add column if not exists is_hybrid boolean not null default false;
alter table public.game_groups add column if not exists offline_recipient_user_id uuid references auth.users(id) on delete set null;
alter table public.game_members add column if not exists slot_id text;
update public.game_members set slot_id=user_id::text where slot_id is null;
create unique index if not exists blobba_unique_controlled_slot on public.game_members(group_id,slot_id);
create or replace function blobba_private.default_member_slot() returns trigger
language plpgsql set search_path='' as $$
begin
  if new.slot_id is null then new.slot_id:=new.user_id::text; end if;
  return new;
end; $$;
revoke all on function blobba_private.default_member_slot() from public,anon,authenticated;
drop trigger if exists blobba_member_slot on public.game_members;
create trigger blobba_member_slot before insert on public.game_members
for each row execute function blobba_private.default_member_slot();

create or replace function blobba_private.slot_controller(p_group_id uuid,p_slot text)
returns uuid language sql stable security definer set search_path='' as $$
  select coalesce((select user_id from public.game_members where group_id=p_group_id and slot_id=p_slot),
    (select host_user_id from public.game_groups where id=p_group_id and is_hybrid));
$$;
revoke all on function blobba_private.slot_controller(uuid,text) from public,anon,authenticated;
-- Blobben privacy: the shared row and Realtime payload contain no drawn card.
-- Full state lives in a non-exposed schema; only the current player receives
-- the active card, and only the owner receives the text of a secret mission.
create table if not exists blobba_private.klatschen_states (
  group_id uuid primary key references public.game_groups(id) on delete cascade,
  state jsonb not null
);
alter table blobba_private.klatschen_states enable row level security;
revoke all on blobba_private.klatschen_states from public, anon, authenticated;

create or replace function blobba_private.blobben_view(s jsonb, viewer text, previous_public jsonb default null)
returns jsonb language plpgsql stable set search_path = ''
as $$
declare
  actor text := s->'players'->((s->>'currentPlayerIndex')::integer)->>'id';
  controlling boolean := coalesce(actor = viewer,false);
  roster jsonb;
  visible_deck jsonb;
  result jsonb := s;
begin
  if s is null then return null; end if;
  select coalesce(jsonb_agg(case when controlling and s->>'phase'='turn' and ord-1=(s->>'drawIndex')::integer
    then card else '"hidden"'::jsonb end order by ord),'[]'::jsonb)
    into visible_deck from jsonb_array_elements(s->'deck') with ordinality as d(card,ord);
  result := jsonb_set(result,'{deck}',visible_deck);
  -- During an open card the public stats stay at the pre-draw values,
  -- so a newly collected effect icon does not give the card away.
  select coalesce(jsonb_agg(
    case when p->>'id'=viewer then p
      when jsonb_typeof(p->'detectiveTask')='object' then jsonb_set(p,'{detectiveTask,task}','""'::jsonb)
      else p end order by ord),'[]'::jsonb)
  into roster
  from jsonb_array_elements(
    case when not controlling and s->>'phase'='card' and previous_public ? 'players'
      then previous_public->'players' else s->'players' end
  ) with ordinality as members(p,ord);
  result := jsonb_set(result,'{players}',roster);
  -- IDs themselves can identify a secret task.
  result := jsonb_set(result,'{usedDetectiveTaskIds}','[]'::jsonb);
  if not controlling then
    result := result || '{"currentCardId":null,"selectedTargetIndex":null,"currentDetectiveTask":null,"currentMindReadingQuestion":null,"openedDetectiveTask":false,"openedHeldCardId":null,"openedHeldCardOwnerId":null,"usedVoteCardIds":[],"usedMindReadingQuestionIds":[]}'::jsonb;
  end if;
  return result;
end;
$$;
revoke all on function blobba_private.blobben_view(jsonb,text,jsonb) from public, anon, authenticated;

-- Existing Blobben rooms (if any) are moved without exposing their state.
insert into blobba_private.klatschen_states(group_id,state)
select id,game_state from public.game_groups
where game_key='klatschen' and game_state is not null
on conflict (group_id) do nothing;
update public.game_groups g set game_state=blobba_private.blobben_view(p.state,null,g.game_state)
from blobba_private.klatschen_states p
where g.id=p.group_id and g.game_state is not null and g.offline_recipient_user_id is null;

-- Preserve the existing Busfahrer API; direct Blobben writes are forbidden.
drop policy if exists "groups participant update" on public.game_groups;
create policy "groups participant update" on public.game_groups
for update to authenticated using (
  game_key <> 'klatschen' and (
    host_user_id=(select auth.uid()) or (
      blobba_private.is_game_member(id) and status='playing' and
      game_state->'gamePlayers'->((game_state->>'currentPlayerIndex')::integer)->>'id'=(select auth.uid())::text
    )
  )
) with check (game_key <> 'klatschen' and (host_user_id=(select auth.uid()) or blobba_private.is_game_member(id)));

create or replace function public.blobba_get_group(p_group_id uuid)
returns public.game_groups language plpgsql stable security definer set search_path=''
as $$
declare room public.game_groups; full_state jsonb; actor text; viewer text;
begin
  if auth.uid() is null or not blobba_private.is_game_member(p_group_id) then raise exception 'Kein Zugriff'; end if;
  select * into room from public.game_groups where id=p_group_id;
  if room.game_key='klatschen' and room.game_state is not null and room.offline_recipient_user_id is null then
    select state into full_state from blobba_private.klatschen_states where group_id=p_group_id;
    actor := full_state->'players'->((full_state->>'currentPlayerIndex')::integer)->>'id';
    select slot_id into viewer from public.game_members where group_id=p_group_id and user_id=auth.uid();
    if blobba_private.slot_controller(p_group_id,actor)=auth.uid() then viewer:=actor; end if;
    room.game_state := blobba_private.blobben_view(full_state,viewer,room.game_state);
  end if;
  return room;
end;
$$;
revoke all on function public.blobba_get_group(uuid) from public, anon;
grant execute on function public.blobba_get_group(uuid) to authenticated;

create or replace function public.blobba_update_blobben(p_group_id uuid,p_game_state jsonb,p_status text)
returns void language plpgsql security definer set search_path=''
as $$
declare
  room public.game_groups;
  old_s jsonb;
  new_s jsonb := p_game_state;
  actor text;
  next_roster jsonb;
  next_index integer;
  is_host boolean;
  fresh boolean; actor_controller uuid;
begin
  if auth.uid() is null or not blobba_private.is_game_member(p_group_id) then raise exception 'Kein Zugriff'; end if;
  select * into room from public.game_groups where id=p_group_id for update;
  if room.game_key<>'klatschen' then raise exception 'Falsches Spiel'; end if;
  select state into old_s from blobba_private.klatschen_states where group_id=p_group_id;
  actor := old_s->'players'->((old_s->>'currentPlayerIndex')::integer)->>'id';
  is_host := room.host_user_id=auth.uid();
  actor_controller := blobba_private.slot_controller(p_group_id,actor);
  if room.offline_recipient_user_id is not null then raise exception 'Die Runde wurde offline übernommen'; end if;
  new_s := new_s - 'offlineTransferSlotId' - 'offlineTransferUserId';
  fresh := coalesce((new_s->>'drawIndex')::integer=0 and new_s->>'phase'='turn' and
    (room.status<>'playing' or (old_s->>'drawIndex')::integer>0),false);
  if p_game_state is null then
    -- Host repairs departures using the actual server state, never a masked copy.
    if not is_host or room.is_hybrid or room.status<>'playing' or old_s is null then raise exception 'Kein Zugriff'; end if;
    select coalesce(jsonb_agg(p order by ord),'[]'::jsonb) into next_roster
      from jsonb_array_elements(old_s->'players') with ordinality as r(p,ord)
      where exists(select 1 from public.game_members m where m.group_id=p_group_id and m.slot_id=p->>'id');
    if jsonb_array_length(next_roster)=0 or jsonb_array_length(next_roster)=jsonb_array_length(old_s->'players') then return; end if;
    select (ord-1)::integer into next_index from jsonb_array_elements(next_roster) with ordinality as r(p,ord) where p->>'id'=actor;
    new_s := jsonb_set(old_s,'{players}',next_roster);
    if next_index is null then
      next_index := least((old_s->>'currentPlayerIndex')::integer,jsonb_array_length(next_roster)-1);
      new_s := new_s || '{"phase":"turn","currentCardId":null,"drawnSlot":null,"selectedTargetIndex":null,"currentDetectiveTask":null,"currentMindReadingQuestion":null,"openedDetectiveTask":false,"openedHeldCardId":null,"openedHeldCardOwnerId":null,"usedCardsReviewPending":false,"detectiveReviewPending":false}'::jsonb;
    end if;
    new_s := jsonb_set(new_s,'{currentPlayerIndex}',to_jsonb(next_index));
    p_status := room.status;
  elsif fresh then
    if not is_host then raise exception 'Nur der Host darf starten'; end if;
    -- The host creates the deck composition; the server shuffles its order.
    select jsonb_set(new_s,'{deck}',coalesce(jsonb_agg(c order by random()),'[]'::jsonb))
      into new_s from jsonb_array_elements(new_s->'deck') c;
  else
    if old_s is null or room.status<>'playing' or actor_controller is distinct from auth.uid()
      then raise exception 'Du bist nicht dran'; end if;
    new_s := jsonb_set(new_s,'{deck}',old_s->'deck');
    -- Other players' mission texts were deliberately hidden in this player's
    -- snapshot. Preserve them while accepting their updated countdowns.
    select jsonb_agg(case when p->>'id'<>actor and jsonb_typeof(p->'detectiveTask')='object'
      and jsonb_typeof(old_p->'detectiveTask')='object'
      then jsonb_set(p,'{detectiveTask,task}',old_p->'detectiveTask'->'task') else p end order by ord)
    into next_roster
    from jsonb_array_elements(new_s->'players') with ordinality as r(p,ord)
    left join lateral (select q as old_p from jsonb_array_elements(old_s->'players') q where q->>'id'=p->>'id') prior on true;
    new_s := jsonb_set(new_s,'{players}',next_roster);
    new_s := jsonb_set(new_s,'{usedDetectiveTaskIds}',coalesce(old_s->'usedDetectiveTaskIds','[]'::jsonb)||coalesce(new_s->'usedDetectiveTaskIds','[]'::jsonb));
  end if;
  if p_status not in ('playing','finished') or new_s is null then raise exception 'Ungültiger Spielstand'; end if;
  insert into blobba_private.klatschen_states(group_id,state) values(p_group_id,new_s)
    on conflict(group_id) do update set state=excluded.state;
  update public.game_groups set status=p_status,game_state=blobba_private.blobben_view(new_s,null,room.game_state),updated_at=now()
    where id=p_group_id;
end;
$$;
revoke all on function public.blobba_update_blobben(uuid,jsonb,text) from public, anon;
grant execute on function public.blobba_update_blobben(uuid,jsonb,text) to authenticated;

-- Move an already running local round online with its original slot identities,
-- played cards, turn index and private missions intact.
create or replace function public.blobba_create_hybrid(p_game_state jsonb,p_name text,p_avatar_id text,p_slot_id text)
returns public.game_groups language plpgsql security definer set search_path=''
as $$
declare room public.game_groups; s jsonb := p_game_state; slot jsonb; n integer;
begin
  if auth.uid() is null then raise exception 'Anmeldung erforderlich'; end if;
  if jsonb_typeof(s->'players') is distinct from 'array' or jsonb_typeof(s->'deck') is distinct from 'array'
    or jsonb_typeof(s->'remainingSlots') is distinct from 'array' or s->>'phase' not in ('turn','card','rule')
    then raise exception 'Ungültige Runde'; end if;
  n:=jsonb_array_length(s->'players');
  if n<2 or n>20 or (s->>'currentPlayerIndex')::integer not between 0 and n-1
    or (select count(distinct p->>'id') from jsonb_array_elements(s->'players') p)<>n
    then raise exception 'Ungültige Spielerauswahl'; end if;
  select p into slot from jsonb_array_elements(s->'players') p where p->>'id'=p_slot_id;
  if slot is null then raise exception 'Spieler nicht gefunden'; end if;
  s := s - 'offlineTransferSlotId' - 'offlineTransferUserId';
  -- Keep the played portion; reshuffle only the unseen tail when going online,
  -- so a device that previously held the local deck cannot predict future turns.
  s := jsonb_set(s,'{deck}',(
    select coalesce(jsonb_agg(c order by case when ord <= (s->>'drawIndex')::integer then ord::numeric else 100000+random() end),'[]'::jsonb)
    from jsonb_array_elements(s->'deck') with ordinality as d(c,ord)
  ));
  insert into public.game_groups(host_user_id,invite_code,game_key,status,is_hybrid,game_state)
  values(auth.uid(),upper(left(replace(gen_random_uuid()::text,'-',''),16)),'klatschen','playing',true,blobba_private.blobben_view(s,null))
  returning * into room;
  insert into public.game_members(group_id,user_id,name,avatar_id,is_host,slot_id)
  values(room.id,auth.uid(),left(coalesce(slot->>'name',p_name,'Spieler'),24),left(p_avatar_id,80),true,p_slot_id);
  insert into blobba_private.klatschen_states(group_id,state) values(room.id,s);
  return room;
end;
$$;
revoke all on function public.blobba_create_hybrid(jsonb,text,text,text) from public,anon;
grant execute on function public.blobba_create_hybrid(jsonb,text,text,text) to authenticated;

-- Invite codes permit viewing only the claimable names/avatar choices, not
-- state, deck, private mission, or already occupied slot.
create or replace function public.blobba_available_slots(p_invite_code text)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare room public.game_groups; s jsonb; own_slot text; slots jsonb:='[]'; taken_avatars jsonb:='[]';
begin
  if auth.uid() is null then raise exception 'Anmeldung erforderlich'; end if;
  select * into room from public.game_groups where invite_code=upper(btrim(p_invite_code));
  if not found then raise exception 'Gruppe nicht gefunden'; end if;
  select slot_id into own_slot from public.game_members where group_id=room.id and user_id=auth.uid();
  if room.is_hybrid and room.status='playing' then
    select state into s from blobba_private.klatschen_states where group_id=room.id;
    select coalesce(jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name','avatar',p->>'avatar','avatarColor',p->>'avatarColor') order by ord),'[]'::jsonb)
    into slots from jsonb_array_elements(s->'players') with ordinality as r(p,ord)
    where not exists(select 1 from public.game_members m where m.group_id=room.id and m.slot_id=p->>'id')
      and not (s->>'phase'='card' and ord-1=(s->>'currentPlayerIndex')::integer);
  end if;
  if not room.is_hybrid and room.status='lobby' then
    select coalesce(jsonb_agg(distinct m.avatar_id order by m.avatar_id),'[]'::jsonb)
      into taken_avatars from public.game_members m
      where m.group_id=room.id and m.user_id<>auth.uid() and m.avatar_id is not null;
  end if;
  return jsonb_build_object('group_id',room.id,'status',room.status,'game_key',room.game_key,'is_hybrid',room.is_hybrid,'own_slot_id',own_slot,'slots',slots,'taken_avatar_ids',taken_avatars);
end;
$$;
revoke all on function public.blobba_available_slots(text) from public,anon;
grant execute on function public.blobba_available_slots(text) to authenticated;

create or replace function public.blobba_claim_slot(p_invite_code text,p_slot_id text)
returns public.game_groups language plpgsql security definer set search_path=''
as $$
declare room public.game_groups; s jsonb; slot jsonb; existing text;
begin
  if auth.uid() is null then raise exception 'Anmeldung erforderlich'; end if;
  select * into room from public.game_groups where invite_code=upper(btrim(p_invite_code)) for update;
  if not found or not room.is_hybrid or room.status<>'playing' then raise exception 'Runde nicht verfügbar'; end if;
  select slot_id into existing from public.game_members where group_id=room.id and user_id=auth.uid();
  if existing is not null then
    if existing=p_slot_id then return room; end if;
    raise exception 'Dieses Gerät ist bereits mit einem Spieler verbunden';
  end if;
  select state into s from blobba_private.klatschen_states where group_id=room.id;
  select p into slot from jsonb_array_elements(s->'players') p where p->>'id'=p_slot_id;
  if slot is null or exists(select 1 from public.game_members where group_id=room.id and slot_id=p_slot_id)
    then raise exception 'Dieser Spieler ist nicht mehr frei'; end if;
  if s->>'phase'='card' and s->'players'->((s->>'currentPlayerIndex')::integer)->>'id'=p_slot_id
    then raise exception 'Warte, bis die aktuelle Karte beendet ist'; end if;
  insert into public.game_members(group_id,user_id,name,avatar_id,is_host,slot_id)
  values(room.id,auth.uid(),left(coalesce(slot->>'name','Spieler'),24),null,false,p_slot_id);
  return room;
end;
$$;
revoke all on function public.blobba_claim_slot(text,text) from public,anon;
grant execute on function public.blobba_claim_slot(text,text) to authenticated;

-- Freeze the online room atomically, reserving its exact state for only the
-- nominated connected device. The recipient can retry after a reload.
create or replace function public.blobba_transfer_offline(p_group_id uuid,p_recipient_slot_id text)
returns void language plpgsql security definer set search_path=''
as $$
declare room public.game_groups; recipient uuid; s jsonb; actor text;
begin
  if auth.uid() is null or not blobba_private.is_game_member(p_group_id) then raise exception 'Kein Zugriff'; end if;
  select * into room from public.game_groups where id=p_group_id for update;
  if room.game_key<>'klatschen' or room.status<>'playing' then raise exception 'Runde läuft nicht'; end if;
  select state into s from blobba_private.klatschen_states where group_id=p_group_id;
  actor := s->'players'->((s->>'currentPlayerIndex')::integer)->>'id';
  if room.host_user_id<>auth.uid() and blobba_private.slot_controller(p_group_id,actor) is distinct from auth.uid()
    then raise exception 'Nur der Host oder der Spieler am Zug kann wechseln'; end if;
  select user_id into recipient from public.game_members where group_id=p_group_id and slot_id=p_recipient_slot_id;
  if recipient is null then raise exception 'Dieses Gerät ist nicht verbunden'; end if;
  update public.game_groups set status='finished',offline_recipient_user_id=recipient,
    game_state=game_state||jsonb_build_object('offlineTransferSlotId',p_recipient_slot_id,'offlineTransferUserId',recipient::text),updated_at=now()
    where id=p_group_id;
end;
$$;
revoke all on function public.blobba_transfer_offline(uuid,text) from public,anon;
grant execute on function public.blobba_transfer_offline(uuid,text) to authenticated;

create or replace function public.blobba_take_offline(p_group_id uuid)
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare s jsonb;
begin
  if auth.uid() is null or not exists(select 1 from public.game_groups where id=p_group_id
      and status='finished' and offline_recipient_user_id=auth.uid())
    then raise exception 'Diese Runde wurde einem anderen Gerät übergeben'; end if;
  select state into s from blobba_private.klatschen_states where group_id=p_group_id;
  return s;
end;
$$;
revoke all on function public.blobba_take_offline(uuid) from public,anon;
grant execute on function public.blobba_take_offline(uuid) to authenticated;
