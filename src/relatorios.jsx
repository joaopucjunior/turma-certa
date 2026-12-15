import React, { useState } from "react";
import { db, doc, setDoc, getDocs, collection, query, where, orderBy, limit, serverTimestamp } from "./firebase.js";
import { useApp, Btn, Card, Chip, Voltar, Vazio } from "./ui.jsx";
import { estadoCamisas, nCamisas, DIA_CAMISAS } from "./camisas.jsx";
import { useCol, exportarExcel, fmtData, fmtHora, isGestor, estadoDoDia, esperadoNoDia, presente, ALERTAS, uid8 } from "./util.js";

export function Relatorios() {
  const ctx = useApp();
  const { ed, edId, criancas, turmaMap, papel, voltar } = ctx;
  const [busy, setBusy] = useState("");
  const [envios] = useCol(isGestor(papel) ? collection(db, "edicoes", edId, "enviosSeguradora") : null, [edId]);
  const T = (id) => turmaMap[id]?.nome || id;
  const nomeC = Object.fromEntries((criancas || []).map((c) => [c.id, c]));
  async function rodar(nome, fn) {
    setBusy(nome);
    try { await fn(); } catch (e) { ctx.toast("Erro: " + e.message); }
    setBusy("");
  }
  const todos = async (sub) => (await getDocs(collection(db, "edicoes", edId, sub))).docs.map((d) => ({ id: d.id, ...d.data() }));

  const chamadas = () => rodar("chamadas", async () => {
    const ev = await todos("eventos");
    const linhas = [];
    for (const d of ed.datas || []) {
      const st = estadoDoDia(ev.filter((e) => e.data === d));
      for (const c of (criancas || []).filter((c) => c.ativo !== false)) {
        const s = st[c.id];
        if (!esperadoNoDia(c, d) && !s) continue;
        linhas.push({ Dia: fmtData(d), Turma: T(s?.presenca?.turmaId || c.turmaId), Criança: c.nome, Esperada: esperadoNoDia(c, d) ? "sim" : "não", Presença: s?.presenca ? (s.presenca.tipo === "tardia" ? "atrasada" : s.presenca.tipo) : "sem marcação", "Hora entrada": s?.presenca ? fmtHora(s.presenca.horaLocal) : "", Saída: s?.saida ? fmtHora(s.saida.horaLocal) : "", "Retirada por": s?.saida?.responsavel || "" });
      }
    }
    const aus = {}; linhas.filter((l) => l.Presença === "ausente").forEach((l) => (aus[l.Criança] = (aus[l.Criança] || 0) + 1));
    await exportarExcel(`chamadas_${edId}.xlsx`, { Chamadas: linhas, "Ausências recorrentes": Object.entries(aus).filter(([, n]) => n >= 2).map(([k, n]) => ({ Criança: k, Ausências: n })) });
  });
  const saidas = () => rodar("saidas", async () => {
    const ev = await todos("eventos"); const exc = await todos("excecoes");
    const cancel = new Set(ev.filter((e) => e.tipo === "cancela").map((e) => e.refId));
    const linhas = ev.filter((e) => e.tipo === "saida").map((e) => {
      const x = exc.find((x) => x.id === e.excecaoId);
      return { Dia: fmtData(e.data), Hora: fmtHora(e.horaLocal), Turma: T(e.turmaId), Criança: nomeC[e.criancaId]?.nome || e.criancaId, "Retirada por": e.responsavel, Monitor: e.autorNome, Exceção: x ? "sim" : "", "Autorizado por": x?.autorizadorNome || "", "Como confirmou": x?.comoConfirmou || "", Desfeita: cancel.has(e.id) ? "sim" : "" };
    });
    const ex = exc.map((x) => ({ Dia: fmtData(x.data), Hora: fmtHora(x.criadoLocal), Turma: T(x.turmaId), Criança: x.criancaNome, Pessoa: x.pessoa?.nome, Parentesco: x.pessoa?.parentesco, Documento: x.pessoa?.doc, Status: x.status, Decisão: x.autorizadorNome || "", "Como confirmou": x.comoConfirmou || "", Motivo: x.motivo || "", Solicitante: x.solicitanteNome }));
    await exportarExcel(`saidas_${edId}.xlsx`, { Saídas: linhas, Exceções: ex });
  });
  const ocorrencias = () => rodar("ocorrencias", async () => {
    const r = await todos("registros");
    await exportarExcel(`registros_${edId}.xlsx`, { Registros: r.sort((a, b) => (a.criadoLocal || 0) - (b.criadoLocal || 0)).map((x) => ({ Dia: fmtData(x.data), Hora: fmtHora(x.criadoLocal), Turma: T(x.turmaId), Tipo: x.natureza, Categoria: x.categoriaNome, Gravidade: x.gravidade || "", Crianças: (x.criancas || []).map((id) => nomeC[id]?.nome).join(", "), Descrição: x.descricao || "", Providência: x.providencia || "", Status: x.status, Autor: x.autorNome, "Tratado por": x.responsavelGestao || "", Histórico: (x.historico || []).map((h) => `${h.nome}: ${h.texto}`).join(" | ") })) });
  });
  const monitoresTurma = () => rodar("monitores", async () => {
    const al = await todos("alocacoes"); const cads = (await getDocs(collection(db, "monitores"))).docs.map((d) => ({ id: d.id, ...d.data() }));
    const linhas = []; al.forEach((a) => (a.turmas || []).forEach((t) => { const c = cads.find((x) => x.id === a.id); linhas.push({ Turma: T(t), Monitor: a.nome, Papel: a.papelTurma?.[t] === "referencia" ? "Referência" : "Apoio", Celular: c?.celular || "", Email: c?.email || "" }); }));
    await exportarExcel(`monitores_por_turma_${edId}.xlsx`, { "Monitores por turma": linhas.sort((a, b) => a.Turma.localeCompare(b.Turma)) });
  });
  const seguradora = () => rodar("seguradora", async () => {
    const cads = (await getDocs(query(collection(db, "monitores"), where("status", "==", "aprovado")))).docs.map((d) => ({ id: d.id, ...d.data() }));
    const priv = Object.fromEntries((await getDocs(collection(db, "monitoresPrivado"))).docs.map((d) => [d.id, d.data()]));
    const al = await todos("alocacoes");
    const users = Object.fromEntries((await getDocs(collection(db, "usuarios"))).docs.map((d) => [d.id, d.data()]));
    const linhas = cads.map((c) => ({ Nome: c.nome, CPF: priv[c.id]?.cpf || "", Nascimento: c.nascimento ? c.nascimento.split("-").reverse().join("/") : "", Função: users[c.id]?.papel === "monitor" ? "Monitor(a)" : users[c.id]?.papel || "", "Início cobertura": fmtData(ed.datas?.[0], false) + "/" + (ed.datas?.[0] || "").slice(0, 4), "Fim cobertura": fmtData(ed.datas?.[ed.datas.length - 1], false) + "/" + (ed.datas?.[0] || "").slice(0, 4), Projeto: ed.projeto || "", Edição: ed.nome }));
    await exportarExcel(`seguradora_${edId}.xlsx`, { Seguradora: linhas });
    await setDoc(doc(db, "edicoes", edId, "enviosSeguradora", uid8()), { em: serverTimestamp(), emLocal: Date.now(), por: ctx.perfil.nome, pessoas: cads.map((c) => c.id), total: cads.length });
  });
  const trocasLinhas = () => (criancas || []).flatMap((c) => (c.historicoTurma || []).map((h) => ({ Dia: fmtData(h.data), Hora: h.emLocal ? new Date(h.emLocal).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "", Criança: c.nome, De: T(h.de), Para: T(h.para), Motivo: h.motivo || "", Por: h.por || "" })));
  const completo = () => rodar("completo", async () => {
    let [ev, exc, regs, conts, avisos, ciencias, blocos, chams] = await Promise.all(["eventos", "excecoes", "registros", "contagens", "avisos", "ciencias", "blocos", "chamadas"].map((x) => todos(x).catch(() => [])));
    const cancel = new Set(ev.filter((e) => e.tipo === "cancela").map((e) => e.refId));
    const cad = (criancas || []).map((c) => ({ Criança: c.nome, Nascimento: c.nascimento ? c.nascimento.split("-").reverse().join("/") : "", Turma: T(c.turmaId), Ativa: c.ativo === false ? "não" : "sim", Dias: (c.dias || []).map((d) => fmtData(d, false)).join(", "), Pedido: c.pedido || "", Responsável: c.responsavel?.nome || "", Telefone: c.responsavel?.tel || "", Email: c.responsavel?.email || "", Autorizados: (c.autorizados || []).map((a) => [a.nome, a.parentesco, a.tel].filter(Boolean).join(" ")).join(" | "), "Não autorizados": (c.proibidos || []).map((p) => p.nome).join(" | "), Alertas: (c.alertas || []).map((a) => ALERTAS[a]?.nome || a).join(", "), Saúde: c.saudeResumo || "", Alimentação: c.alimentacao || "", "Atividades com água": c.agua === false ? "não autorizada" : "sim", Irmãos: (c.irmaos || []).join(", "), Revisada: c.revisado ? "sim" : "não" }));
    // matriz de presença: uma linha por criança, uma coluna por dia
    const est = Object.fromEntries((ed.datas || []).map((d) => [d, estadoDoDia(ev.filter((e) => e.data === d))]));
    const matriz = (criancas || []).filter((c) => c.ativo !== false).map((c) => {
      const l = { Criança: c.nome, Turma: T(c.turmaId) };
      let p = 0, a = 0;
      for (const d of ed.datas || []) { const x = est[d][c.id]; const v = x?.presenca ? (x.presenca.tipo === "ausente" ? "F" : x.presenca.tipo === "tardia" ? "A" : "P") : esperadoNoDia(c, d) ? "—" : ""; if (v === "P" || v === "A") p++; if (v === "F") a++; l[fmtData(d, false)] = v; }
      l.Presenças = p; l.Faltas = a; return l;
    }).sort((x, y) => x.Turma.localeCompare(y.Turma) || x.Criança.localeCompare(y.Criança));
    const evCam = ev.filter((e) => e.data === DIA_CAMISAS), stCam = estadoCamisas(evCam);
    const camisas = (criancas || []).filter((c) => c.ativo !== false).map((c) => { const x = stCam[c.id] || {}; const q = (k) => (x[k] ? `${fmtData(x[k].diaReal, false)} ${fmtHora(x[k].horaLocal)} · ${x[k].autorNome || ""}` : ""); return { Criança: c.nome, Turma: T(c.turmaId), "Camisas devidas": nCamisas(c), "Chegou (1º dia)": q("chegada"), "Camisa 1": q("camisa1"), "Camisa 2": nCamisas(c) === 2 ? q("camisa2") : "não se aplica" }; }).sort((a, b) => a.Turma.localeCompare(b.Turma) || a.Criança.localeCompare(b.Criança));
    ev = ev.filter((e) => e.data !== DIA_CAMISAS);
    const log = ev.sort((a, b) => (a.horaLocal || 0) - (b.horaLocal || 0)).map((e) => ({ Dia: fmtData(e.data), Hora: fmtHora(e.horaLocal), Turma: T(e.turmaId), Criança: nomeC[e.criancaId]?.nome || e.criancaId || "", Tipo: e.tipo, Detalhe: e.justificativa || e.motivo || e.responsavel || "", Por: e.autorNome || "", Desfeito: cancel.has(e.id) ? "sim" : "" }));
    const nomeAviso = Object.fromEntries(avisos.map((a) => [a.id, a.titulo]));
    await exportarExcel(`arquivo_completo_${edId}_${new Date().toISOString().slice(0, 10)}.xlsx`, {
      "Presença (P A F)": matriz,
      Crianças: cad,
      "Trocas de turma": trocasLinhas(),
      Camisas: camisas,
      "Eventos (log)": log,
      Saídas: ev.filter((e) => e.tipo === "saida" && !cancel.has(e.id)).map((e) => ({ Dia: fmtData(e.data), Hora: fmtHora(e.horaLocal), Turma: T(e.turmaId), Criança: nomeC[e.criancaId]?.nome || e.criancaId, "Retirada por": e.responsavel, Monitor: e.autorNome, Exceção: e.excecaoId ? "sim" : "" })),
      Exceções: exc.map((x) => ({ Dia: fmtData(x.data), Hora: fmtHora(x.criadoLocal), Turma: T(x.turmaId), Criança: x.criancaNome, Pessoa: x.pessoa?.nome, Parentesco: x.pessoa?.parentesco, Documento: x.pessoa?.doc, Status: x.status, Decisão: x.autorizadorNome || "", "Como confirmou": x.comoConfirmou || "", Motivo: x.motivo || "", Solicitante: x.solicitanteNome })),
      Registros: regs.sort((a, b) => (a.criadoLocal || 0) - (b.criadoLocal || 0)).map((x) => ({ Dia: fmtData(x.data), Hora: fmtHora(x.criadoLocal), Turma: T(x.turmaId), Tipo: x.natureza, Categoria: x.categoriaNome, Gravidade: x.gravidade || "", Crianças: (x.criancas || []).map((id) => nomeC[id]?.nome).join(", "), Descrição: x.descricao || "", Providência: x.providencia || "", Status: x.status, Autor: x.autorNome, Histórico: (x.historico || []).map((h) => `${h.nome}: ${h.texto}`).join(" | ") })),
      Contagens: conts.sort((a, b) => (a.horaLocal || 0) - (b.horaLocal || 0)).map((x) => ({ Dia: fmtData(x.data), Hora: fmtHora(x.horaLocal), Turma: T(x.turmaId), Momento: x.momento || "", Contadas: x.contado ?? "", Esperadas: x.esperado ?? "", Confere: x.ok ? "sim" : "NÃO", Por: x.autorNome || "" })),
      "Chamadas concluídas": chams.map((x) => ({ Dia: fmtData(x.data), Turma: T(x.turmaId), Concluída: x.concluidaEm?.toDate ? x.concluidaEm.toDate().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : "", Esperadas: x.totais?.esperadas ?? "", Presentes: x.totais?.presentes ?? "", Ausentes: x.totais?.ausentes ?? "", "Sem marcação": x.totais?.semMarcacao ?? "", Por: x.autorNome || "" })),
      Avisos: avisos.map((a) => ({ Dia: fmtData(a.dataISO), Hora: fmtHora(a.criadoLocal), Nível: a.nivel, Título: a.titulo, Texto: a.texto || "", Para: a.publicoNome || "", Por: a.autorNome || "" })),
      "Ciência dos avisos": ciencias.map((x) => ({ Aviso: nomeAviso[x.avisoId] || x.avisoId, Monitor: x.nome || x.uid, Quando: x.em?.toDate ? x.em.toDate().toLocaleString("pt-BR") : "" })),
      Programação: blocos.sort((a, b) => (a.data + a.inicio).localeCompare(b.data + b.inicio)).map((b) => ({ Dia: fmtData(b.data), Turma: T(b.turmaId), Início: b.inicio, Fim: b.fim, Atividade: b.atividadeNome || b.titulo, Local: b.local || "", Status: b.status || "" })),
    });
  });
  const contingencia = () => ctx.go("contingencia");
  const aceites = () => rodar("aceites", async () => {
    const a = (await getDocs(collection(db, "manualAceites"))).docs.map((d) => d.data());
    await exportarExcel(`aceites_manual.xlsx`, { Aceites: a.map((x) => ({ Nome: x.nome, Versão: x.versao, Data: x.em?.toDate ? x.em.toDate().toLocaleString("pt-BR") : "" })) });
  });
  const ultimo = (envios || []).sort((a, b) => b.emLocal - a.emLocal)[0];
  const R = ({ n, d, f, gestor }) => (!gestor || isGestor(papel)) && (
    <div className="item"><div style={{ flex: 1 }}><b>{n}</b><div className="sub small">{d}</div></div><Btn v="sec sm" disabled={!!busy} onClick={f}>{busy && busy === n ? "…" : "Baixar"}</Btn></div>
  );
  return (
    <>
      <Voltar onClick={voltar} titulo="Relatórios" />
      <div className="sub">Arquivos em Excel. Toda exportação fica registrada na auditoria.</div>
      <div className="lista">
        <R n="Arquivo completo" d="Tudo da edição num só Excel, para arquivar: presença P/A/F por dia, cadastro, trocas de turma, camisas e chegada, saídas, exceções, registros, contagens, avisos e programação" f={completo} />
        <R n="Trocas de turma" d="Quem mudou de turma, quando, por quê e quem fez" f={() => rodar("Trocas de turma", () => exportarExcel(`trocas_turma_${edId}.xlsx`, { "Trocas de turma": trocasLinhas() }))} />
        <R n="Chamadas" d="Presença por dia, turma e criança; ausências recorrentes" f={chamadas} />
        <R n="Saídas" d="Quem retirou cada criança, quando, e as exceções autorizadas" f={saidas} />
        <R n="Ocorrências e solicitações" d="Todos os registros com status e histórico" f={ocorrencias} />
        <R n="Monitores por turma" d="Referência e apoio, com contatos" f={monitoresTurma} />
        <R n="Seguradora" d={`Monitores aprovados: nome, CPF, nascimento, função, período.${ultimo ? ` Último envio: ${new Date(ultimo.emLocal).toLocaleDateString("pt-BR")} (${ultimo.total} pessoas)` : ""}`} f={seguradora} gestor />
        <R n="Aceites do manual" d="Quem aceitou qual versão" f={aceites} gestor />
        <div className="item click" onClick={contingencia}><div style={{ flex: 1 }}><b>Lista de contingência</b><div className="sub small">Lista impressa da turma com autorizados e alertas</div></div>›</div>
      </div>
    </>
  );
}

export function Auditoria() {
  const ctx = useApp();
  const [log] = useCol(query(collection(db, "auditoria"), orderBy("em", "desc"), limit(300)), []);
  return (
    <>
      <Voltar onClick={ctx.voltar} titulo="Auditoria" />
      <div className="sub">Últimos 300 registros: acessos a fichas de saúde, exportações, exceções, mudanças de papel.</div>
      <div className="scrollx"><table className="t">
        <thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Alvo</th></tr></thead>
        <tbody>{(log || []).map((l) => <tr key={l.id}><td>{l.em?.toDate ? l.em.toDate().toLocaleString("pt-BR") : ""}</td><td>{l.email}</td><td>{l.acao}</td><td className="small">{JSON.stringify(l.alvo || {})}{l.novos != null ? ` novos ${l.novos}` : ""}</td></tr>)}</tbody>
      </table></div>
      {log && !log.length && <Vazio>Sem registros.</Vazio>}
    </>
  );
}
