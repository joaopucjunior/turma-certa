// Manutenção automática (roda quando um gestor/admin abre o app).
// Junta crianças repetidas: mesma criança lançada à mão e depois importada da planilha.
// Fica a ficha da planilha (pedido); a presença, saídas e camisas da ficha manual são copiadas para ela;
// a ficha manual é desativada (não é apagada). Crianças lançadas à mão sem repetida não são tocadas.
import { db, doc, setDoc, getDocs, collection, query, where, serverTimestamp } from "./firebase.js";
import { norm, uid8, auditar } from "./util.js";

const chave = (n) => norm(n).replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();

export async function mesclarDuplicadas(ctx) {
  const ativos = (ctx.criancas || []).filter((c) => c.ativo !== false);
  const g = {};
  ativos.forEach((c) => (g[chave(c.nome)] ||= []).push(c));
  const feitos = [];
  for (const grupo of Object.values(g)) {
    if (grupo.length < 2) continue;
    const fica = grupo.find((c) => c.origem === "importacao") || grupo[0];
    for (const sai of grupo.filter((c) => c.id !== fica.id && c.origem !== "importacao")) {
      const evs = (q) => getDocs(q).then((s) => s.docs.map((d) => ({ id: d.id, ...d.data() })));
      const base = collection(db, "edicoes", ctx.edId, "eventos");
      const [dela, daOutra] = await Promise.all([evs(query(base, where("criancaId", "==", sai.id))), evs(query(base, where("criancaId", "==", fica.id)))]);
      const cancel = new Set(dela.filter((e) => e.tipo === "cancela").map((e) => e.refId));
      const tem = new Set(daOutra.map((e) => `${e.data}|${e.tipo === "tardia" ? "presente" : e.tipo}|${e.item || ""}`));
      for (const e of dela.filter((e) => e.tipo !== "cancela" && !cancel.has(e.id))) {
        const k = `${e.data}|${e.tipo === "tardia" ? "presente" : e.tipo}|${e.item || ""}`;
        if (tem.has(k)) continue; tem.add(k);
        const { id, hora, ...resto } = e;
        await setDoc(doc(base, uid8()), { ...resto, criancaId: fica.id, turmaId: fica.turmaId, copiadoDe: id, hora: serverTimestamp(), justificativa: [e.justificativa, "copiado da ficha repetida"].filter(Boolean).join(" · ") });
      }
      // o que foi ajustado à mão na ficha manual passa para a que fica, se ela ainda não tiver
      const extra = {};
      if (!fica.autorizados?.length && sai.autorizados?.length) extra.autorizados = sai.autorizados;
      if (sai.proibidos?.length) extra.proibidos = [...(fica.proibidos || []), ...sai.proibidos];
      if (Object.keys(extra).length) await setDoc(doc(db, "edicoes", ctx.edId, "criancas", fica.id), extra, { merge: true });
      await setDoc(doc(db, "edicoes", ctx.edId, "criancas", sai.id), { ativo: false, mescladaCom: fica.id, mescladaEm: serverTimestamp(), mescladaPor: ctx.perfil?.nome || "" }, { merge: true });
      auditar("crianca_mesclada", { criancaId: sai.id }, { com: fica.id });
      feitos.push(fica.nome);
    }
  }
  return feitos;
}
