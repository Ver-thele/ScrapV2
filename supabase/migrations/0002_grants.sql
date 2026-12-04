-- 스크랩 v2 · 0002_grants
-- 테이블·컬럼은 바꾸지 않는다. 권한만 명시한다.
-- 새 Supabase 프로젝트는 public 스키마의 새 테이블에 자동으로 권한을 주지 않을 수 있다
-- ("Automatically expose new tables" 끔). 그러면 service_role도 42501(permission denied)로 막힌다.
-- 서버(service_role)만 쓰고, 브라우저 역할(anon·authenticated)은 권한 자체를 뺀다(RLS와 이중 차단).

grant usage on schema public to service_role;

grant select, insert, update, delete
  on table public.devices, public.products, public.triggers, public.alert_dismissals, public.analysis_log
  to service_role;

-- analysis_log.id(identity)용 시퀀스
grant usage, select on all sequences in schema public to service_role;

revoke all
  on table public.devices, public.products, public.triggers, public.alert_dismissals, public.analysis_log
  from anon, authenticated;
