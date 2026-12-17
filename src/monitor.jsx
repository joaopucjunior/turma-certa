import React, { useMemo, useState } from "react";
import { db, doc, setDoc, getDoc, collection, query, where, serverTimestamp } from "./firebase.js";
import { useApp, Btn, Card, Chip, Modal, Voltar, Vazio, Carregando, Campo, confirmar } from "./ui.jsx";
import { ALERTAS, estadoDoDia, presente, esperadoNoDia, fmtData, fmtHora, uid8, idade, norm, telLink, auditar, useCol, useDocData, minDe, horaAgora, useTick, hojeISO } from "./util.js";

export async function addEvento(ctx, ev) {
  const id = uid8();
  const e = { ...ev, data: ev.data || ctx.data, horaLocal: Date.now(), hora: serverTimestamp(), uid: ctx.user.uid, autorNome: ctx.perfil.nome };
  await setDoc(doc(db, "edicoes", ctx.edId, "eventos", id), e).catch((x) => { console.error(x); ctx.toast("Erro ao gravar: " + x.message); });
  return id;
}
// setDoc com cache offline resolve só quando o servidor confirma; não aguardamos na interface.
export function addEventoRapido(ctx, ev) { const id = uid8(); const e = { ...ev, data: ev.data || ctx.data, horaLocal: Date.now(), hora: serverTimestamp(), uid: ctx.user.uid, autorNome: ctx.perfil.nome };
  setDoc(doc(db, "edicoes", ctx.edId, "eventos", id), e).catch((x) => ctx.toast("Erro ao gravar: " + x.message)); return id; }

export function Alertas({ c, grande }) {
  const al = c.alertas || [];
  if (!al.length) return null;
  return <span title={al.map((a) => ALERTAS[a]?.nome).join(", ")} style={{ fontSize: grande ? 18 : 15 }}>{al.map((a) => ALERTAS[a]?.icone || "•").join(" ")}</span>;
}

function useTurmaAtual(turmaIdProp) {
  const ctx = useApp();
  const ts = ctx.minhasTurmas;
  const [sel, setSel] = useState(() => turmaIdProp || localStorage.getItem("tc_turma") || ts[0]);
  const turmaId = turmaIdProp || (ts.includes(sel) ? sel : ts[0]);
  const setT = (t) => { setSel(t); localStorage.setItem("tc_turma", t); };
  return [turmaId, setT];
}

export function useTurmaDia(turmaId) {
  const { criancas, eventos, data } = useApp();
  return useMemo(() => {
    const doDia = (eventos || []).filter((e) => e.turmaId === turmaId && e.data === data);
    const st = estadoDoDia(doDia);
    const lista = (criancas || []).filter((c) => c.turmaId === turmaId && c.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome));
    const esperadas = lista.filter((c) => esperadoNoDia(c, data) || st[c.id]?.presenca);
    const pres = esperadas.filter((c) => presente(st[c.id]));
    const sairam = pres.filter((c) => st[c.id]?.saida);
    const marcadas = esperadas.filter((c) => st[c.id]?.presenca);
    return { lista, esperadas, st, pres, sairam, marcadas, carregado: !!criancas && !!eventos };
  }, [criancas, eventos, turmaId, data]);
}

