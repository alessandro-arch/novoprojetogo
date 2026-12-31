import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.95.3";
import { AcessoNegado, criarLimitador, exigirAcesso, REGRA_FOMENTO, validarPdfBase64 } from "../_shared/iaPolicy.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

interface RequestBody {
  pdfBase64: string;
  type: "project" | "bolsista";
}

const limitar = criarLimitador();
const clienteDoUsuario = (authorization: string | null) => createClient(
  Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!,
  { global: { headers: { Authorization: authorization ?? "" } }, auth: { persistSession: false } },
);

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authorization = req.headers.get("Authorization");
    limitar(await exigirAcesso(clienteDoUsuario(authorization), authorization, REGRA_FOMENTO));

    const { pdfBase64: recebido, type } = (await req.json()) as RequestBody;
    const pdfBase64 = validarPdfBase64(recebido);

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const promptProject = `Extraia do documento e retorne APENAS JSON puro sem markdown:
{ "pesquisador_principal":"", "titulo":"", "edital":"", "orgao_financiador":"",
  "ano":null, "data_assinatura":"YYYY-MM-DD", "vigencia_inicio":"YYYY-MM-DD",
  "vigencia_fim":"YYYY-MM-DD", "valor_total":null,
  "fonte":"publica ou privada", "natureza":"auxilio_financeiro ou bolsa",
  "area":"pesquisa|inovacao|extensao|ensino|servicos|estagio_tecnico|participacao_evento|publicacao",
  "rubricas":[{"tipo":"","valor":null}] }

REGRAS IMPORTANTES:
- O campo "ano" DEVE ser o ano de INÍCIO DA VIGÊNCIA (vigencia_inicio). Extraia o ano de vigencia_inicio e use-o.
- O campo "area" DEVE ser exatamente um destes valores: pesquisa, inovacao, extensao, ensino, servicos, estagio_tecnico, participacao_evento, publicacao. Escolha o mais adequado ao conteúdo do documento.
- O campo "fonte" DEVE ser exatamente "publica" ou "privada".
- O campo "natureza" DEVE ser exatamente "auxilio_financeiro" ou "bolsa".
- Campos não encontrados retornar null.`;

    const promptBolsista = `Extraia do documento de bolsa e retorne APENAS JSON puro sem markdown:
{ "nome_bolsista":"", "email_bolsista":"", "modalidade":"ic|mestrado|doutorado|pos_doc|apoio_tecnico|extensao",
  "orientador":"", "coorientador":null, "coordenador":"", "edital":"", "orgao_financiador":"",
  "numero_termo":"", "cotas_total":null, "data_inicio":"YYYY-MM-DD", "data_fim":"YYYY-MM-DD",
  "titulo_plano":"", "area_conhecimento":"", "ppg_nome":"" }
NÃO extrair valor_mensal. Campos não encontrados retornar null.`;

    const prompt = type === "bolsista" ? promptBolsista : promptProject;

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: "Você é um assistente especializado em extrair dados estruturados de documentos acadêmicos brasileiros (termos de outorga, concessão, formulários de bolsa). Retorne APENAS JSON puro, sem markdown, sem explicações.",
          },
          {
            role: "user",
            content: [
              {
                type: "image_url",
                image_url: {
                  url: `data:application/pdf;base64,${pdfBase64}`,
                },
              },
              {
                type: "text",
                text: prompt,
              },
            ],
          },
        ],
        max_tokens: 2000,
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        return new Response(
          JSON.stringify({ error: "Limite de requisições excedido. Tente novamente em instantes." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        return new Response(
          JSON.stringify({ error: "Créditos insuficientes para IA." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const t = await response.text();
      console.error("AI gateway error:", response.status, t);
      return new Response(
        JSON.stringify({ error: "Erro no serviço de IA" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const data = await response.json();
    const rawText = data.choices?.[0]?.message?.content || "";
    console.log("AI raw response length:", rawText.length);

    // Clean markdown wrappers if present
    const cleaned = rawText
      .replace(/```json\s*/gi, "")
      .replace(/```\s*/g, "")
      .trim();
    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error("No JSON found in response");
      return new Response(
        JSON.stringify({ error: "Nenhum JSON válido encontrado na resposta da IA" }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonMatch[0]);
    } catch {
      console.error("JSON parse error");
      return new Response(
        JSON.stringify({ error: "Resposta da IA não contém JSON válido" }),
        { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ data: parsed }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    if (e instanceof AcessoNegado) {
      return new Response(JSON.stringify({ error: e.message }), {
        status: e.status, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    console.error("extract-fomento-pdf error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
