import { z } from "zod";
export const DEMONSTRATION_MODULES = ["Operon Fomento", "ProjetoGO Gestão", "ProjetoGO Editais", "Service Desk", "Ainda não sei"] as const;
export const demonstrationSchema = z.object({
  name: z.string().trim().min(2, "Informe seu nome.").max(100, "Use até 100 caracteres."),
  institution: z.string().trim().min(2, "Informe sua instituição.").max(180, "Use até 180 caracteres."),
  email: z.string().trim().email("Informe um e-mail válido.").max(254).transform(v => v.toLowerCase()),
  module: z.enum(DEMONSTRATION_MODULES, { errorMap: () => ({ message: "Escolha um módulo de interesse." }) }),
  message: z.string().trim().max(2000, "Use até 2000 caracteres.").default(""),
});
export type DemonstrationValues = z.input<typeof demonstrationSchema>;