export function Hoje({ turmaId: tProp }) {
  const ctx = useApp();
  const { ed, data, setData, go, turmaMap, minhasTurmas, edId, gestao, voltar } = ctx;
  useTick(30000);
  const [turmaId, setTurma] = useTurmaAtual(tProp);
  const turma = turmaMap[turmaId];
  const d = useTurmaDia(turmaId);
  const [blocos] = useCol(turmaId ? query(collection(db, "edicoes", edId, "blocos"), where("data", "==", data), where("turmaId", "==", turmaId)) : null, [edId, data, turmaId]);
  const fech = useDocData(turmaId ? doc(db, "edicoes", edId, "fechamentos", `${turmaId}_${data}`) : null, [edId, turmaId, data]);
  const chamadaDoc = useDocData(turmaId ? doc(db, "edicoes", edId, "chamadas", `${turmaId}_${data}_entrada`) : null, [edId, turmaId, data]);

  if (!turmaId) return <Card><h2>Aguardando alocação</h2><div className="sub">A gestão ainda não colocou você em uma turma desta edição. Assim que isso acontecer, sua turma aparece aqui.</div></Card>;
  const agora = horaAgora();
  const bl = (blocos || []).slice().sort((a, b) => a.inicio.localeCompare(b.inicio));
  const atual = bl.find((b) => minDe(b.inicio) <= agora && agora < minDe(b.fim));
  const prox = bl.find((b) => minDe(b.inicio) > agora);
  const papelTurma = ctx.aloc?.papelTurma?.[turmaId];
  const todosSairam = d.pres.length > 0 && d.sairam.length === d.pres.length;
  const fimPassou = agora >= minDe(ed.horaFim || "18:00") && data === hojeISO();

  async function encerrar() {
    const faltam = d.pres.filter((c) => !d.st[c.id]?.saida);
    let just = "";
    if (faltam.length) { just = prompt(`${faltam.length} criança(s) sem saída registrada: ${faltam.map((c) => c.nome).join(", ")}.\nEscreva a justificativa para encerrar:`); if (!just) return; }
    const resumo = prompt("Resumo do dia (opcional): como foi?") || "";
    await setDoc(doc(db, "edicoes", edId, "fechamentos", `${turmaId}_${data}`), { turmaId, data, uid: ctx.user.uid, autorNome: ctx.perfil.nome, em: serverTimestamp(), semSaida: faltam.map((c) => c.id), justificativa: just, resumo });
    ctx.toast("Dia encerrado");
  }

  return (
    <>
      {tProp && <Voltar onClick={voltar} titulo="Visão da turma" />}
      {minhasTurmas.length > 1 && !tProp && (
        <div className="row wrap">{minhasTurmas.map((t) => <Chip key={t} c={t === turmaId ? "on" : ""} onClick={() => setTurma(t)} style={{ cursor: "pointer", padding: "8px 12px" }}>{turmaMap[t]?.nome || t}</Chip>)}</div>
      )}
      <Card style={{ borderTop: `6px solid ${turma?.cor || "#1B8A6B"}` }}>
        <div className="row between">
          <div className="sub" style={{ fontWeight: 600 }}>{fmtData(data)} · {tProp ? "Turma" : "Sua turma"}</div>
          {ed.datas?.length > 1 && <select value={data} onChange={(e) => setData(e.target.value)} style={{ width: "auto", minHeight: 36, padding: "4px 8px" }}>{ed.datas.map((x) => <option key={x} value={x}>{fmtData(x, false)}</option>)}</select>}
        </div>
        <div className="zt" style={{ fontSize: 24, fontWeight: 700 }}>{turma?.nome || turmaId}</div>
        <div className="sub">{turma?.faixa}{papelTurma ? ` · Monitor de ${papelTurma === "referencia" ? "referência" : "apoio"}` : ""} · {d.esperadas.length} esperadas hoje</div>
      </Card>

      {(atual || prox) && (
        <Card>
          {atual && <><div className="row"><Chip c="azul">AGORA</Chip><b>{atual.inicio} – {atual.fim}</b></div>
            <div className="zt" style={{ fontSize: 20, fontWeight: 700 }}>{atual.atividadeNome || atual.titulo}</div><div className="sub">{atual.local}</div>
            {atual.status === "alterado" && <Chip c="amarelo">Alterado</Chip>}</>}
          {prox && <div className="small" style={{ borderTop: atual ? "1px solid #E6E9EC" : 0, paddingTop: atual ? 8 : 0 }}><b>Próximo · {prox.inicio}</b> {prox.atividadeNome || prox.titulo} · {prox.local}</div>}
        </Card>
      )}

      <div className="grid2">
        <Card><div className="sub">Presentes</div><div className="big zt">{d.pres.length}<span className="sub"> / {d.esperadas.length}</span></div></Card>
        <Card><div className="sub">Já saíram</div><div className="big zt">{d.sairam.length}<span className="sub"> / {d.pres.length}</span></div></Card>
      </div>
      {!chamadaDoc && data === hojeISO() && agora > minDe(ed.horaInicio || "13:00") + (ed.limiteChamadaMin || 30) && <div className="alerta amarelo">⏰ A chamada de entrada ainda não foi concluída.</div>}

      <div className="grid2">
        <Btn v="xl" onClick={() => go("chamada", { turmaId })}><span style={{ fontSize: 28 }}>✅</span>{chamadaDoc ? "Chamada ✓" : "Fazer chamada"}</Btn>
        <Btn v="xl warn" onClick={() => go("saida", { turmaId })}><span style={{ fontSize: 28 }}>🚪</span>Saída</Btn>
      </div>
      <div className="grid2">
        <Btn v="sec" onClick={() => go("contagem", { turmaId })}>👥 Contagem rápida</Btn>
        <Btn v="sec" onClick={() => go("registrar", { turmaId })}>📝 Registrar</Btn>
      </div>
      <div className="grid2">
        <Btn v="sec" onClick={() => go("camisas", { turmaId })}>👕 Camisas e 1º dia</Btn>
        {tProp ? <Btn v="sec" onClick={() => go("turmaLista", { turmaId })}>👧 Lista da turma</Btn> : <span />}
      </div>

      {fech ? <div className="alerta verde">✔ Dia encerrado por {fech.autorNome} às {fmtHora(fech.em)}.</div> :
        (todosSairam || fimPassou) && d.pres.length > 0 && (
          <Card>
            {todosSairam ? <div className="alerta verde">🎉 Todas as crianças presentes saíram.</div> : <div className="alerta vermelho">Ainda estão aqui: {d.pres.filter((c) => !d.st[c.id]?.saida).map((c) => c.nome).join(", ")}</div>}
            <Btn v="ok" onClick={encerrar}>Encerrar o dia da turma</Btn>
          </Card>
        )}
    </>
  );
}

