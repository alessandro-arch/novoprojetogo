import { z } from "npm:zod@3.25.76";
export const schema = z.object({
  name: z.string().trim().min(2).max(100),
  institution: z.string().trim().min(2).max(180),
  email: z.string().trim().email().max(254).transform(v => v.toLowerCase()),
  module: z.enum(["Operon Fomento", "ProjetoGO Gestão", "ProjetoGO Editais", "Service Desk", "Ainda não sei"]),
  message: z.string().trim().max(2000).default(""),
  website: z.string().max(200).default(""),
  challenge: z.string().min(1).max(200),
}).strict();
export function challengeAgeValid(issued: number, now: number) { return Number.isFinite(issued) && now - issued >= 3000 && now - issued <= 3600000; }
