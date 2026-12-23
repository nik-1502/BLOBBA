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
-- The final game-specific update policy is installed below after private-state setup.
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
alter table public.game_groups add column if not exists is_hybrid boolean not null default false;
create or replace function blobba_private.touch_game_group()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare room_id uuid;
begin
  room_id := case when tg_op='DELETE' then old.group_id else new.group_id end;
  update public.game_groups set
    updated_at=now(),
    is_hybrid=is_hybrid or (tg_op='DELETE' and game_key='klatschen' and status='playing')
  where id=room_id;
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
  candidates jsonb;
  candidate jsonb;
  previous_used jsonb;
  merged_used jsonb;
  actor_index integer;
  is_host boolean;
  fresh boolean; actor_controller uuid;
begin
  if auth.uid() is null or not blobba_private.is_game_member(p_group_id) then raise exception 'Kein Zugriff'; end if;
  select * into room from public.game_groups where id=p_group_id for update;
  if not found or not blobba_private.is_game_member(p_group_id) then raise exception 'Kein Zugriff'; end if;
  if room.game_key<>'klatschen' then raise exception 'Falsches Spiel'; end if;
  select state into old_s from blobba_private.klatschen_states where group_id=p_group_id;
  actor := old_s->'players'->((old_s->>'currentPlayerIndex')::integer)->>'id';
  is_host := room.host_user_id=auth.uid();
  actor_controller := blobba_private.slot_controller(p_group_id,actor);
  if room.offline_recipient_user_id is not null then raise exception 'Die Runde wurde offline übernommen'; end if;
  if p_game_state is not null and octet_length(p_game_state::text)>262144 then raise exception 'Spielstand zu groß'; end if;
  candidates := new_s->'detectiveTaskCandidates';
  new_s := new_s - 'offlineTransferSlotId' - 'offlineTransferUserId' - 'detectiveTaskCandidates';
  fresh := coalesce((new_s->>'drawIndex')::integer=0 and new_s->>'phase'='turn' and
    (room.status<>'playing' or (old_s->>'drawIndex')::integer>0),false);
  if p_game_state is null then
    -- Compatibility with older clients: leaving a device never deletes a
    -- player from a running Blobben table. The membership trigger releases
    -- the slot to the admin instead.
    if not is_host or room.status<>'playing' or old_s is null then raise exception 'Kein Zugriff'; end if;
    return;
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
    -- Used mission IDs are never sent to other clients. Keep the shared
    -- private history bounded and deduplicated across all turn writes.
    select coalesce(jsonb_agg(id order by id),'[]'::jsonb) into previous_used
    from (select distinct id from jsonb_array_elements_text(case when jsonb_typeof(old_s->'usedDetectiveTaskIds')='array' then old_s->'usedDetectiveTaskIds' else '[]'::jsonb end) id
      where id ~ '^[a-z0-9-]{1,80}$' order by id limit 120) clean;
    if old_s->>'phase'='turn' and new_s->>'phase'='card'
      and new_s->>'currentCardId'='green-detective' and jsonb_typeof(candidates)='array'
      and jsonb_array_length(candidates) between 1 and 100 then
      -- Prefer the locally chosen prompt if unused; otherwise choose a
      -- random unused prompt. Only when the pool is exhausted start afresh.
      select p into candidate
      from jsonb_array_elements(candidates) p
      where p->>'id' ~ '^[a-z0-9-]{1,80}$' and jsonb_typeof(p->'text')='string'
        and length(p->>'text') between 1 and 600
        and not (previous_used ? (p->>'id'))
      order by (p->>'text'=new_s->>'currentDetectiveTask') desc, random() limit 1;
      if candidate is null then
        select p into candidate from jsonb_array_elements(candidates) p
        where p->>'id' ~ '^[a-z0-9-]{1,80}$' and jsonb_typeof(p->'text')='string'
          and length(p->>'text') between 1 and 600
        order by random() limit 1;
        if candidate is not null then previous_used:='[]'::jsonb; end if;
      end if;
      if candidate is not null then
        actor_index:=(old_s->>'currentPlayerIndex')::integer;
        if jsonb_typeof(new_s->'players'->actor_index->'detectiveTask') is distinct from 'object'
          then raise exception 'Ungültige Spion-Aufgabe'; end if;
        new_s:=jsonb_set(new_s,'{currentDetectiveTask}',to_jsonb(candidate->>'text'));
        new_s:=jsonb_set(new_s,array['players',actor_index::text,'detectiveTask','task'],to_jsonb(candidate->>'text'));
        new_s:=jsonb_set(new_s,'{usedDetectiveTaskIds}',previous_used||jsonb_build_array(candidate->>'id'));
      end if;
    else
      -- Older clients still play normally; restrict their submitted history
      -- to valid unique IDs and never expose it in the public projection.
      select coalesce(jsonb_agg(id order by id),'[]'::jsonb) into merged_used
      from (select distinct id from jsonb_array_elements_text(previous_used || case when jsonb_typeof(new_s->'usedDetectiveTaskIds')='array' then new_s->'usedDetectiveTaskIds' else '[]'::jsonb end) id
        where id ~ '^[a-z0-9-]{1,80}$' order by id limit 120) clean;
      new_s:=jsonb_set(new_s,'{usedDetectiveTaskIds}',merged_used);
    end if;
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


