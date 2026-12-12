begin;

-- Keep interview logs accessible through PostgREST without allowing anonymous
-- access, system-column writes, or deletion. The policy follows the existing
-- ownership model: a log is accessible when its company belongs to auth.uid().
alter table public.interview_logs enable row level security;

drop policy if exists "Users can manage interview logs for own companies"
  on public.interview_logs;

create policy "Users can manage interview logs for own companies"
on public.interview_logs for all
using (
  exists (
    select 1
      from public.companies
     where companies.id = interview_logs.company_id
       and companies.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
      from public.companies
     where companies.id = interview_logs.company_id
       and companies.user_id = auth.uid()
  )
);

revoke all on public.interview_logs from anon, authenticated;
grant select on public.interview_logs to authenticated;
grant insert (
  company_id,
  interview_date,
  format,
  questions,
  answers,
  reflection,
  next_action
)
on public.interview_logs to authenticated;
grant update (
  company_id,
  interview_date,
  format,
  questions,
  answers,
  reflection,
  next_action
)
on public.interview_logs to authenticated;

commit;
