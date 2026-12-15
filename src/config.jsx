import React, { useState } from "react";
import { db, doc, setDoc, serverTimestamp } from "./firebase.js";
import { useApp, Btn, Card, Chip, Voltar, Campo, CORES, confirmar } from "./ui.jsx";
import { fmtData, slug, auditar } from "./util.js";

export const TURMAS_PILOTO = [
  { id: "t34", nome: "3–4 · Vaga-lumes", faixa: "3 e 4 anos", cor: "#06B1CE" },
  { id: "t56", nome: "5–6 · Cometas", faixa: "5 e 6 anos", cor: "#C8578E" },
  { id: "t710", nome: "7–10 · Exploradores", faixa: "7 a 10 anos", cor: "#F5853F" },
];
const PADRAO = {
  id: "sd-dez-2026", nome: "Colônia Dez 2026", projeto: "Santa Dorotéia",
  datas: ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-21", "2026-12-22", "2026-12-23"],
  turmas: TURMAS_PILOTO,
  horaInicio: "13:00", horaFim: "18:00", limiteChamadaMin: 30, coordTel: "",
  locais: ["Quadra coberta (QC)", "Quadra externa", "Auditório (AG)", "Sala de artes (SA)", "Gramado", "Piscina", "Parquinho", "Refeitório", "Corredores/áreas externas"],
};

export function ConfigEdicao({ primeira }) {
  const ctx = useApp();
  const ed = ctx.ed || PADRAO;
  const [f, setF] = useState({ ...PADRAO, ...ed });
  const [novaData, setNovaData] = useState("");
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  const setT = (i, k, v) => set("turmas", f.turmas.map((t, j) => (j === i ? { ...t, [k]: v } : t)));
  async function salvar() {
    const id = ctx.edId || f.id || slug(f.projeto + "-" + f.nome);
    const { id: _x, ...dados } = f;
    await setDoc(doc(db, "edicoes", id), { ...dados, datas: [...dados.datas].sort(), atualizadoEm: serverTimestamp() }, { merge: true });
    if (!ctx.edId) await setDoc(doc(db, "config", "app"), { edicaoAtiva: id });
    auditar("edicao_salva", { edicaoId: id });
    ctx.toast("Edição salva"); if (!primeira) ctx.voltar();
  }
  return (
    <>
      {primeira ? <><h1>Configurar a edição</h1><div className="alerta azul">Primeiro acesso: confira os dados da colônia e salve. Já deixei preenchido com o piloto de dezembro.</div></> : <Voltar onClick={ctx.voltar} titulo="Edição, datas e turmas" />}
      <Card>
        <div className="grid2">
          <Campo label="Projeto (unidade)"><input value={f.projeto} onChange={(e) => set("projeto", e.target.value)} /></Campo>
          <Campo label="Nome da edição"><input value={f.nome} onChange={(e) => set("nome", e.target.value)} /></Campo>
          <Campo label="Início das atividades"><input type="time" value={f.horaInicio} onChange={(e) => set("horaInicio", e.target.value)} /></Campo>
          <Campo label="Saída"><input type="time" value={f.horaFim} onChange={(e) => set("horaFim", e.target.value)} /></Campo>
          <Campo label="Chamada atrasada após (min)"><input type="number" value={f.limiteChamadaMin} onChange={(e) => set("limiteChamadaMin", Number(e.target.value))} /></Campo>
          <Campo label="Telefone da coordenação (botão Ajuda)"><input inputMode="tel" value={f.coordTel} onChange={(e) => set("coordTel", e.target.value)} placeholder="(31) 9…" /></Campo>
        </div>
      </Card>
      <Card>
        <h3>Dias da colônia</h3>
        <div className="row wrap">{f.datas.slice().sort().map((d) => <Chip key={d} c="on" style={{ padding: "8px 10px" }}>{fmtData(d)} <span style={{ cursor: "pointer" }} onClick={() => set("datas", f.datas.filter((x) => x !== d))}>✕</span></Chip>)}</div>
        <div className="row"><input type="date" value={novaData} onChange={(e) => setNovaData(e.target.value)} /><Btn v="sec" onClick={() => { if (novaData && !f.datas.includes(novaData)) set("datas", [...f.datas, novaData]); setNovaData(""); }}>Adicionar</Btn></div>
      </Card>
      <Card>
        <h3>Turmas</h3>
        {f.turmas.map((t, i) => (
          <div key={t.id} className="row" style={{ alignItems: "flex-end" }}>
            <Campo label="Nome"><input value={t.nome} onChange={(e) => setT(i, "nome", e.target.value)} /></Campo>
            <Campo label="Faixa"><input value={t.faixa} onChange={(e) => setT(i, "faixa", e.target.value)} /></Campo>
            <input type="color" value={t.cor} onChange={(e) => setT(i, "cor", e.target.value)} style={{ width: 52, padding: 4 }} />
            <Btn v="ghost" onClick={() => confirmar("Remover turma? Crianças dessa turma ficarão sem turma.") && set("turmas", f.turmas.filter((_, j) => j !== i))}>✕</Btn>
          </div>
        ))}
        {f.turmas.map((t) => t.id).join() !== TURMAS_PILOTO.map((t) => t.id).join() && (
          <div className="alerta amarelo small">As turmas do piloto agora são 3–4, 5–6 e 7–10 anos. <Btn v="sec sm" onClick={() => confirmar("Trocar as turmas por 3–4, 5–6 e 7–10 anos? Depois salve a edição e reimporte as inscrições e a programação.") && set("turmas", TURMAS_PILOTO)}>Usar 3–4 · 5–6 · 7–10</Btn></div>
        )}
        <Btn v="sec sm" onClick={() => set("turmas", [...f.turmas, { id: "t" + Date.now().toString(36), nome: "Nova turma", faixa: "", cor: CORES[f.turmas.length % CORES.length] }])}>+ Turma</Btn>
        <div className="sub small">A faixa (ex.: “6 e 7 anos”) é usada para colocar cada criança na turma certa ao importar as inscrições.</div>
      </Card>
      <Card>
        <h3>Locais</h3>
        <textarea value={(f.locais || []).join("\n")} onChange={(e) => set("locais", e.target.value.split("\n"))} />
      </Card>
      <Btn v="ok" className="full" onClick={salvar}>Salvar edição</Btn>
    </>
  );
}