-- Versioned capability: older deployed schemas lack this endpoint. New
-- clients can fall back to ordinary state writes until the migration is
-- approved; the candidate list never goes to an old shared-state endpoint.
create or replace function public.blobba_update_private_mission(p_group_id uuid,p_game_state jsonb,p_status text,p_candidates jsonb)
returns void language sql security invoker set search_path=''
as $$
  select public.blobba_update_blobben(p_group_id,p_game_state||jsonb_build_object('detectiveTaskCandidates',p_candidates),p_status);
$$;
revoke all on function public.blobba_update_private_mission(uuid,jsonb,text,jsonb) from public,anon;
grant execute on function public.blobba_update_private_mission(uuid,jsonb,text,jsonb) to authenticated;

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
-- Validate incoming room data before it can enter the private table or
-- travel via Realtime. User text remains text; identity/asset fields cannot
-- be used as markup, and slots cannot be reassigned by a turn submission.
create or replace function blobba_private.valid_round_roster(roster jsonb)
returns boolean language plpgsql immutable set search_path=''
as $$
declare p jsonb; n integer;
begin
  if jsonb_typeof(roster) is distinct from 'array' then return false; end if;
  n:=jsonb_array_length(roster);
  if n<1 or n>20 or (select count(distinct x->>'id') from jsonb_array_elements(roster) x)<>n then return false; end if;
  for p in select value from jsonb_array_elements(roster) loop
    if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p->'id') is distinct from 'string'
      or p->>'id' !~ '^[A-Za-z0-9_-]{1,120}$' then return false; end if;
    if p ? 'name' and (jsonb_typeof(p->'name') is distinct from 'string' or length(p->>'name')>80) then return false; end if;
    if p ? 'avatar' and (jsonb_typeof(p->'avatar') is distinct from 'string' or length(p->>'avatar')>300
      or (p->>'avatar'<>'' and p->>'avatar' !~ '^((https://nik-1502\.github\.io/BLOBBA/)|(https://blobba-aurora-design-test\.waxyfreesia256\.chatgpt\.site/)|(http://(localhost|127\.0\.0\.1)(:[0-9]{1,5})?/)|(\./|/)?(BLOBBA/)?)(assets/)[A-Za-z0-9._%/-]+$')) then return false; end if;
    if p ? 'avatarColor' and (jsonb_typeof(p->'avatarColor') is distinct from 'string'
      or p->>'avatarColor' !~ '^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$') then return false; end if;
    if p ? 'drinks' and (jsonb_typeof(p->'drinks') is distinct from 'number'
      or p->>'drinks' !~ '^[0-9]{1,6}$') then return false; end if;
  end loop;
  return true;
end;
$$;
revoke all on function blobba_private.valid_round_roster(jsonb) from public,anon,authenticated;

create or replace function blobba_private.round_roster_identity(roster jsonb)
returns jsonb language sql immutable set search_path=''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name','avatar',p->>'avatar','avatarColor',p->>'avatarColor') order by ord),'[]'::jsonb)
  from jsonb_array_elements(roster) with ordinality as r(p,ord);
$$;
revoke all on function blobba_private.round_roster_identity(jsonb) from public,anon,authenticated;

