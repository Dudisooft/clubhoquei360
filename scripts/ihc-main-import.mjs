import { text } from 'node:stream/consumers';
import { mainPilot, secrets, sql } from './staging-runtime.mjs';

const expected = new Map([
  ['clubs', 1],
  ['seasons', null],
  ['teams', 36],
  ['federation_competitions', 22],
  ['federation_groups', null],
  ['federation_team_entries', 38],
  ['federation_matches', 560],
  ['federation_match_teams', null],
  ['federation_players', 237],
  ['club_staff_people', null],
  ['federation_team_roster', 983],
  ['federation_match_lineups', 2769],
  ['federation_player_competition_stats', 510],
  ['federation_match_events', 422],
  ['federation_match_staff', null],
]);

let step = 'validació del destí';
try {
  if (!mainPilot || secrets.projectId !== 'clubhoquei360-ihc-main') throw Error();
  step = 'validació del paquet federatiu';
  const dataset = JSON.parse(await text(process.stdin));
  if (Object.keys(dataset).length !== expected.size) throw Error();

  const statements = [`
    BEGIN ISOLATION LEVEL SERIALIZABLE;
    SELECT pg_advisory_xact_lock(56382);
    DO $$
    BEGIN
      IF (SELECT count(*) FROM auth.users) <> 1 OR NOT EXISTS (
        SELECT FROM public.platform_admins p JOIN auth.users u ON u.id=p.user_id
        WHERE p.enabled AND p.role='platform_superadmin'
      ) THEN
        RAISE EXCEPTION 'Missing authorized main pilot account';
      END IF;
    END $$;
  `];
  for (const [table, count] of expected) {
    const rows = dataset[table];
    if (!Array.isArray(rows) || (count !== null && rows.length !== count) ||
        rows.some(row => typeof row !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(row))) throw Error();
    statements.push(`CREATE TEMP TABLE stage_${table} (LIKE public.${table} INCLUDING INDEXES) ON COMMIT DROP;`);
    if (rows.length) {
      statements.push(`INSERT INTO stage_${table}
        SELECT decoded.* FROM (VALUES ${rows.map(row => `('${row}')`).join(',')}) AS source(payload)
        CROSS JOIN LATERAL jsonb_populate_record(
          NULL::public.${table}, convert_from(decode(source.payload, 'base64'), 'UTF8')::jsonb
        ) AS decoded;`);
    }
    statements.push(`
      WITH inserted AS (
        INSERT INTO public.${table} SELECT * FROM stage_${table}
        ON CONFLICT DO NOTHING RETURNING 1
      )
      SELECT '${table}' || ':' || count(*) FROM inserted;
      DO $$
      BEGIN
        IF EXISTS (
          SELECT * FROM stage_${table}
          EXCEPT
          SELECT * FROM public.${table}
        ) THEN
          RAISE EXCEPTION 'Conflicting import rows in ${table}';
        END IF;
      END $$;`);
  }
  statements.push('COMMIT;');
  step = 'transacció federativa';
  const result = sql(statements.join('\n'));
  for (const line of result.split('\n').filter(line => /^[a-z_]+:\d+$/.test(line))) console.log(line);
} catch {
  console.error('Import aturat durant la fase de ' + step + '.');
  process.exitCode = 1;
}