export function Chamada({ turmaId }) {
  const ctx = useApp();
  const { voltar, turmaMap, data, edId } = ctx;
  const d = useTurmaDia(turmaId);
  const chamadaDoc = useDocData(doc(db, "edicoes", edId, "chamadas", `${turmaId}_${data}_entrada`), [edId, turmaId, data]);
  const [busca, setBusca] = useState("");
  if (!d.carregado) return <Carregando />;
  const marcar = (c, tipo) => {
    const atual = d.st[c.id]?.presenca?.tipo;
    if (atual === tipo) return;
    let justificativa = "";
    if (chamadaDoc && atual) { justificativa = prompt(`Corrigir a chamada de ${c.nome}? Escreva o motivo:`); if (!justificativa) return; }
    const t = tipo === "presente" && chamadaDoc && !atual ? "tardia" : tipo;
    addEventoRapido(ctx, { criancaId: c.id, turmaId, tipo: t, justificativa, correcao: !!(chamadaDoc && atual) });
  };
  const restantes = d.esperadas.filter((c) => !d.st[c.id]?.presenca);
  const ausentes = d.esperadas.filter((c) => d.st[c.id]?.presenca?.tipo === "ausente");
  async function marcarRestantes() {
    if (!confirmar(`Marcar ${restantes.length} criança(s) restantes como ausentes?`)) return;
    restantes.forEach((c) => addEventoRapido(ctx, { criancaId: c.id, turmaId, tipo: "ausente" }));
  }
  function concluir() {
    if (restantes.length && !confirmar(`${restantes.length} criança(s) sem marcação. Concluir mesmo assim?`)) return;
    setDoc(doc(db, "edicoes", edId, "chamadas", `${turmaId}_${data}_entrada`), {
      turmaId, data, momento: "entrada", uid: ctx.user.uid, autorNome: ctx.perfil.nome, concluidaEm: serverTimestamp(),
      totais: { esperadas: d.esperadas.length, presentes: d.pres.length, ausentes: ausentes.length, semMarcacao: restantes.length },
    }).catch((e) => ctx.toast(e.message));
    ctx.toast("Chamada concluída"); voltar();
  }
  const lista = d.esperadas.filter((c) => !busca || norm(c.nome).includes(norm(busca)));
  return (
    <>
      <Voltar onClick={voltar} titulo={`Chamada · ${turmaMap[turmaId]?.nome || ""}`} />
      <div className="sticky">
        <Card style={{ padding: 12 }}>
          <div className="row between wrap small"><b>Marcadas {d.marcadas.length}/{d.esperadas.length}</b><span>Presentes <b>{d.pres.length}</b> · Ausentes <b>{ausentes.length}</b></span></div>
          {d.esperadas.length > 15 && <input placeholder="Buscar nome" value={busca} onChange={(e) => setBusca(e.target.value)} />}
        </Card>
      </div>
      {chamadaDoc && <div className="alerta azul">Chamada concluída às {fmtHora(chamadaDoc.concluidaEm)}. Quem chegar agora entra como “chegou atrasada”; mudanças pedem motivo.</div>}
      {!d.esperadas.length && <Vazio>Nenhuma criança esperada para {fmtData(data)} nesta turma.</Vazio>}
      <div className="lista">
        {lista.map((c) => {
          const p = d.st[c.id]?.presenca?.tipo;
          return (
            <div key={c.id} className="item" style={{ background: p === "ausente" ? "#FFF6F5" : p ? "#F2FBF6" : "#fff" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{c.apelido || c.nome}</b> <Alertas c={c} />
                <div className="sub small">{c.apelido ? c.nome : ""}{p === "tardia" ? ` · chegou ${fmtHora(d.st[c.id].presenca.horaLocal)}` : ""}{c.dias?.length === 0 ? "" : ""}</div>
              </div>
              <Btn v={p === "presente" || p === "tardia" ? "ok sm" : "sec sm"} style={{ minHeight: 48, minWidth: 64 }} onClick={() => marcar(c, "presente")}>✓</Btn>
              <Btn v={p === "ausente" ? "danger sm" : "sec sm"} style={{ minHeight: 48, minWidth: 64 }} onClick={() => marcar(c, "ausente")}>✕</Btn>
            </div>
          );
        })}
      </div>
      {d.marcadas.length > 0 && restantes.length > 0 && <Btn v="sec" onClick={marcarRestantes}>Marcar {restantes.length} restantes como ausentes</Btn>}
      <Btn v="ok" className="full" onClick={concluir}>{chamadaDoc ? "Atualizar e voltar" : "Concluir chamada"}</Btn>
    </>
  );
}

// Mesma pessoa: mesmo primeiro nome e, se os dois tiverem sobrenome, algum sobrenome em comum.
export function mesmaPessoa(a, b) {
  const x = norm(a || "").split(/\s+/).filter(Boolean), y = norm(b || "").split(/\s+/).filter(Boolean);
  if (!x.length || !y.length || x[0] !== y[0]) return false;
  if (x.length === 1 || y.length === 1) return true;
  return x.slice(1).some((p) => p.length > 2 && y.slice(1).includes(p));
}
// Lista de quem pode buscar: o responsável do cadastro + autorizados (fixos e os liberados pela coordenação).
export function autorizadosDoDia(c, data) {
  const lista = (c.autorizados || []).filter((a) => !a.datas || !a.datas.length || a.datas.includes(data));
  const r = c.responsavel;
  if (r?.nome && !lista.some((a) => mesmaPessoa(a.nome, r.nome)) && !(c.proibidos || []).some((p) => mesmaPessoa(p.nome, r.nome)))
    lista.unshift({ nome: r.nome, parentesco: "Responsável do cadastro", tel: r.tel || "", docConferido: true });
  return lista;
}

export function Saida({ turmaId }) {
  const ctx = useApp();
  const { voltar, turmaMap, data, excecoes, edId, ed } = ctx;
  const d = useTurmaDia(turmaId);
  const [busca, setBusca] = useState("");
  const [sel, setSel] = useState(null);
  useTick(15000);
  if (!d.carregado) return <Carregando />;
  const aqui = d.pres.filter((c) => !d.st[c.id]?.saida && (!busca || norm(c.nome + " " + (c.apelido || "")).includes(norm(busca))));
  const recentes = d.sairam.map((c) => ({ c, e: d.st[c.id].saida })).filter(({ e }) => Date.now() - e.horaLocal < 120000 && e.uid === ctx.user.uid);
  return (
    <>
      <Voltar onClick={voltar} titulo={`Saída · ${turmaMap[turmaId]?.nome || ""}`} />
      <div className="sticky"><Card style={{ padding: 12 }}>
        <div className="row between small"><b>Ainda aqui: {d.pres.length - d.sairam.length}</b><span>Saíram {d.sairam.length}/{d.pres.length}</span></div>
        <input placeholder="Buscar criança" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </Card></div>
      {recentes.map(({ c, e }) => (
        <div key={e.id} className="alerta verde row between">
          <span>✔ {c.nome} saiu com {e.responsavel}</span>
          <Btn v="sec sm" onClick={() => { addEventoRapido(ctx, { criancaId: c.id, turmaId, tipo: "cancela", refId: e.id, justificativa: "Desfeito pelo monitor em até 2 min" }); ctx.toast("Saída desfeita"); }}>Desfazer</Btn>
        </div>
      ))}
      <div className="lista">
        {aqui.map((c) => {
          const exc = (excecoes || []).filter((x) => x.criancaId === c.id && x.data === data).sort((a, b) => (b.criadoLocal || 0) - (a.criadoLocal || 0))[0];
          return (
            <div key={c.id} className="item click" onClick={() => setSel(c)}>
              <div style={{ flex: 1 }}><b>{c.apelido || c.nome}</b> <Alertas c={c} /><div className="sub small">{c.nome}</div></div>
              {exc?.status === "pendente" && <Chip c="amarelo">Aguardando coordenação</Chip>}
              {exc?.status === "autorizada" && <Chip c="verde">Exceção autorizada</Chip>}
              {exc?.status === "negada" && <Chip c="vermelho">Exceção negada</Chip>}
              ›
            </div>
          );
        })}
        {!aqui.length && <Vazio>{d.pres.length ? "Todas as crianças presentes já saíram." : "Nenhuma criança presente. Faça a chamada primeiro."}</Vazio>}
      </div>
      {sel && <SaidaCrianca c={sel} turmaId={turmaId} onClose={() => setSel(null)} />}
    </>
  );
}

function SaidaCrianca({ c, turmaId, onClose }) {
  const ctx = useApp();
  const { data, excecoes, edId, ed } = ctx;
  const [resp, setResp] = useState(null);
  const [conferi, setConferi] = useState(false);
  const [modoExc, setModoExc] = useState(false);
  const [pessoa, setPessoa] = useState({ nome: "", parentesco: "", doc: "" });
  const auts = autorizadosDoDia(c, data);
  const exc = (excecoes || []).filter((x) => x.criancaId === c.id && x.data === data).sort((a, b) => (b.criadoLocal || 0) - (a.criadoLocal || 0))[0];
  const tel = telLink(ed.coordTel);

  function confirmarSaida(nome, extra = {}) {
    addEventoRapido(ctx, { criancaId: c.id, turmaId, tipo: "saida", responsavel: nome, ...extra });
    ctx.toast(`${c.nome} saiu com ${nome}`); onClose();
  }
  function pedirExcecao() {
    if (!pessoa.nome.trim() || !pessoa.parentesco.trim()) return ctx.toast("Preencha nome e parentesco");
    const id = uid8();
    setDoc(doc(db, "edicoes", edId, "excecoes", id), {
      criancaId: c.id, criancaNome: c.nome, turmaId, data, pessoa, status: "pendente",
      solicitante: ctx.user.uid, solicitanteNome: ctx.perfil.nome, criadoEm: serverTimestamp(), criadoLocal: Date.now(),
      respPrincipal: c.responsavel || null,
    }).catch((e) => ctx.toast(e.message));
    setModoExc(false); ctx.toast("Pedido enviado à coordenação");
  }
  return (
    <Modal titulo={c.nome} onClose={onClose}>
      <div className="lista">
        {(c.alertas || []).length > 0 && <div className="alerta amarelo"><Alertas c={c} grande /> {(c.alertas || []).map((a) => ALERTAS[a]?.nome).join(" · ")}</div>}
        {(c.proibidos || []).map((p, i) => <div key={i} className="alerta vermelho">⛔ NÃO autorizado: <b>{p.nome}</b></div>)}

        {exc?.status === "pendente" && <div className="alerta amarelo">⏳ Aguardando a coordenação autorizar a retirada por <b>{exc.pessoa.nome}</b> ({exc.pessoa.parentesco}). Não libere a criança ainda.{tel && <> <a href={tel}>Ligar para a coordenação</a></>}</div>}
        {exc?.status === "negada" && <div className="alerta vermelho">⛔ A coordenação NEGOU a retirada por {exc.pessoa.nome}. {exc.motivo}</div>}
        {exc?.status === "autorizada" && (
          <div className="alerta verde" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div>✔ Retirada autorizada por {exc.autorizadorNome}: <b>{exc.pessoa.nome}</b> ({exc.pessoa.parentesco}).</div>
            <Btn v="ok" className="full" onClick={() => confirmarSaida(exc.pessoa.nome, { excecaoId: exc.id })}>Confirmar saída de {c.apelido || c.nome} com {exc.pessoa.nome}</Btn>
          </div>
        )}

        {!modoExc && <>
          <h3 style={{ marginTop: 6 }}>Quem está buscando?</h3>
          {!auts.length && <div className="alerta vermelho">Nenhum responsável autorizado cadastrado. Use “Pessoa não está na lista”.</div>}
          {auts.map((a, i) => (
            <div key={i} className={"item click" + (resp === a ? " sel" : "")} onClick={() => { setResp(a); setConferi(false); }}>
              <div style={{ flex: 1 }}><b>{a.nome}</b><div className="sub small">{[a.parentesco, a.tel, a.doc4 ? `doc. final ${a.doc4}` : "", a.origem === "excecao" ? `liberado pela coordenação em ${fmtData(a.desde, false)}` : "", a.datas?.length ? "só hoje" : ""].filter(Boolean).join(" · ")}</div></div>
              {resp === a ? "●" : "○"}
            </div>
          ))}
          {resp && <>
            {resp.doc4 && !resp.docConferido && <label className="row" style={{ color: "inherit", fontSize: 15 }}><input type="checkbox" checked={conferi} onChange={(e) => setConferi(e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Conferi o documento (final {resp.doc4})</label>}
            <Btn v="ok" className="full" style={{ minHeight: 64 }} disabled={resp.doc4 && !resp.docConferido && !conferi} onClick={() => confirmarSaida(resp.nome)}>Confirmar saída de {c.apelido || c.nome} com {resp.nome}</Btn>
          </>}
          {exc?.status !== "pendente" && <Btn v="sec" onClick={() => setModoExc(true)}>Pessoa não está na lista</Btn>}
        </>}

        {modoExc && <>
          <div className="alerta azul">O monitor nunca libera sozinho. A coordenação liga para o responsável e decide.</div>
          <Campo label="Nome de quem veio buscar"><input value={pessoa.nome} onChange={(e) => setPessoa({ ...pessoa, nome: e.target.value })} /></Campo>
          <Campo label="Parentesco declarado"><input value={pessoa.parentesco} onChange={(e) => setPessoa({ ...pessoa, parentesco: e.target.value })} /></Campo>
          <Campo label="Documento (número)"><input value={pessoa.doc} onChange={(e) => setPessoa({ ...pessoa, doc: e.target.value })} /></Campo>
          <Btn v="warn" className="full" onClick={pedirExcecao}>Enviar para a coordenação</Btn>
          {!ctx.online && tel && <a className="btn danger full" href={tel}>Sem internet: ligar para a coordenação</a>}
          <Btn v="ghost" onClick={() => setModoExc(false)}>Cancelar</Btn>
        </>}
      </div>
    </Modal>
  );
}

export function Contagem({ turmaId }) {
  const ctx = useApp();
  const { voltar, turmaMap, edId, data } = ctx;
  const d = useTurmaDia(turmaId);
  const esperado = d.pres.length - d.sairam.length;
  const [n, setN] = useState(esperado);
  const [res, setRes] = useState(null);
  const [momento, setMomento] = useState("");
  function registrar() {
    const ok = Number(n) === esperado;
    setDoc(doc(db, "edicoes", edId, "contagens", uid8()), { turmaId, data, contado: Number(n), esperado, ok, momento, uid: ctx.user.uid, autorNome: ctx.perfil.nome, hora: serverTimestamp(), horaLocal: Date.now() }).catch((e) => ctx.toast(e.message));
    setRes(ok ? "ok" : "erro");
    if (ok) { ctx.toast("Contagem confere ✔"); voltar(); }
  }
  return (
    <>
      <Voltar onClick={voltar} titulo={`Contagem · ${turmaMap[turmaId]?.nome || ""}`} />
      <Card>
        <div className="sub">Devem estar com você agora (presentes e ainda não retiradas)</div>
        <div className="big zt">{esperado}</div>
        <Campo label="Momento (opcional)"><select value={momento} onChange={(e) => setMomento(e.target.value)}>
          {["", "Troca de espaço", "Saída da piscina", "Lanche", "Banheiro", "Embarque", "Outro"].map((m) => <option key={m} value={m}>{m || "—"}</option>)}
        </select></Campo>
        <label>Quantas você contou?</label>
        <div className="row">
          <Btn v="sec" style={{ minWidth: 64, fontSize: 24 }} onClick={() => setN((x) => Math.max(0, Number(x) - 1))}>−</Btn>
          <input type="number" inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} style={{ textAlign: "center", fontSize: 28, fontWeight: 700 }} />
          <Btn v="sec" style={{ minWidth: 64, fontSize: 24 }} onClick={() => setN((x) => Number(x) + 1)}>+</Btn>
        </div>
        <Btn v="ok" onClick={registrar}>Registrar contagem</Btn>
      </Card>
      {res === "erro" && <>
        <div className="alerta vermelho">A contagem não bate ({n} de {esperado}). Confira nome a nome:</div>
        <div className="lista">{d.pres.filter((c) => !d.st[c.id]?.saida).map((c) => <div key={c.id} className="item"><b style={{ flex: 1 }}>{c.apelido || c.nome}</b><span className="sub small">{c.nome}</span></div>)}</div>
        <Btn v="danger" className="full" style={{ minHeight: 64 }} onClick={() => ctx.go("registrar", { turmaId, ajuda: "naoLocalizada" })}>🚨 Criança não localizada</Btn>
      </>}
    </>
  );
}

export function TurmaLista({ turmaId: tProp }) {
  const ctx = useApp();
  const { turmaMap, minhasTurmas, voltar, data } = ctx;
  const [turmaId, setTurma] = useTurmaAtual(tProp);
  const d = useTurmaDia(turmaId);
  const [sel, setSel] = useState(null);
  if (!turmaId) return <Vazio>Sem turma alocada.</Vazio>;
  return (
    <>
      {tProp ? <Voltar onClick={voltar} titulo={turmaMap[turmaId]?.nome} /> : <h1>{turmaMap[turmaId]?.nome || "Turma"}</h1>}
      {minhasTurmas.length > 1 && !tProp && <div className="row wrap">{minhasTurmas.map((t) => <Chip key={t} c={t === turmaId ? "on" : ""} onClick={() => setTurma(t)} style={{ cursor: "pointer", padding: "8px 12px" }}>{turmaMap[t]?.nome}</Chip>)}</div>}
      <div className="sub">{d.lista.length} inscritas · {d.esperadas.length} esperadas em {fmtData(data)}</div>
      <div className="lista">
        {d.lista.map((c) => {
          const s = d.st[c.id];
          const esp = esperadoNoDia(c, data);
          return (
            <div key={c.id} className="item click" onClick={() => setSel(c)} style={{ opacity: esp || s ? 1 : 0.55 }}>
              <div style={{ flex: 1 }}><b>{c.apelido || c.nome}</b> <Alertas c={c} /><div className="sub small">{c.nome}{idade(c.nascimento, data) != null ? ` · ${idade(c.nascimento, data)} anos` : ""}{!esp ? " · não vem hoje" : ""}</div></div>
              {s?.saida ? <Chip>Saiu {fmtHora(s.saida.horaLocal)}</Chip> : presente(s) ? <Chip c="verde">Presente</Chip> : s?.presenca?.tipo === "ausente" ? <Chip c="vermelho">Ausente</Chip> : null}
            </div>
          );
        })}
      </div>
      {sel && <FichaCrianca c={sel} turmaId={turmaId} st={d.st[sel.id]} onClose={() => setSel(null)} />}
    </>
  );
}

// Troca de turma (pedido da família: ficar com irmão/colega). Vale a partir de agora; a chamada de hoje passa para a turma nova.
export async function trocarTurma(ctx, c, novaTurmaId, motivo, st) {
  const de = c.turmaId;
  if (!novaTurmaId || novaTurmaId === de) return;
  const reg = { de, para: novaTurmaId, data: ctx.data, emLocal: Date.now(), por: ctx.perfil.nome, motivo: motivo || "" };
  await setDoc(doc(db, "edicoes", ctx.edId, "criancas", c.id), { turmaId: novaTurmaId, turmaManual: true, historicoTurma: [...(c.historicoTurma || []), reg], atualizadoEm: serverTimestamp(), atualizadoPor: ctx.perfil.nome }, { merge: true });
  await setDoc(doc(db, "edicoes", ctx.edId, "criancasPrivado", c.id), { turmaId: novaTurmaId }, { merge: true });
  // Se já estava presente hoje (e não saiu), a presença acompanha a criança para a chamada da turma nova.
  if (presente(st) && !st?.saida) await addEvento(ctx, { criancaId: c.id, turmaId: novaTurmaId, tipo: "presente", justificativa: `Transferida de ${ctx.turmaMap?.[de]?.nome || de}` });
  auditar("troca_turma", { criancaId: c.id }, { de, para: novaTurmaId });
}

export function TrocarTurma({ c, st, onClose, onFeito }) {
  const ctx = useApp();
  const outras = (ctx.ed?.turmas || []).filter((t) => t.id !== c.turmaId);
  const [para, setPara] = useState(outras[0]?.id || "");
  const [motivo, setMotivo] = useState("Pedido da família: ficar com irmão/colega");
  const [busy, setBusy] = useState(false);
  async function ok() {
    setBusy(true);
    try { await trocarTurma(ctx, c, para, motivo, st); ctx.toast(`${c.nome} agora está em ${ctx.turmaMap?.[para]?.nome || para}`); (onFeito || onClose)(); }
    catch (e) { ctx.toast("Não foi possível trocar: " + e.message); setBusy(false); }
  }
  return (
    <Modal titulo={`Trocar ${c.nome} de turma`} onClose={onClose}>
      <div className="sub">Hoje em: <b>{ctx.turmaMap?.[c.turmaId]?.nome || "sem turma"}</b>. A troca vale a partir de agora e para os próximos dias{presente(st) && !st?.saida ? "; a presença de hoje vai junto para a chamada da turma nova" : ""}. Reimportar as inscrições não desfaz a troca.</div>
      <Campo label="Nova turma"><select value={para} onChange={(e) => setPara(e.target.value)}>{outras.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></Campo>
      <Campo label="Motivo"><input value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
      {(c.historicoTurma || []).length > 0 && <div className="sub small">Trocas anteriores: {c.historicoTurma.map((h) => `${fmtData(h.data, false)} ${ctx.turmaMap?.[h.de]?.nome || h.de} → ${ctx.turmaMap?.[h.para]?.nome || h.para}`).join(" · ")}</div>}
      <Btn v="ok" className="full" disabled={busy || !para} onClick={ok}>{busy ? "Trocando…" : "Confirmar troca"}</Btn>
    </Modal>
  );
}

export function FichaCrianca({ c, turmaId, st, onClose }) {
  const ctx = useApp();
  const [saude, setSaude] = useState(null);
  const [trocar, setTrocar] = useState(false);
  async function verSaude() {
    try {
      const s = await getDoc(doc(db, "edicoes", ctx.edId, "criancasPrivado", c.id));
      setSaude(s.exists() ? s.data() : { vazio: true });
      auditar("ver_ficha_saude", { criancaId: c.id, turmaId });
    } catch (e) { ctx.toast("Sem permissão ou sem conexão: " + e.message); }
  }
  const tel = telLink(c.responsavel?.tel);
  return (
    <Modal titulo={c.nome} onClose={onClose}>
      <div className="lista">
        <Card>
          <div className="sub">{c.apelido ? `Chamada de “${c.apelido}” · ` : ""}{c.nascimento ? `${idade(c.nascimento, ctx.data)} anos` : ""}</div>
          {(c.alertas || []).map((a) => <div key={a}>{ALERTAS[a]?.icone} <b>{ALERTAS[a]?.nome}</b></div>)}
          {c.saudeResumo && <div className="pre"><b>Saúde:</b> {c.saudeResumo}</div>}
          {c.alimentacao && <div className="pre"><b>Alimentação:</b> {c.alimentacao}</div>}
          {c.agua === false && <div><b>🚫 Não autorizada em atividades com água</b></div>}
          {!saude ? <Btn v="sec sm" onClick={verSaude}>Ver ficha de saúde completa (fica registrado)</Btn> :
            saude.vazio ? <div className="sub">Sem ficha detalhada.</div> : <div className="pre small">{saude.saudeDetalhe || "—"}</div>}
        </Card>
        <Card>
          <h3>Responsável principal</h3>
          <div>{c.responsavel?.nome || "—"} {tel && <a href={tel}>📞 {c.responsavel.tel}</a>}</div>
          <h3 style={{ marginTop: 8 }}>Autorizados a buscar</h3>
          {(c.autorizados || []).map((a, i) => <div key={i}>{a.nome} <span className="sub small">{[a.parentesco, a.tel, a.datas?.length ? "datas: " + a.datas.map((x) => fmtData(x, false)).join(", ") : ""].filter(Boolean).join(" · ")}</span></div>)}
          {(c.proibidos || []).map((p, i) => <div key={i} className="alerta vermelho">⛔ NÃO autorizado: {p.nome}</div>)}
        </Card>
        {!presente(st) && esperadoNoDia(c, ctx.data) && !st?.saida && (
          <Btn v="ok" onClick={() => { addEventoRapido(ctx, { criancaId: c.id, turmaId, tipo: "tardia" }); ctx.toast(`${c.nome}: chegou agora`); onClose(); }}>Chegou agora</Btn>
        )}
        {!esperadoNoDia(c, ctx.data) && !presente(st) && (
          <Btn v="sec" onClick={() => { addEventoRapido(ctx, { criancaId: c.id, turmaId, tipo: "tardia", justificativa: "Veio em dia não contratado" }); ctx.toast("Presença registrada"); onClose(); }}>Veio hoje (dia não previsto)</Btn>
        )}
        {ctx.gestao && <Btn v="sec" onClick={() => setTrocar(true)}>⇄ Trocar de turma</Btn>}
        {!ctx.gestao && <div className="sub small">Família pediu troca de turma? Avise a coordenação: a troca é feita por ela no app.</div>}
      </div>
      {trocar && <TrocarTurma c={c} st={st} onClose={() => setTrocar(false)} onFeito={() => { setTrocar(false); onClose(); }} />}
    </Modal>
  );
}
