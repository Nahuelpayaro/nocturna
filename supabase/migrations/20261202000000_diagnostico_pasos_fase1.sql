-- Diagnóstico por pasos, FASE 1 (PR 5). Pegar entera en el SQL Editor de Supabase ANTES del merge.
-- Compatible con el código de producción de hoy (main, on_conflict=session_id,event) y con el del PR 5
-- (on_conflict=session_id,event,step). No borra datos. Se puede volver a correr sin romper nada.
-- Respaldo previo y vuelta atrás: Transfers/nocturna-landing/diagnostico-pasos/respaldo-base/.
begin;

-- 1. Lista de espera: 1,5 operaciones ("1 o 2") y "prefiero no decirlo" (sin monto ni valor ni escala).
alter table public.ccp_waitlist alter column operaciones_mes type numeric(6,1);
alter table public.ccp_waitlist alter column comision drop not null;
alter table public.ccp_waitlist alter column valor_consulta drop not null;
alter table public.ccp_waitlist alter column escala drop not null;

-- 2. Eventos: diagnostic_step con su paso (1 a 5). Los demás eventos llevan step null.
alter table public.ccp_events drop constraint if exists ccp_events_event_check;
alter table public.ccp_events add constraint ccp_events_event_check
  check (event in ('funnel_visit', 'diagnostic_start', 'diagnostic_complete', 'waitlist_signup', 'diagnostic_step'));
alter table public.ccp_events add column if not exists step smallint;
alter table public.ccp_events drop constraint if exists ccp_events_step_check;
alter table public.ccp_events add constraint ccp_events_step_check
  check ((event = 'diagnostic_step') = (step is not null) and (step is null or step between 1 and 5));

-- 3. Clave nueva (sesión, evento, paso), la que usa el código del PR 5. nulls not distinct: para los
--    4 eventos de siempre sigue siendo uno por sesión. La clave vieja (sesión, evento) QUEDA: la usa
--    el código de hoy. Se saca en la fase 2, después de publicar.
alter table public.ccp_events drop constraint if exists ccp_events_session_event_step_key;
alter table public.ccp_events add constraint ccp_events_session_event_step_key unique nulls not distinct (session_id, event, step);

-- 4. Conteo diario con step al final (las columnas de antes no se mueven: el código de hoy las sigue leyendo).
create or replace view public.ccp_daily_counts with (security_invoker = true) as
select
  (created_at at time zone 'America/Argentina/Buenos_Aires')::date as day,
  utm_content,
  event,
  count(*)::int as count,
  step
from public.ccp_events
where not interno
group by 1, 2, 3, 5;
revoke all on public.ccp_daily_counts from anon, authenticated;

commit;
