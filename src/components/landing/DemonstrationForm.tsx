import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DEMONSTRATION_MODULES, demonstrationSchema, type DemonstrationValues } from "@/lib/demonstration";
import { toast } from "sonner";

export default function DemonstrationForm({ selectedModule }: { selectedModule: string }) {
  const [values, setValues] = useState<DemonstrationValues>({ name: "", institution: "", email: "", module: "Ainda não sei", message: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState(false);
  const [challenge, setChallenge] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [verificationError, setVerificationError] = useState(false);
  useEffect(() => { setReady(false); if (!challenge) return; const timer = setTimeout(() => setReady(true), 3100); return () => clearTimeout(timer); }, [challenge]);
  const honeypot = useRef<HTMLInputElement>(null);
  useEffect(() => { if (selectedModule) setValues(v => ({ ...v, module: selectedModule as DemonstrationValues["module"] })); }, [selectedModule]);
  const getChallenge = async () => {
    const { data, error } = await supabase.functions.invoke("request-demonstration", { method: "GET" });
    if (error || !data?.challenge) throw new Error("Não foi possível verificar o envio. Confira sua conexão e tente novamente.");
    setVerificationError(false);
    setChallenge(data.challenge);
    return data.challenge as string;
  };
  useEffect(() => { getChallenge().catch(() => setVerificationError(true)); }, []);
  const mutation = useMutation({
    mutationFn: async (valid: ReturnType<typeof demonstrationSchema.parse>) => {
      const token = challenge || await getChallenge();
      const { data, error } = await supabase.functions.invoke("request-demonstration", { body: { ...valid, challenge: token, website: honeypot.current?.value || "" } });
      if (error || !data?.success) {
        const response = error && "context" in error ? error.context as Response : null;
        const detail = response?.json ? await response.json().catch(() => null) : null;
        throw new Error(detail?.error || "Não foi possível enviar. Confira sua conexão e tente novamente. Se persistir, escreva para contato@innovago.app.");
      }
      return data;
    },
    onSuccess: () => { setSuccess(true); toast.success("Pedido recebido. Entraremos em contato pelo e-mail informado."); },
    onError: (error: Error) => { toast.error(error.message); getChallenge().catch(() => setVerificationError(true)); },
  });
  function field(name: "name" | "institution" | "email" | "message", label: string, max: number, type = "text") {
    const Control = name === "message" ? Textarea : Input;
    return <div className="space-y-2"><Label htmlFor={`demo-${name}`}>{label}</Label><Control id={`demo-${name}`} name={name} type={type} value={values[name]} maxLength={max} required={name !== "message"} aria-invalid={!!errors[name]} aria-describedby={errors[name] ? `demo-${name}-error` : undefined} className="min-h-11" onChange={e => setValues(v => ({ ...v, [name]: e.target.value }))} />{errors[name] && <p id={`demo-${name}-error`} className="text-sm text-destructive">{errors[name]}</p>}</div>;
  }
  return <form aria-label="Agendar demonstração" noValidate className="mt-8 space-y-5 text-left" onSubmit={e => {
    e.preventDefault(); setSuccess(false);
    const parsed = demonstrationSchema.safeParse(values);
    if (!parsed.success) { setErrors(Object.fromEntries(parsed.error.issues.map(i => [i.path[0], i.message]))); toast.error("Confira os campos indicados."); return; }
    setErrors({}); mutation.mutate(parsed.data);
  }}>
    <div className="grid gap-5 sm:grid-cols-2">{field("name", "Nome", 100)}{field("institution", "Instituição", 180)}</div>
    {field("email", "E-mail", 254, "email")}
    <div className="space-y-2"><Label htmlFor="demo-module">Módulo de interesse</Label><Select value={values.module} onValueChange={module => setValues(v => ({ ...v, module: module as DemonstrationValues["module"] }))}><SelectTrigger id="demo-module" className="min-h-11" aria-required="true"><SelectValue /></SelectTrigger><SelectContent>{DEMONSTRATION_MODULES.map(m => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent></Select></div>
    {field("message", "Mensagem (opcional)", 2000)}
    <div hidden aria-hidden="true"><label>Website<input ref={honeypot} name="website" tabIndex={-1} autoComplete="off" /></label></div>
    <p className="text-sm text-muted-foreground">Usaremos seus dados apenas para responder ao seu pedido de demonstração.</p>
    {verificationError && <p role="alert" className="text-sm text-destructive">Verificação indisponível. Confira sua conexão. <button type="button" className="underline min-h-11" onClick={() => getChallenge().catch(() => setVerificationError(true))}>Tentar verificação novamente</button></p>}
    {mutation.isError && <p role="alert" className="text-sm text-destructive">{mutation.error.message} Seus dados foram mantidos.</p>}
    {success && <p role="status" className="rounded-xl border border-border p-4 font-medium">Pedido recebido. Entraremos em contato pelo e-mail informado.</p>}
    <Button type="submit" variant="dark" size="lg" className="min-h-12 w-full sm:w-auto" disabled={mutation.isPending || success || !ready}>{mutation.isPending ? "Enviando pedido..." : !ready ? "Preparando envio..." : "Agendar demonstração"}</Button>
  </form>;
}
