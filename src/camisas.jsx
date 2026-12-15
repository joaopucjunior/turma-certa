// Entrega de camisas e marcação da chegada no 1º dia.
// Grava como eventos (data "camisas"), que as regras já permitem para a turma do monitor:
// nada é apagado; desmarcar grava um evento "cancela".
import React, { useMemo, useState } from "react";
import { useApp, Btn, Card, Voltar, Vazio, Carregando, confirmar } from "./ui.jsx";
import { norm, fmtData } from "./util.js";
import { useEscopo } from "./dados.js";
import { addEventoRapido } from "./monitor.jsx";

export const DIA_CAMISAS = "camisas";
export const ITENS = [["chegada", "Chegou (1º dia)"], ["camisa1", "Camisa 1"], ["camisa2", "Camisa 2"]];
// Quem comprou uma diária só recebe uma camisa.
export const nCamisas = (c) => ((c.dias || []).length === 1 ? 1 : 2);
export const itensDe = (c) => ITENS.filter(([k]) => k !== "camisa2" || nCamisas(c) === 2);

export function estadoCamisas(eventos) {
  const cancel = new Set(eventos.filter((e) => e.tipo === "cancela").map((e) => e.refId));
  const st = {};
  eventos.filter((e) => e.tipo === "entrega" && !cancel.has(e.id)).sort((a, b) => (a.horaLocal || 0) - (b.horaLocal || 0))
    .forEach((e) => { (st[e.criancaId] ||= {})[e.item] ||= e; });
  return st;
}

export function useCamisas(turmas) {
  const ctx = useApp();
  const [ev] = useEscopo(ctx.edId, "eventos", turmas, ctx.gestao, [["data", "==", DIA_CAMISAS]], []);
  return useMemo(() => (ev ? estadoCamisas(ev) : null), [ev]);
}

export function Camisas({ turmaId: tProp }) {
  const ctx = useApp();
  const { voltar, turmaMap, criancas, gestao, minhasTurmas, ed } = ctx;
  const turmasVis = gestao ? (ed.turmas || []).map((t) => t.id) : minhasTurmas;
  const [turmaId, setTurmaId] = useState(tProp || turmasVis[0]);
  const st = useCamisas(gestao ? null : minhasTurmas);
  const [busca, setBusca] = useState("");
  if (!st || !criancas) return <Carregando />;
  const daTurma = criancas.filter((c) => c.turmaId === turmaId && c.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome));
  const lista = daTurma.filter((c) => !busca || norm(c.nome).includes(norm(busca)));
  const total = daTurma.reduce((n, c) => n + nCamisas(c), 0);
  const entregues = daTurma.reduce((n, c) => n + ["camisa1", "camisa2"].filter((k) => st[c.id]?.[k]).length, 0);
  const chegaram = daTurma.filter((c) => st[c.id]?.chegada).length;
  const completas = daTurma.filter((c) => itensDe(c).every(([k]) => st[c.id]?.[k])).length;

  function tocar(c, k, nome) {
    const e = st[c.id]?.[k];
    if (e) {
      if (!confirmar(`Desmarcar “${nome}” de ${c.nome}?`)) return;
      addEventoRapido(ctx, { criancaId: c.id, turmaId: e.turmaId, tipo: "cancela", refId: e.id, data: DIA_CAMISAS });
    } else addEventoRapido(ctx, { criancaId: c.id, turmaId, tipo: "entrega", item: k, diaReal: ctx.data, data: DIA_CAMISAS });
  }

  return (
    <>
      <Voltar onClick={voltar} titulo={`Camisas · ${turmaMap[turmaId]?.nome || ""}`} />
      {turmasVis.length > 1 && <div className="row wrap">{turmasVis.map((t) => <Btn key={t} v={t === turmaId ? "sm" : "sec sm"} onClick={() => setTurmaId(t)}>{turmaMap[t]?.nome || t}</Btn>)}</div>}
      <div className="sticky">
        <Card style={{ padding: 12 }}>
          <div className="row between wrap small"><b>Camisas entregues {entregues}/{total}</b><span>Chegaram <b>{chegaram}</b>/{daTurma.length} · Completas <b>{completas}</b></span></div>
          {daTurma.length > 15 && <input placeholder="Buscar nome" value={busca} onChange={(e) => setBusca(e.target.value)} />}
        </Card>
      </div>
      <div className="sub small">Quem comprou só uma diária recebe uma camisa. Toque de novo para desmarcar.</div>
      {!daTurma.length && <Vazio>Nenhuma criança nesta turma.</Vazio>}
      <div className="lista">
        {lista.map((c) => {
          const s = st[c.id] || {};
          const ok = itensDe(c).every(([k]) => s[k]);
          return (
            <div key={c.id} className="item" style={{ background: ok ? "#F2FBF6" : "#fff", flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 140px" }}><b>{c.nome}</b><div className="sub small">{nCamisas(c) === 1 ? "1 camisa (diária)" : "2 camisas"}{s.chegada ? ` · chegou ${fmtData(s.chegada.diaReal, false)}` : ""}</div></div>
              <div className="row" style={{ gap: 6 }}>
                {itensDe(c).map(([k, nome]) => (
                  <Btn key={k} v={s[k] ? "ok sm" : "sec sm"} style={{ minHeight: 48, minWidth: 64, fontSize: 13 }} onClick={() => tocar(c, k, nome)}>{s[k] ? "✓ " : ""}{nome}</Btn>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
