-- Operon Fomento: palavras-chave dos editais, base da lista "Sugeridos para você".
-- Pode ser executada mais de uma vez. Só preenche fichas com os dois campos ainda vazios.
-- Não altera prazo, situação, publicação nem permissões, e não cria evento ou aviso.
DO $mig$
BEGIN
  -- As tabelas do Operon nasceram fora desta pasta: em um banco sem elas, não há o que fazer.
  IF to_regclass('public.oe_edital') IS NULL THEN
    RAISE NOTICE 'public.oe_edital não existe: nada a fazer';
    RETURN;
  END IF;

  ALTER TABLE public.oe_edital
    ADD COLUMN IF NOT EXISTS palavras_chave text[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS termos_proximos text[] NOT NULL DEFAULT '{}';
  COMMENT ON COLUMN public.oe_edital.palavras_chave IS 'Temas que constam do edital. Usados na busca do portal e na aderência ao perfil.';
  COMMENT ON COLUMN public.oe_edital.termos_proximos IS 'Temas parecidos, escolhidos na curadoria. Usados só na aderência ao perfil.';

  UPDATE public.oe_edital e
     SET palavras_chave = v.palavras, termos_proximos = v.proximos
    FROM (VALUES
    -- Finep Proninc 2026: tecnologia social em economia solidária
    ('265afcf0-813b-49aa-b8a5-473ccf5b7d7d'::uuid, ARRAY['economia solidária', 'agroecologia', 'soberania alimentar', 'saneamento', 'reúso de água', 'resíduos', 'tecnologias financeiras solidárias', 'energias renováveis', 'saúde e segurança do trabalho'], ARRAY['agricultura familiar', 'bioinsumos', 'compostagem', 'saúde do solo', 'incubação tecnológica']),
    -- CNPq/Petrobras 31/2026: Projeto InspirAÇÃO
    ('26c95172-a904-4e92-935a-f15ace520ce5'::uuid, ARRAY['extensão universitária', 'jovens negras', 'ensino médio', 'divulgação científica', 'equidade de gênero', 'inclusão racial', 'indústria de energia'], ARRAY['educação básica', 'formação de recursos humanos', 'meninas na ciência']),
    -- CNPq 36/2026: cursos em biodiversidade amazônica
    ('b6dc3cc3-9348-4603-9edc-a43f4c2cfd52'::uuid, ARRAY['biodiversidade amazônica', 'conservação', 'povos indígenas', 'cobertura florestal', 'observação da Terra', 'bioeconomia', 'saúde humana e alimentação'], ARRAY['ecologia', 'recursos naturais', 'microbiologia ambiental', 'Amazônia']),
    -- CNPq/Embrapii 39/2026: Mestrado e Doutorado para Inovação
    ('a23df260-a9c2-4cd0-97fa-9716dc80eacb'::uuid, ARRAY['inovação', 'pesquisa aplicada', 'cooperação universidade e empresa', 'mestrado e doutorado acadêmico', 'Embrapii'], ARRAY['transferência de tecnologia', 'desenvolvimento tecnológico']),
    -- CNPq/MIR 22/2026: fortalecimento do Sinapir
    ('6de17e19-14a8-47c0-b969-3cbe31053b5e'::uuid, ARRAY['igualdade racial', 'Sinapir', 'políticas públicas', 'avaliação de programas', 'governança', 'consórcios públicos', 'financiamento público', 'Planapir'], ARRAY['racismo', 'administração pública', 'participação social']),
    -- CNPq/ICISTE 40/2026: cooperação Brasil e Rússia
    ('089457a5-5ef9-4e63-847c-45763da1de46'::uuid, ARRAY['fotônica', 'tecnologias quânticas', 'pesquisa climática', 'biodiversidade', 'cooperação internacional'], ARRAY['óptica', 'mudanças climáticas', 'ecologia', 'ecofisiologia', 'microbiologia do solo']),
    -- CAPES 29/2026: Cátedra Chico Mendes, em Birmingham
    ('07db93f4-a8ea-45bc-a7e3-827b4f373f8e'::uuid, ARRAY['ciências ambientais', 'mudanças climáticas', 'ecossistemas', 'sustentabilidade', 'sociedades e meio ambiente'], ARRAY['ecologia', 'biodiversidade', 'saúde do solo', 'ecofisiologia', 'serviços ecossistêmicos']),
    -- CNPq/MIR 23/2026: Programa Lélia Gonzalez
    ('91b907b9-325d-4d60-9d6c-d06fe477ab8c'::uuid, ARRAY['desigualdades étnico-raciais', 'racismo estrutural', 'ciência brasileira', 'educação', 'políticas públicas', 'divulgação científica'], ARRAY['relações raciais', 'ações afirmativas', 'história da ciência']),
    -- CNPq 38/2026: enfrentamento ao feminicídio
    ('591d3851-6bf3-439f-8356-7db22880c751'::uuid, ARRAY['feminicídio', 'violência de gênero', 'tecnologias digitais de prevenção', 'redes de atendimento', 'educação e comunicação', 'inovação social'], ARRAY['direitos humanos', 'saúde da mulher', 'segurança pública']),
    -- CNPq 27/2026 (CT-Hidro): eventos climáticos extremos
    ('b45536ea-db82-40ba-be4f-05cbf9b80f39'::uuid, ARRAY['eventos climáticos extremos', 'vulnerabilidade', 'desastres', 'mudanças climáticas', 'planejamento territorial', 'governança municipal', 'comunicação de risco'], ARRAY['recursos hídricos', 'erosão do solo', 'defesa civil', 'resiliência urbana']),
    -- Finep: pesquisa não clínica e clínica para o SUS
    ('8fa6c854-22cf-44ac-ba47-805eb2ef9b1e'::uuid, ARRAY['ensaios clínicos', 'ensaios não clínicos', 'plataformas tecnológicas', 'inteligência artificial em saúde', 'SUS', 'Complexo Econômico-Industrial da Saúde'], ARRAY['farmacologia', 'toxicologia', 'desenvolvimento de medicamentos', 'vacinas']),
    -- CNPq/CISB/Saab 37/2026: bolsas na Suécia
    ('68eef186-a44d-41e3-b57e-b4097af1bab7'::uuid, ARRAY['cibersegurança', 'redes de comunicação', 'sistemas autônomos', 'engenharia aeronáutica', 'propulsão', 'manufatura aditiva', 'materiais nano-reforçados', 'fatores humanos'], ARRAY['inteligência artificial', 'robótica', 'dinâmica dos fluidos computacional', 'defesa']),
    -- Finep Mais Inovação: cooperativas de reciclagem
    ('c74cfaab-b566-45c2-a8f3-b084952c73ed'::uuid, ARRAY['reciclagem', 'cooperativas de catadores', 'resíduos sólidos', 'subvenção econômica', 'produtividade', 'inovação'], ARRAY['economia circular', 'logística reversa', 'automação de triagem']),
    -- CAPES 28/2026: doutorado sanduíche em Illinois (Brasillinois)
    ('6aa78505-7b4e-4f80-8b53-a694aa08b386'::uuid, ARRAY['doutorado sanduíche', 'mobilidade acadêmica', 'Estados Unidos'], ARRAY['internacionalização da pós-graduação']),
    -- CNPq/ANR 32/2026: cooperação Brasil e França
    ('29093591-b78e-41c4-9e9f-1349dca069ae'::uuid, ARRAY['Uma Só Saúde', 'imunologia', 'doenças infecciosas', 'inflamação', 'doenças infecciosas e meio ambiente', 'computação de alto desempenho', 'inteligência artificial', 'computação quântica', 'modelagem e simulação'], ARRAY['epidemiologia', 'microbiologia', 'resistência antimicrobiana', 'zoonoses']),
    -- CNPq 35/2026: desinformação digital e plataformas
    ('c40f7aeb-6e2e-48ae-9f8a-6726c5341732'::uuid, ARRAY['desinformação', 'plataformas digitais', 'mercado publicitário', 'moderação de conteúdo', 'regulação', 'inteligência artificial', 'transparência'], ARRAY['comunicação digital', 'direito digital', 'eleições']),
    -- CAPES 11/2026: Cátedra Jorge Amado, em Cuba
    ('3aecb6b4-15f8-4b3f-9f5f-b706c4a5f5c6'::uuid, ARRAY['cultura', 'literatura', 'cooperação Brasil e Cuba', 'cátedra no exterior'], ARRAY['estudos latino-americanos', 'letras', 'artes']),
    -- Finep Cooperamais Brasil: empresas
    ('0b46b6b6-6e9b-4afe-b59c-0f0ebaa074eb'::uuid, ARRAY['agroindústria', 'segurança alimentar e nutricional', 'agricultura familiar', 'cooperativas', 'subvenção econômica', 'inovação'], ARRAY['bioinsumos', 'processamento de alimentos', 'biotecnologia vegetal']),
    -- CAPES 31/2026: Move Africa
    ('557321e6-2c8c-472b-81c3-38278e65a361'::uuid, ARRAY['cooperação Brasil e África', 'mobilidade acadêmica', 'projetos conjuntos de pesquisa', 'redes de pesquisa'], ARRAY['internacionalização da pós-graduação']),
    -- FAPES/SBEP 2026: Economia Azul Sustentável
    ('c41e73df-84ce-4822-a506-94e38f696879'::uuid, ARRAY['economia azul', 'infraestrutura marinha', 'restauração marinha', 'poluição', 'pesca', 'aquicultura', 'bioeconomia azul', 'comunidades costeiras', 'transição digital'], ARRAY['oceanografia', 'ecologia marinha', 'biotecnologia marinha']),
    -- CAPES 17/2026: CAPES/AUGM, segunda chamada
    ('d0b62b54-abc2-4255-a68c-671986fef592'::uuid, ARRAY['Grupo Montevidéu (AUGM)', 'mobilidade acadêmica', 'projetos conjuntos de pesquisa', 'América do Sul'], ARRAY['internacionalização da pós-graduação']),
    -- FAPES: apoio a consórcios do Horizonte Europa
    ('e9b3bce3-a307-45ca-b77a-7cb3d6344108'::uuid, ARRAY['Horizonte Europa', 'consórcio europeu', 'projetos colaborativos', 'cooperação internacional'], ARRAY['saúde', 'clima', 'energia', 'alimentação', 'indústria digital'])
    ) AS v(id, palavras, proximos)
   WHERE e.id = v.id AND e.palavras_chave = '{}' AND e.termos_proximos = '{}';
END
$mig$;