create or replace function blobba_private.valid_round_index(value jsonb,n integer)
returns boolean language sql immutable set search_path=''
as $$
  select coalesce(case when jsonb_typeof(value)='number' and value::text ~ '^[0-9]{1,6}$'
    then (value::text)::integer < n else false end,false);
$$;
revoke all on function blobba_private.valid_round_index(jsonb,integer) from public,anon,authenticated;

create or replace function blobba_private.validate_blobben_state_write()
returns trigger language plpgsql security definer set search_path=''
as $$
declare s jsonb:=new.state; old_s jsonb; room public.game_groups; roster jsonb; n integer; deck_len integer; played integer; selected text;
begin
  if jsonb_typeof(s) is distinct from 'object' or octet_length(s::text)>262144
    or not coalesce(s->>'phase' in ('rule','turn','card','finished'),false)
    or jsonb_typeof(s->'deck') is distinct from 'array'
    or jsonb_typeof(s->'remainingSlots') is distinct from 'array'
    or not blobba_private.valid_round_roster(s->'players') then
    raise exception 'Ungültiger Blobben-Spielstand';
  end if;
  roster:=s->'players'; n:=jsonb_array_length(roster); deck_len:=jsonb_array_length(s->'deck');
  if deck_len>512 or not blobba_private.valid_round_index(s->'currentPlayerIndex',n)
    or not blobba_private.valid_round_index(s->'drawIndex',deck_len+1)
    or exists(select 1 from jsonb_array_elements(s->'deck') d where jsonb_typeof(d)<>'string' or d#>>'{}' !~ '^[a-z0-9-]{1,80}$' or d#>>'{}'='hidden')
    or exists(select 1 from jsonb_array_elements(s->'remainingSlots') slot where not blobba_private.valid_round_index(slot,deck_len))
    or (select count(distinct slot) from jsonb_array_elements(s->'remainingSlots') slot)<>jsonb_array_length(s->'remainingSlots') then
    raise exception 'Ungültige Karten- oder Zugdaten';
  end if;
  played:=(s->>'drawIndex')::integer;
  if played+jsonb_array_length(s->'remainingSlots')<>deck_len then raise exception 'Ungültige Kartenanzahl'; end if;
  if s->>'phase'='card' then
    if played<1 or not blobba_private.valid_round_index(s->'drawnSlot',deck_len) then raise exception 'Ungültige gezogene Karte'; end if;
    if (s->'remainingSlots') @> jsonb_build_array(s->'drawnSlot') then raise exception 'Gezogene Karte ist noch im Kartenkreis'; end if;
    selected:=s->'deck'->>(played-1);
    if not coalesce(s->>'currentCardId'=selected or (selected='vote-random' and s->>'currentCardId' ~ '^vote-[a-z0-9-]+$'),false) then
      raise exception 'Gezogene Karte passt nicht zum Stapel';
    end if;
  end if;
  select * into room from public.game_groups where id=new.group_id;
  if tg_op='UPDATE' then
    old_s:=old.state;
    if blobba_private.round_roster_identity(roster) is distinct from blobba_private.round_roster_identity(old_s->'players') then
      raise exception 'Spielerplätze einer laufenden Runde dürfen nicht verändert werden';
    end if;
    -- The existing server RPC controls start/restart and preserves the deck.
    -- Reject attempts to skip ahead or move backwards within a round.
    if played<>0 and (played<(old_s->>'drawIndex')::integer or played>(old_s->>'drawIndex')::integer+1) then
      raise exception 'Ungültiger Kartenfortschritt';
    end if;
  elsif not room.is_hybrid and (
    n<>(select count(*) from public.game_members where group_id=new.group_id)
    or exists(select 1 from jsonb_array_elements(roster) p where not exists(
      select 1 from public.game_members m where m.group_id=new.group_id and m.slot_id=p->>'id'))
  ) then raise exception 'Spielerplätze passen nicht zur Gruppe';
  end if;
  return new;
end;
$$;
revoke all on function blobba_private.validate_blobben_state_write() from public,anon,authenticated;
drop trigger if exists blobba_validate_private_state on blobba_private.klatschen_states;
create trigger blobba_validate_private_state before insert or update on blobba_private.klatschen_states
for each row execute function blobba_private.validate_blobben_state_write();

-- Only normal playing-card identifiers and faces are allowed in Busfahrer
-- snapshots. All card art and labels are deterministic for the four suits.
create or replace function blobba_private.valid_bus_cards(cards jsonb)
returns boolean language plpgsql immutable set search_path=''
as $$
declare c jsonb;
begin
  if jsonb_typeof(cards) is distinct from 'array' or jsonb_array_length(cards)>256 then return false; end if;
  for c in select value from jsonb_array_elements(cards) loop
    if jsonb_typeof(c) is distinct from 'object'
      or not coalesce(c->>'id' ~ '^[0-9]{1,3}-(heart|diamond|star|moon)-(7|8|9|10|11|12|13|14)$',false)
      or not coalesce(c->>'value' ~ '^(7|8|9|10|11|12|13|14)$',false)
      or c->'numericValue' is distinct from c->'value'
      or c->>'label' is distinct from (case c->>'value' when '11' then 'B' when '12' then 'D' when '13' then 'K' when '14' then 'A' else c->>'value' end)
      or not coalesce((c->>'suit'='heart' and c->>'symbol'='♥' and c->>'suitLabel'='Herz' and c->>'color'='red')
        or (c->>'suit'='diamond' and c->>'symbol'='◆' and c->>'suitLabel'='Karo' and c->>'color'='red')
        or (c->>'suit'='star' and c->>'symbol'='★' and c->>'suitLabel'='Stern' and c->>'color'='blue')
        or (c->>'suit'='moon' and c->>'symbol'='●' and c->>'suitLabel'='Mond' and c->>'color'='blue'),false) then return false;
    end if;
  end loop;
  return true;
end;
$$;
revoke all on function blobba_private.valid_bus_cards(jsonb) from public,anon,authenticated;

-- Busfahrer has a separate, public (room-member-only) state format. Prevent
-- malformed/massive payloads, spoofed players and invalid turn indices there.
create or replace function blobba_private.validate_busfahrer_state_write()
returns trigger language plpgsql security definer set search_path=''
as $$
declare s jsonb:=new.game_state; roster jsonb; n integer;
begin
  if new.game_key<>'blobfahrer' or s is null or (tg_op='UPDATE' and s is not distinct from old.game_state) then return new; end if;
  if jsonb_typeof(s) is distinct from 'object' or octet_length(s::text)>262144
    or not coalesce(s->>'phase' in ('player-intro','questions','pyramid','summary','bus','final'),false)
    or not blobba_private.valid_round_roster(s->'gamePlayers')
    then raise exception 'Ungültiger Blobb-Fahrer-Spielstand';
  end if;
  roster:=s->'gamePlayers'; n:=jsonb_array_length(roster);
  if not blobba_private.valid_round_index(s->'currentPlayerIndex',n)
    or not blobba_private.valid_round_index(s->'busDriverIndex',n)
    or not blobba_private.valid_round_index(s->'questionIndex',4)
    or not blobba_private.valid_round_index(s->'pyramidProgress',11)
    or not blobba_private.valid_round_index(s->'busProgress',65)
    then raise exception 'Ungültige Zugdaten';
  end if;
  if not blobba_private.valid_bus_cards(s->'deck') or not blobba_private.valid_bus_cards(s->'hand')
    or not blobba_private.valid_bus_cards(s->'pyramidCards') or not blobba_private.valid_bus_cards(s->'busCards')
    or not blobba_private.valid_bus_cards(s->'busfahrerUsedCards')
    or exists(select 1 from jsonb_array_elements(roster) p where not blobba_private.valid_bus_cards(p->'hand'))
    then raise exception 'Ungültige Spielkarten'; end if;
  if exists(select 1 from jsonb_array_elements(roster) p where not exists(
      select 1 from public.game_members m where m.group_id=new.id and m.slot_id=p->>'id')
    and (tg_op<>'UPDATE' or old.game_state is null or not exists(
      select 1 from jsonb_array_elements(old.game_state->'gamePlayers') prior where prior->>'id'=p->>'id'))) then
    raise exception 'Spielerplatz gehört nicht zur Gruppe';
  end if;
  return new;
end;
$$;
revoke all on function blobba_private.validate_busfahrer_state_write() from public,anon,authenticated;
drop trigger if exists blobba_validate_busfahrer_state on public.game_groups;
create trigger blobba_validate_busfahrer_state before insert or update of game_state on public.game_groups
for each row execute function blobba_private.validate_busfahrer_state_write();
