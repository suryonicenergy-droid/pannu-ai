-- PANNU AI autonomous operations cycle.
-- Runs internal lead triage and creates review tasks only; it never sends customer messages or takes payments.
select cron.unschedule(jobid)
from cron.job
where jobname = 'pannu-agent-autonomous-operations-30m';

select cron.schedule(
  'pannu-agent-autonomous-operations-30m',
  '*/30 * * * *',
  $job$
    select net.http_post(
      url := 'https://gcbankbkopjonxajiedx.supabase.co/functions/v1/agent-orchestrator',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'apikey', 'sb_publishable__kFnEVR5-qYvjirpH-HBOg_3pXVdxPn',
        'x-pannu-worker-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'pannu_agent_worker_secret' limit 1)
      ),
      body := '{"mode":"cycle"}'::jsonb,
      timeout_milliseconds := 30000
    ) as request_id;
  $job$
);
