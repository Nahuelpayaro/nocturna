-- Diagnóstico por pasos, FASE 2. Correr DESPUÉS de publicar el PR 5 y comprobar que producción cuenta.
-- Mientras la clave vieja (sesión, evento) siga, el código nuevo guarda solo el primer diagnostic_step
-- de cada sesión: los pasos 2 a 5 chocan con ella y se descartan como repetidos. Por eso va enseguida.
-- Antes de la fase 2, el código viejo (main de hoy) deja de poder guardar eventos: no correrla sin publicar.
alter table public.ccp_events drop constraint if exists ccp_events_session_event_key;
