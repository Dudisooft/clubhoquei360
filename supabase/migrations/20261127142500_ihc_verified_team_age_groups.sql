-- Reviewed IHC 2026/27 federation registrations and official competition rules.
-- Scope by exact team, season, competition and external entry. Leave all other teams alone.
WITH reviewed(team_id, category, federation, competition_id, external_team_id, age_group, rules_url) AS (
    VALUES
      ('020cf94a-ab92-f435-2fbd-9db438c2a120'::uuid, 'JÚNIOR', 'FECAPA', '4782', '12083', 'junior', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('11aead52-9c21-3425-01d4-4b6915b0b8aa'::uuid, 'JÚNIOR', 'FECAPA', '4782', '12406', 'junior', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('174df2fc-5530-f172-e535-cce1f2455da8'::uuid, 'JUVENIL', 'FECAPA', '4785', '12409', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('2c6f30c0-2345-4ab0-6416-2c4eb1213926'::uuid, 'ALEVÍ', 'FECAPA', '4789', '12418', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('35d785ae-cd8b-b174-8f4c-8831fbd784fa'::uuid, 'BENJAMÍ', 'FECAPA', '4810', '12425', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('3b3f6fb5-bbc5-7467-5d3f-320be8003686'::uuid, 'FEM 11', 'FECAPA', '4806', '12422', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('3b838f5f-8fe2-715b-616c-754178055007'::uuid, 'JUVENIL', 'FECAPA', '4784', '12404', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('4357e8e7-30d2-a17b-f1eb-4e8a7d6afe5f'::uuid, 'INFANTIL', 'FECAPA', '4787', '12415', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('666ba825-830b-4136-b3da-2cb7c5f5ae14'::uuid, 'TERCERA CATALANA MASCULINA', 'FECAPA', '4781', '12080', 'senior', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('6b8545db-eb77-186e-2f91-dc9ca19ec5ef'::uuid, 'BENJAMÍ', 'FECAPA', '4810', '12426', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('75a038d4-cbc6-4da3-989c-1ef894e8ec1d'::uuid, 'ALEVÍ', 'FECAPA', '4790', '12423', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('793a0cd7-eae9-e5c6-c76e-0fb429a337cb'::uuid, 'PREBENJAMI', 'FECAPA', '4813', '12430', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('7e8a22b1-39ec-d5e9-df00-121fa4b28aac'::uuid, 'INFANTIL', 'FECAPA', '4786', '12414', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('8142727e-2bfd-d9a7-5ca6-d47b68fa48a0'::uuid, 'JUVENIL', 'FECAPA', '4784', '12405', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('85b5541c-0c5b-ee6d-a23f-368a8cd38fae'::uuid, 'INFANTIL', 'FECAPA', '4786', '12413', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('8cfde442-be75-321d-ac5c-cff4f95b7a38'::uuid, 'JÚNIOR', 'FECAPA', '4782', '12082', 'junior', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('9385f410-c5ec-6de6-796a-738371a91b30'::uuid, 'ALEVÍ', 'FECAPA', '4789', '12416', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('978e00aa-648c-98f1-6a7b-fbdd603eba30'::uuid, 'PREBENJAMI INICIACIO', 'FECAPA', '4816', '12432', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('9f268c67-ea26-ec18-c445-512b3829c772'::uuid, 'FEM 13', 'FECAPA', '4804', '12421', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('a6496b1a-9b8c-67e3-6f52-9aa6e2ef21ce'::uuid, 'PREBENJAMI INICIACIO', 'FECAPA', '4816', '12434', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('ad2bbfdd-9b11-c0e2-b335-a0b60b6c68ab'::uuid, 'SEGONA CATALANA MASCULINA', 'FECAPA', '4779', '12078', 'senior', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('b2641ae4-d1e3-c98f-0c89-72a074e3c151'::uuid, 'FEM15', 'FECAPA', '4802', '12419', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('c0febd5f-96b6-c734-5d33-c6d7bb5e8958'::uuid, 'BENJAMÍ', 'FECAPA', '4810', '12427', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('c2d46fe9-9573-ea1d-84f1-3ba80b104c27'::uuid, 'INFANTIL', 'FECAPA', '4786', '12410', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('c31eddb5-389e-9487-544d-6bd974e2869b'::uuid, 'NACIONAL CATALANA MASCULINA', 'FECAPA', '4774', '12077', 'senior', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('c726e180-1364-eabb-97d5-4eda236a3312'::uuid, 'JUVENIL', 'FECAPA', '4784', '12407', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('c7b496b0-2d68-d6ae-5f80-70928f35e903'::uuid, 'SÈNIOR · primer equip', 'RFEP', '3568', '3696', 'senior', 'https://fep.es/admin/reglaments/pdfs/RGC%20ACTUALIZADO%202.9.21.pdf'),
      ('cc90b135-b53d-2227-648d-07d242e571a4'::uuid, 'INFANTIL', 'FECAPA', '4786', '12411', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('d624830b-8b79-2c97-f052-a88788a8a523'::uuid, 'INFANTIL', 'FECAPA', '4786', '12412', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('db4c3453-dbfe-b91b-cc27-20c215e3f5e8'::uuid, 'BENJAMÍ', 'FECAPA', '4811', '12428', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('dba1679b-4688-a3b9-0f3c-8ac52aa4bf48'::uuid, 'JÚNIOR', 'FECAPA', '4782', '12081', 'junior', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('f1aaac4e-13fd-a8fa-0df9-c87414d5e929'::uuid, 'ALEVÍ', 'FECAPA', '4789', '12417', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('f46aafd6-0ccb-a3df-14ed-5abafb4109d3'::uuid, 'TERCERA CATALANA MASCULINA', 'FECAPA', '4781', '12079', 'senior', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('f7c79aa2-5f04-712c-5124-92c965baa492'::uuid, 'JUVENIL', 'FECAPA', '4784', '12408', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf'),
      ('f9eed270-6221-42dc-7ac4-3df490ad65db'::uuid, 'OK LIGA', 'RFEP', '3575', '3697', 'senior', 'https://fep.es/admin/reglaments/pdfs/RGC%20ACTUALIZADO%202.9.21.pdf'),
      ('fb6c48ff-e7b4-6983-d6cf-4068e7bd1f83'::uuid, 'PREBENJAMI', 'FECAPA', '4814', '12431', 'youth', 'https://www.fcpatinatge.cat/wp-content/uploads/2024/11/basesdecompeticiohp.pdf')
)
UPDATE public.teams AS team
SET age_group = reviewed.age_group,
    age_group_source = format('%s %s/%s (2026/27); %s',
        reviewed.federation, reviewed.competition_id, reviewed.external_team_id, reviewed.rules_url)
FROM reviewed
WHERE team.id = reviewed.team_id
  AND team.club_id = 'a48efe2f-c218-633e-6be6-4ce26e61f5cd'
  AND team.season_id = '94b6c5ab-ecc9-b4a5-4a2a-ad8d5446ff2e'
  AND team.category = reviewed.category
  AND team.age_group IS NULL
  AND team.age_group_source IS NULL
  AND EXISTS (
      SELECT 1
      FROM public.federation_team_entries AS entry
      JOIN public.federation_competitions AS competition ON competition.id = entry.competition_id
      JOIN public.seasons AS season ON season.id = competition.season_id
      WHERE entry.club_team_id = team.id
        AND entry.external_team_id = reviewed.external_team_id
        AND competition.club_id = team.club_id
        AND competition.season_id = team.season_id
        AND competition.federation = reviewed.federation
        AND competition.external_competition_id = reviewed.competition_id
        AND season.club_id = team.club_id
        AND season.label = '2026/27'
  );
