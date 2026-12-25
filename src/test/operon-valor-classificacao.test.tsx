import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, it, expect, vi } from "vitest";
import ValorCuradoria from "@/components/operon/ValorCuradoria";
import type { EditalRow } from "@/pages/editais/CuradoriaPage";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ globalRole: "icca_admin" }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

async function formulario(tipo: string | null, valor: number | null = null) {
  const el = document.createElement("div"); document.body.appendChild(el);
  const root = createRoot(el);
  const dirty = vi.fn(); const entrada = vi.fn();
  const edital = { id: "teste", valor_tipo: tipo, valor_total_reais: valor, valor_confirmado_em: null } as EditalRow;
  await act(async () => root.render(<QueryClientProvider client={new QueryClient()}><ValorCuradoria edital={edital} onDirtyChange={dirty} onEntradaChange={entrada} /></QueryClientProvider>));
  const botao = (texto: string) => [...el.querySelectorAll("button")].find(b => b.textContent === texto)!;
  const preencher = async (id: string, texto: string) => {
    const campo = el.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${id}`)!;
    const proto = campo instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    await act(async () => {
      Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(campo, texto);
      campo.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const escolher = async (tipo: string) => {
    el.querySelector("details")!.open = true;
    await act(async () => el.querySelector<HTMLButtonElement>(`#valor-classificacao-${tipo}`)!.click());
  };
  const fechar = async () => { await act(async () => root.unmount()); el.remove(); };
  return { el, botao, preencher, escolher, entrada, dirty, fechar };
}

describe("revisão opcional da classificação do valor", () => {
  it.each([null, "nao_informado"])("permite classificar manualmente um valor inicialmente %s, sem inferência nem confirmação", async tipo => {
    const f = await formulario(tipo);
    try {
      expect(f.el.querySelector("details")!.open).toBe(false);
      await f.preencher("valor-reais", "1.500.000,00");
      expect(f.entrada.mock.lastCall![0].tipo).toBe(tipo ?? "__none__");
      expect(f.botao("Salvar sem confirmar").disabled).toBe(true);
      await f.escolher("total");
      expect(f.entrada.mock.lastCall![0]).toMatchObject({ tipo: "total", valor: "1.500.000,00" });
      expect(f.botao("Salvar sem confirmar").disabled).toBe(false);
      expect(f.botao("Confirmar valor").disabled).toBe(true);
      await f.preencher("valor-obs", "Item 5.2, página 4: orçamento total de R$ 1.500.000,00.");
      expect(f.botao("Confirmar valor").disabled).toBe(false);
      expect(f.dirty.mock.lastCall).toEqual([true]);
    } finally { await f.fechar(); }
  });
  it.each(["estimado", "por_agencia"])("permite corrigir %s sem alterar o valor digitado", async tipo => {
    const f = await formulario(tipo, 2000);
    try {
      await f.escolher("total");
      expect(f.entrada.mock.lastCall![0]).toMatchObject({ tipo: "total", valor: "2000" });
      expect(f.botao("Salvar sem confirmar").disabled).toBe(false);
    } finally { await f.fechar(); }
  });
  it("Sem valor não apaga o montante silenciosamente e ausência nunca é confirmada", async () => {
    const f = await formulario("total", 2000);
    try {
      await f.escolher("nao_informado");
      expect(f.entrada.mock.lastCall![0].valor).toBe("2000");
      expect(f.botao("Salvar sem confirmar").disabled).toBe(true);
      await f.preencher("valor-reais", "");
      expect(f.botao("Salvar sem confirmar").disabled).toBe(false);
      expect(f.botao("Confirmar valor").disabled).toBe(true);
    } finally { await f.fechar(); }
  });
  it("revisar classificação não permite zero", async () => {
    const f = await formulario(null);
    try {
      await f.preencher("valor-reais", "0"); await f.escolher("total");
      expect(f.botao("Salvar sem confirmar").disabled).toBe(true);
      expect(f.botao("Confirmar valor").disabled).toBe(true);
    } finally { await f.fechar(); }
  });
});