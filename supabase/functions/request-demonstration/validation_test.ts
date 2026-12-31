import { assertEquals } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { schema, challengeAgeValid } from "./validation.ts";
const valid = { name: "Pessoa de teste", institution: "Instituição de teste", email: "pessoa@example.org", module: "Operon Fomento", challenge: "teste", website: "" };
Deno.test("validação no servidor exige campos e limita tamanho", () => {
  assertEquals(schema.safeParse(valid).success, true);
  for (const field of ["name", "institution", "email", "module"]) assertEquals(schema.safeParse({ ...valid, [field]: "" }).success, false);
  assertEquals(schema.safeParse({ ...valid, message: "x".repeat(2001) }).success, false);
  assertEquals(schema.safeParse({ ...valid, notification_status: "sent" }).success, false);
});
Deno.test("antispam exige pelo menos 3 segundos e expira após uma hora", () => {
  assertEquals(challengeAgeValid(10000, 12999), false);
  assertEquals(challengeAgeValid(10000, 13000), true);
  assertEquals(challengeAgeValid(10000, 3610001), false);
  assertEquals(challengeAgeValid(10000, 9999), false);
});
