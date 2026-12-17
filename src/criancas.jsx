import React, { useState, useMemo } from "react";
import { db, doc, setDoc, getDoc, getDocs, collection, writeBatch, serverTimestamp } from "./firebase.js";
import { useApp, Btn, Card, Chip, Modal, Voltar, Vazio, Campo, confirmar } from "./ui.jsx";
import { ALERTAS, norm, slug, uid8, fmtData, idade, loadXLSX, auditar, esperadoNoDia } from "./util.js";

// ---------------- Lista e edição ----------------
export function Criancas() {
  const ctx = useApp();
  const { criancas, ed, turmaMap, voltar } = ctx;
  const [busca, setBusca] = useState(""); const [turma, setTurma] = useState(""); const [filtro, setFiltro] = useState("");
  const [sel, setSel] = useState(null);
  const problemas = (c) => [
    !(c.autorizados || []).length && "sem autorizados",
    (c.autorizados || []).some((a) => !a.tel) && "autorizado sem telefone",
    !c.dias?.length && "dias não informados",
    !c.turmaId && "sem turma",
    !c.revisado && "não revisada",
  ].filter(Boolean);
  const lista = (criancas || []).filter((c) => (!busca || norm(c.nome).includes(norm(busca))) && (!turma || c.turmaId === turma) && (!filtro || (filtro === "inativas" ? c.ativo === false : problemas(c).includes(filtro))))
    .sort((a, b) => a.nome.localeCompare(b.nome));
  const ativos = (criancas || []).filter((c) => c.ativo !== false);
  const cont = (p) => ativos.filter((c) => problemas(c).includes(p)).length;
  return (
    <>
      <Voltar onClick={voltar} titulo="Crianças" direita={<Btn v="sm" onClick={() => setSel({ novo: true })}>+ Nova</Btn>} />
      <div className="sub">{ativos.length} crianças ativas · {(ed.turmas || []).map((t) => `${t.nome}: ${ativos.filter((c) => c.turmaId === t.id).length}`).join(" · ")}</div>
      {(() => { const g = {}; ativos.forEach((c) => (g[norm(c.nome).replace(/[^a-z ]/g, "")] ||= []).push(c)); const dup = Object.values(g).filter((x) => x.length > 1);
        return dup.length > 0 && <div className="alerta vermelho small"><b>Nome repetido:</b> {dup.map((x) => `${x[0].nome} (${x.map((c) => c.origem === "importacao" ? "pedido " + (c.pedido || "?") : "lançada à mão").join(" e ")})`).join("; ")}. Abra a ficha <b>lançada à mão</b> e desmarque “Inscrição ativa”; a do pedido é atualizada pela planilha.</div>; })()}
      <div className="row wrap">
        {["sem autorizados", "autorizado sem telefone", "dias não informados", "sem turma", "não revisada", "inativas"].map((p) => (
          <Chip key={p} c={filtro === p ? "on" : p === "inativas" ? "" : cont(p) ? "amarelo" : "verde"} style={{ cursor: "pointer", padding: "6px 10px" }} onClick={() => setFiltro(filtro === p ? "" : p)}>{p}{p !== "inativas" ? ` (${cont(p)})` : ""}</Chip>
        ))}
      </div>
      <div className="grid2"><input placeholder="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select value={turma} onChange={(e) => setTurma(e.target.value)}><option value="">Todas as turmas</option>{(ed.turmas || []).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></div>
      <div className="lista">
        {lista.map((c) => (
          <div key={c.id} className="item click" onClick={() => setSel(c)} style={{ borderLeft: `6px solid ${turmaMap[c.turmaId]?.cor || "#ccc"}`, opacity: c.ativo === false ? 0.5 : 1 }}>
            <div style={{ flex: 1 }}><b>{c.nome}</b> {(c.alertas || []).map((a) => ALERTAS[a]?.icone).join(" ")}
              <div className="sub small">{turmaMap[c.turmaId]?.nome || "sem turma"} · {c.nascimento ? idade(c.nascimento, ed.datas?.[0]) + " anos" : "?"} · {c.dias?.length ? `${c.dias.length} dia(s)` : "dias ?"} · {c.origem === "importacao" ? `pedido ${c.pedido || "?"}` : "lançada à mão"}</div>
              <div className="row wrap">{problemas(c).filter((p) => p !== "não revisada").map((p) => <Chip key={p} c="amarelo">{p}</Chip>)}</div></div>
            {c.revisado ? <Chip c="verde">revisada</Chip> : null}
          </div>
        ))}
        {!lista.length && <Vazio>Nenhuma criança.</Vazio>}
      </div>
      {sel && <EditarCrianca c={sel} onClose={() => setSel(null)} />}
    </>
  );
}

function EditarCrianca({ c, onClose }) {
  const ctx = useApp();
  const { ed, edId } = ctx;
  const [f, setF] = useState(() => ({ nome: "", apelido: "", nascimento: "", turmaId: ed.turmas?.[0]?.id || "", dias: [], alertas: [], saudeResumo: "", alimentacao: "", agua: true, responsavel: { nome: "", tel: "", email: "" }, autorizados: [], proibidos: [], ativo: true, ...c }));
  const [priv, setPriv] = useState(null);
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }));
  React.useEffect(() => { if (!c.novo) getDoc(doc(db, "edicoes", edId, "criancasPrivado", c.id)).then((s) => setPriv(s.exists() ? s.data() : {})).catch(() => setPriv({})); else setPriv({}); }, []);
  const tog = (k, v) => set(k, f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v]);
  async function salvar(revisar) {
    if (!f.nome.trim()) return ctx.toast("Nome obrigatório");
    const id = c.novo ? slug("manual-" + f.nome) + "-" + uid8().slice(0, 4) : c.id;
    const { novo, id: _i, ...dados } = f;
    const autorizados = dados.autorizados.filter((a) => a.nome.trim());
    const trocou = !c.novo && c.turmaId && f.turmaId !== c.turmaId;
    if (trocou) { dados.turmaManual = true; dados.historicoTurma = [...(c.historicoTurma || []), { de: c.turmaId, para: f.turmaId, data: ctx.data, emLocal: Date.now(), por: ctx.perfil.nome, motivo: "Alterada no cadastro" }]; }
    await setDoc(doc(db, "edicoes", edId, "criancas", id), { ...dados, autorizados, proibidos: dados.proibidos.filter((p) => p.nome.trim()), revisado: revisar ? true : !!f.revisado, atualizadoEm: serverTimestamp(), atualizadoPor: ctx.perfil.nome }, { merge: true });
    await setDoc(doc(db, "edicoes", edId, "criancasPrivado", id), { saudeDetalhe: priv?.saudeDetalhe || "", nota: priv?.nota || "", turmaId: f.turmaId }, { merge: true });
    auditar(c.novo ? "crianca_criada" : "crianca_editada", { criancaId: id });
    ctx.toast("Salvo"); onClose();
  }
  const setAut = (i, k, v) => set("autorizados", f.autorizados.map((a, j) => (j === i ? { ...a, [k]: v } : a)));
  return (
    <Modal titulo={c.novo ? "Nova criança" : f.nome} onClose={onClose} largura={720}>
      <div className="grid2">
        <Campo label="Nome completo"><input value={f.nome} onChange={(e) => set("nome", e.target.value)} /></Campo>
        <Campo label="Como é chamada"><input value={f.apelido || ""} onChange={(e) => set("apelido", e.target.value)} /></Campo>
        <Campo label="Nascimento"><input type="date" value={f.nascimento || ""} onChange={(e) => set("nascimento", e.target.value)} /></Campo>
        <Campo label="Turma"><select value={f.turmaId} onChange={(e) => set("turmaId", e.target.value)}>{(ed.turmas || []).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></Campo>
      </div>
      <label>Dias esperados (nenhum marcado = todos)</label>
      <div className="row wrap">{(ed.datas || []).map((d) => <Chip key={d} c={f.dias.includes(d) ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => tog("dias", d)}>{fmtData(d)}</Chip>)}</div>
      <label>Alertas</label>
      <div className="row wrap">{Object.entries(ALERTAS).map(([k, a]) => <Chip key={k} c={f.alertas.includes(k) ? "on" : ""} style={{ cursor: "pointer", padding: "8px 10px" }} onClick={() => tog("alertas", k)}>{a.icone} {a.nome}</Chip>)}</div>
      <Campo label="Resumo de saúde (aparece para o monitor da turma, inclusive offline)"><textarea value={f.saudeResumo || ""} onChange={(e) => set("saudeResumo", e.target.value)} /></Campo>
      <Campo label="Alimentação / lanche"><input value={f.alimentacao || ""} onChange={(e) => set("alimentacao", e.target.value)} /></Campo>
      <label className="row" style={{ color: "inherit" }}><input type="checkbox" checked={f.agua !== false} onChange={(e) => set("agua", e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Autorizada em atividades com água</label>
      <Campo label="Ficha de saúde detalhada (cada visualização fica registrada)"><textarea value={priv?.saudeDetalhe || ""} onChange={(e) => setPriv({ ...priv, saudeDetalhe: e.target.value })} /></Campo>
      <Campo label="Observação interna (só gestão)"><textarea value={priv?.nota || ""} onChange={(e) => setPriv({ ...priv, nota: e.target.value })} /></Campo>
      <h3 style={{ marginTop: 12 }}>Responsável principal</h3>
      <div className="grid3">
        <input placeholder="Nome" value={f.responsavel?.nome || ""} onChange={(e) => set("responsavel", { ...f.responsavel, nome: e.target.value })} />
        <input placeholder="Telefone" value={f.responsavel?.tel || ""} onChange={(e) => set("responsavel", { ...f.responsavel, tel: e.target.value })} />
        <input placeholder="E-mail" value={f.responsavel?.email || ""} onChange={(e) => set("responsavel", { ...f.responsavel, email: e.target.value })} />
      </div>
      <h3 style={{ marginTop: 12 }}>Autorizados a buscar</h3>
      {f.textoAutorizadosOriginal && <div className="alerta azul small">Texto do formulário: “{f.textoAutorizadosOriginal}”</div>}
      {f.autorizados.map((a, i) => (
        <Card key={i} style={{ padding: 10, marginBottom: 6 }}>
          <div className="grid2">
            <input placeholder="Nome" value={a.nome} onChange={(e) => setAut(i, "nome", e.target.value)} />
            <input placeholder="Parentesco" value={a.parentesco || ""} onChange={(e) => setAut(i, "parentesco", e.target.value)} />
            <input placeholder="Telefone" value={a.tel || ""} onChange={(e) => setAut(i, "tel", e.target.value)} />
            <input placeholder="4 últimos dígitos do documento" maxLength={4} value={a.doc4 || ""} onChange={(e) => setAut(i, "doc4", e.target.value.replace(/\D/g, ""))} />
          </div>
          <div className="row wrap small">Só nas datas: {(ed.datas || []).map((d) => <Chip key={d} c={(a.datas || []).includes(d) ? "on" : ""} style={{ cursor: "pointer" }} onClick={() => setAut(i, "datas", (a.datas || []).includes(d) ? a.datas.filter((x) => x !== d) : [...(a.datas || []), d])}>{fmtData(d, false)}</Chip>)}
            <Btn v="ghost sm" onClick={() => set("autorizados", f.autorizados.filter((_, j) => j !== i))}>Remover</Btn></div>
        </Card>
      ))}
      <Btn v="sec sm" onClick={() => set("autorizados", [...f.autorizados, { nome: "", parentesco: "", tel: "" }])}>+ Autorizado</Btn>
      <h3 style={{ marginTop: 12 }}>NÃO autorizados (ordem judicial informada)</h3>
      {f.proibidos.map((p, i) => <div key={i} className="row"><input value={p.nome} onChange={(e) => set("proibidos", f.proibidos.map((x, j) => (j === i ? { nome: e.target.value } : x)))} /><Btn v="ghost sm" onClick={() => set("proibidos", f.proibidos.filter((_, j) => j !== i))}>✕</Btn></div>)}
      <Btn v="sec sm" onClick={() => set("proibidos", [...f.proibidos, { nome: "" }])}>+ Não autorizado</Btn>
      <label className="row" style={{ color: "inherit", marginTop: 12 }}><input type="checkbox" checked={f.ativo !== false} onChange={(e) => set("ativo", e.target.checked)} style={{ width: 22, minHeight: 22 }} /> Inscrição ativa</label>
      <div className="grid2" style={{ marginTop: 12 }}><Btn v="sec" onClick={() => salvar(false)}>Salvar</Btn><Btn v="ok" onClick={() => salvar(true)}>Salvar e marcar revisada</Btn></div>
    </Modal>
  );
}

// ---------------- Importação da planilha do site ----------------
const CAMPOS = [
  ["pedido", "Número do pedido", ["numero do pedido", "pedido", "order"]],
  ["status", "Status do pedido", ["status"]],
  ["respNome", "Nome do responsável", ["nome do responsavel", "nome completo do responsavel", "responsavel", "nome (cobranca)", "nome cobranca", "first name"]],
  ["respEmail", "E-mail do responsável", ["e-mail do responsavel", "email do responsavel", "e-mail", "email"]],
  ["respTel", "Telefone do responsável", ["telefone do responsavel", "celular do responsavel", "telefone", "celular", "whatsapp", "phone"]],
  ["nome", "Nome completo da criança", ["nome completo da crianca", "nome da crianca", "crianca", "participante", "aluno"]],
  ["nascimento", "Data de nascimento", ["data de nascimento", "nascimento", "data nasc", "nasc"]],
  ["item", "Nome do item (faixa)", ["nome do item", "item", "produto"]],
  ["pacote", "Pacote ou diária", ["pacote ou diaria", "pacote", "plano"]],
  ["semana", "Semana escolhida", ["qual semana", "semana"]],
  ["dias", "Dias das diárias", ["escolha os dias", "dias das diarias", "dias"]],
  ["alergias", "Alergias (sim/não)", ["alergias", "alergia"]],
  ["quaisAlergias", "Quais alergias", ["quais alergias"]],
  ["deficiencia", "Deficiência/transtorno", ["deficiencia", "transtorno"]],
  ["quaisDeficiencia", "Quais (deficiência)", ["qual deficiencia", "quais deficiencia", "qual(is) deficiencia", "qual transtorno", "quais transtorno"]],
  ["restricao", "Restrição alimentar", ["restricao alimentar", "restricoes alimentares", "restric"]],
  ["quaisRestricao", "Quais restrições", ["quais restricoes", "qual restricao", "quais restricao"]],
  ["alimentacao", "Observações sobre alimentação", ["observacoes sobre alimentacao", "alimentacao", "lanche"]],
  ["medicacao", "Medicação", ["medicacao", "medicamento", "remedio"]],
  ["agua", "Autoriza atividades com água?", ["agua", "piscina"]],
  ["autorizados", "Pessoas autorizadas a buscar", ["autorizad", "buscar", "quem busca", "busca"]],
  ["nota", "Nota do cliente", ["nota do cliente", "obs. do cliente", "obs do cliente", "nota", "observac"]],
];

function adivinhar(headers) {
  const m = {}; const usados = new Set();
  const hs = headers.map((h) => [h, norm(h)]);
  for (const [k, , chaves] of CAMPOS) {
    for (const ch of chaves) {
      const hit = hs.find(([h, n]) => !usados.has(h) && n.includes(ch) && !(k === "alergias" && n.includes("quais")) && !(k === "deficiencia" && n.startsWith("qua")) && !(k === "restricao" && n.startsWith("qua")) && !(k === "respEmail" && (n.includes("crianca") || n.includes("confirmad"))) && !(k === "pedido" && (n.includes("status") || n.includes("data") || n.includes("valor"))));
      if (hit) { m[k] = hit[0]; usados.add(hit[0]); break; }
    }
  }
  return m;
}

function parseData(v) {
  if (v == null || v === "") return "";
  if (typeof v === "number") { const d = new Date(Math.round((v - 25569) * 86400000)); return d.toISOString().slice(0, 10); }
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/);
  if (m) { let y = +m[3]; if (y < 100) y += y > 30 ? 1900 : 2000; return `${y}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`; }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[0];
  return "";
}
const sim = (v) => /^s(im)?\b|^yes/i.test(String(v || "").trim());
const nao = (v) => /^n(ao|ão)?\b|^no\b/i.test(norm(v));
const vazioOuNao = (v) => !String(v || "").trim() || /^(nao|não|n\/a|na|nenhuma?|-)\.?$/i.test(norm(v));

// Telefone: tira “=” de fórmula; número em notação científica (3,19918E+11) perdeu dígitos e é descartado.
function limparTel(v) {
  if (typeof v === "number") return v > 1e9 && Number.isInteger(v) ? String(v) : "";
  const t = String(v || "").replace(/^=\s*/, "").trim();
  return /e\+?\d+$/i.test(t) ? "" : t;
}
function faixaNums(s) { return (String(s).match(/\d{1,2}/g) || []).map(Number).filter((n) => n >= 2 && n <= 15); }
function turmaPorFaixa(ed, item, nasc) {
  const ts = (ed.turmas || []).map((t) => { const n = faixaNums(t.faixa || t.nome); return { t, min: Math.min(...n), max: Math.max(...n) }; }).filter((x) => isFinite(x.min));
  const ref = ed.datas?.[0];
  const a = idade(nasc, ref);
  if (a != null) { const h = ts.find((x) => a >= x.min && a <= x.max); if (h) return h.t.id; }
  const n = faixaNums(item);
  if (n.length) { const lo = Math.min(...n); const h = ts.find((x) => lo >= x.min && lo <= x.max) || ts.find((x) => x.min >= lo); if (h) return h.t.id; }
  if (a != null && ts.length) return (a < ts[0].min ? ts[0] : ts[ts.length - 1]).t.id;
  return "";
}
function diasEsperados(ed, pacote, dias, semana) {
  const D = ed.datas || [];
  const p = norm(pacote), d = norm(dias), w = norm(semana), tudo = p + " " + d + " " + w;
  const metadeW = Math.ceil(D.length / 2);
  // Site: “Escolha qual semana” = pacote de 3 dias; “Escolha os dias” = diárias; tudo vazio = pacote completo.
  // Planilha da Vanessa: “Semana / Diária” = “2 semanas”, “1ª semana”, “2ª semana” ou “Diária”.
  const W = String(semana || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/2 semanas|duas semanas|complet|6 dias|todos/.test(W)) return D;
  if (!/diaria/.test(W) || !d) {
    if (/2\s*a\.?\s*semana|segunda/.test(W)) return D.slice(metadeW);
    if (/1\s*a\.?\s*semana|primeira/.test(W)) return D.slice(0, metadeW);
  }
  if (!p && !d && !w) return D;
  const datasCitadas = D.filter((x) => { const [, mm, dd] = x.split("-"); return new RegExp(`\\b0?${+dd}\\s*(/\\s*0?${+mm}|de dez)`).test(tudo) || new RegExp(`\\b0?${+dd}\\b`).test(d); });
  if (/6 dias|completo|semana inteira|todos/.test(p)) return D;
  if (/3 dias|pacote de 3|tres dias/.test(p)) {
    const metade = Math.ceil(D.length / 2);
    if (datasCitadas.length) { const segunda = datasCitadas.some((x) => D.indexOf(x) >= metade); return segunda ? D.slice(metade) : D.slice(0, metade); }
    if (/2a|segunda semana|21/.test(tudo)) return D.slice(metade);
    if (/1a|primeira semana|16/.test(tudo)) return D.slice(0, metade);
    return [];
  }
  if (datasCitadas.length) return datasCitadas;
  return [];
}
const PARENTESCOS = ["mãe", "mae", "pai", "avó", "avo", "avô", "tia", "tio", "irmã", "irma", "irmão", "irmao", "madrinha", "padrinho", "babá", "baba", "motorista", "madrasta", "padrasto", "prima", "primo", "vizinha", "vizinho", "bisavó"];
export function separarAutorizados(texto) {
  if (!texto) return [];
  const partes = String(texto).split(/\n|;|\/|\|| - (?=[A-ZÁÉÍÓÚÂÊÔÃÕ])|,(?=\s*[A-ZÁÉÍÓÚÂÊÔÃÕ][a-zà-ú]+\s)| e (?=[A-ZÁÉÍÓÚÂÊÔÃÕ])/).map((s) => s.trim()).filter((s) => s.length > 1);
  return partes.map((p) => {
    const telM = p.match(/(\+?55\s*)?\(?\d{2}\)?\s*9?\s?\d{4}[-.\s]?\d{4}/);
    const tel = telM ? telM[0].trim() : "";
    let resto = tel ? p.replace(telM[0], " ") : p;
    let parentesco = "";
    const pm = resto.match(new RegExp(`\\(?\\b(${PARENTESCOS.join("|")})\\b\\)?`, "i"));
    if (pm) { parentesco = pm[1]; resto = resto.replace(pm[0], " "); }
    const nome = resto.replace(/\b(tel|telefone|cel|celular|whats(app)?)\b:?/gi, " ").replace(/[()\-:,.]+/g, " ").replace(/\s+/g, " ").trim();
    return { nome, parentesco: parentesco ? parentesco[0].toUpperCase() + parentesco.slice(1).toLowerCase() : "", tel };
  }).filter((a) => a.nome.length > 1 && /[a-zA-Zà-ú]/.test(a.nome));
}

export function Importar() {
  const ctx = useApp();
  const { ed, edId, voltar, criancas } = ctx;
  const [linhas, setLinhas] = useState(null); const [headers, setHeaders] = useState([]); const [map, setMap] = useState({});
  const [abas, setAbas] = useState([]); const [wb, setWb] = useState(null); const [aba, setAba] = useState("");
  const [busy, setBusy] = useState(false); const [erro, setErro] = useState(""); const [feito, setFeito] = useState(null);

  async function abrir(file) {
    setErro(""); setFeito(null);
    try {
      const XLSX = await loadXLSX();
      const buf = await file.arrayBuffer();
      const w = XLSX.read(buf, { type: "array", cellDates: false });
      setWb(w); setAbas(w.SheetNames);
      const pref = w.SheetNames.find((n) => norm(n).includes("inscrit")) || w.SheetNames.find((n) => norm(n).includes("pedido")) || w.SheetNames[0];
      lerAba(w, pref, XLSX);
    } catch (e) { setErro(e.message); }
  }
  function lerAba(w, nome, XLSX = window.XLSX) {
    setAba(nome);
    const rows = XLSX.utils.sheet_to_json(w.Sheets[nome], { header: 1, defval: "", raw: true });
    let hi = rows.findIndex((r) => r.filter((x) => String(x).trim()).length >= 3);
    if (hi < 0) hi = 0;
    const hs = rows[hi].map((h, i) => String(h).trim() || `Coluna ${i + 1}`);
    const data = rows.slice(hi + 1).filter((r) => r.some((x) => String(x).trim())).map((r) => Object.fromEntries(hs.map((h, i) => [h, r[i]])));
    setHeaders(hs); setLinhas(data); setMap(adivinhar(hs));
    try { localStorage.setItem("tc_import_map_" + edId, JSON.stringify(adivinhar(hs))); } catch (e) {}
  }

  const porId = useMemo(() => Object.fromEntries((criancas || []).map((c) => [c.id, c])), [criancas]);
  const chaveNome = (n) => norm(n).replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
  const porNome = useMemo(() => { const m = {}; (criancas || []).forEach((c) => { if (c.ativo !== false) m[chaveNome(c.nome)] ||= c; }); return m; }, [criancas]);
  const acharExistente = (c) => porId[c.id] || porNome[chaveNome(c.nome)] || null;
  const editadaNoApp = (ex) => !!(ex && (ex.revisado || ex.turmaManual || ex.atualizadoPor || ex.origem !== "importacao"));
  const previa = useMemo(() => {
    if (!linhas) return null;
    const g = (r, k) => (map[k] ? r[map[k]] : "");
    const out = [];
    for (const r of linhas) {
      const nome = String(g(r, "nome") || "").trim().replace(/\s+/g, " ");
      if (!nome) continue;
      const status = norm(g(r, "status"));
      const ativo = !map.status || !status || status.includes("conclu") || status.includes("complet") || status.includes("pago") || status.includes("process");
      const nasc = parseData(g(r, "nascimento"));
      const alergiaTxt = vazioOuNao(g(r, "quaisAlergias")) ? "" : String(g(r, "quaisAlergias")).trim();
      const defTxt = vazioOuNao(g(r, "quaisDeficiencia")) ? (sim(g(r, "deficiencia")) ? "Sim (sem detalhe)" : "") : String(g(r, "quaisDeficiencia")).trim();
      const restTxt = vazioOuNao(g(r, "quaisRestricao")) ? (sim(g(r, "restricao")) ? "Sim (sem detalhe)" : "") : String(g(r, "quaisRestricao")).trim();
      const medTxt = vazioOuNao(g(r, "medicacao")) ? "" : String(g(r, "medicacao")).trim();
      const alim = vazioOuNao(g(r, "alimentacao")) ? "" : String(g(r, "alimentacao")).trim();
      const alertas = [];
      if (alergiaTxt || sim(g(r, "alergias"))) alertas.push("alergia");
      if (defTxt) alertas.push("deficiencia");
      if (restTxt || alim) alertas.push("alimentacao");
      if (medTxt) alertas.push("medicacao");
      const agua = map.agua ? !nao(g(r, "agua")) : true;
      if (!agua) alertas.push("agua");
      const saudeResumo = [alergiaTxt && `Alergia: ${alergiaTxt}`, defTxt && `Deficiência/transtorno: ${defTxt}`, restTxt && `Restrição alimentar: ${restTxt}`, medTxt && `Medicação: ${medTxt}`].filter(Boolean).join("\n");
      const autTexto = String(g(r, "autorizados") || "").trim();
      const pedido = String(g(r, "pedido") || "").trim();
      out.push({
        id: slug(`${pedido || "sem-pedido"}-${nome}`), pedido, nome, nascimento: nasc, ativo, statusOriginal: String(g(r, "status") || ""),
        turmaId: turmaPorFaixa(ed, g(r, "item"), nasc), itemOriginal: String(g(r, "item") || ""),
        dias: diasEsperados(ed, g(r, "pacote"), g(r, "dias"), g(r, "semana")), pacoteOriginal: [g(r, "pacote"), g(r, "semana"), g(r, "dias")].filter(Boolean).join(" · ") || "Pacote completo",
        alertas, saudeResumo, alimentacao: alim, agua,
        responsavel: { nome: String(g(r, "respNome") || "").trim(), tel: limparTel(g(r, "respTel")), email: String(g(r, "respEmail") || "").trim().toLowerCase() },
        autorizados: separarAutorizados(autTexto), textoAutorizadosOriginal: autTexto,
        _detalhe: [saudeResumo, alim && `Alimentação: ${alim}`].filter(Boolean).join("\n"), _nota: vazioOuNao(g(r, "nota")) ? "" : String(g(r, "nota")),
      });
    }
    // irmãos: mesmo pedido
    const porPedido = {}; out.forEach((c) => { if (c.pedido) (porPedido[c.pedido] ||= []).push(c.nome); });
    out.forEach((c) => { c.irmaos = (porPedido[c.pedido] || []).filter((n) => n !== c.nome); });
    return out;
  }, [linhas, map]);

  async function gravar() {
    setBusy(true); setErro("");
    try {
      let novos = 0, atualizados = 0, inativados = 0;
      const ops = [];
      for (const c of previa) {
        const ex = acharExistente(c);
        if (!c.ativo && !ex) continue;
        const { _detalhe, _nota, id: _id, ...dados } = c;
        const id = ex ? ex.id : _id; // criança lançada à mão com o mesmo nome: atualiza a ficha dela, sem duplicar
        if (!c.ativo) { ops.push([doc(db, "edicoes", edId, "criancas", id), { ativo: false, statusOriginal: c.statusOriginal }]); inativados++; continue; }
        const base = { ...dados, origem: "importacao", importadoEm: serverTimestamp() };
        if (ex?.responsavel) base.responsavel = { nome: c.responsavel.nome || ex.responsavel.nome || "", tel: c.responsavel.tel || ex.responsavel.tel || "", email: c.responsavel.email || ex.responsavel.email || "" };
        if (!c.autorizados.length && ex?.autorizados?.length) { delete base.autorizados; delete base.textoAutorizadosOriginal; }
        // O que a gestão mudou no app vale mais que a planilha: turma, dias, nascimento e autorizados ficam como estão.
        // Quem a coordenação liberou na saída continua autorizado depois de reimportar.
        const doApp = (ex?.autorizados || []).filter((a) => a.origem === "excecao");
        if (base.autorizados && doApp.length) base.autorizados = [...base.autorizados, ...doApp.filter((a) => !base.autorizados.some((b) => norm(b.nome) === norm(a.nome)))];
        if (editadaNoApp(ex)) { delete base.turmaId; delete base.dias; delete base.autorizados; delete base.textoAutorizadosOriginal; if (ex.nascimento) delete base.nascimento; }
        if (ex?.revisado) { delete base.alertas; delete base.saudeResumo; }
        if (ex && ex.origem !== "importacao") { delete base.nome; base.pedido = c.pedido; }
        if (!ex) base.revisado = false;
        ops.push([doc(db, "edicoes", edId, "criancas", id), base]);
        ops.push([doc(db, "edicoes", edId, "criancasPrivado", id), { saudeDetalhe: _detalhe, nota: _nota, turmaId: editadaNoApp(ex) ? ex.turmaId : c.turmaId }]);
        ex ? atualizados++ : novos++;
      }
      for (let i = 0; i < ops.length; i += 400) {
        const b = writeBatch(db);
        ops.slice(i, i + 400).forEach(([ref, d]) => b.set(ref, d, { merge: true }));
        await b.commit();
      }
      auditar("importacao_inscricoes", { arquivo: aba }, { novos, atualizados, inativados });
      setFeito({ novos, atualizados, inativados });
    } catch (e) { setErro(e.message); }
    setBusy(false);
  }

  const turmaMap = ctx.turmaMap;
  return (
    <>
      <Voltar onClick={voltar} titulo="Importar inscrições" />
      <Card>
        <div className="sub">Envie o relatório exportado do site de inscrição (Excel ou CSV). Pode reimportar quantas vezes quiser: crianças já importadas só são atualizadas, sem duplicar. Crianças marcadas como revisadas mantêm turma, dias e autorizados que a gestão ajustou.</div>
        <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => e.target.files[0] && abrir(e.target.files[0])} />
        {abas.length > 1 && <Campo label="Aba da planilha"><select value={aba} onChange={(e) => lerAba(wb, e.target.value)}>{abas.map((a) => <option key={a}>{a}</option>)}</select></Campo>}
        {erro && <div className="alerta vermelho">{erro}</div>}
      </Card>
      {linhas && <Card>
        <h3>Colunas</h3>
        <div className="sub small">Conferi automaticamente qual coluna é cada informação. Ajuste se algo estiver errado.</div>
        <div className="grid2">
          {CAMPOS.map(([k, nome]) => (
            <Campo key={k} label={nome}><select value={map[k] || ""} onChange={(e) => setMap({ ...map, [k]: e.target.value })}><option value="">— não tem —</option>{headers.map((h) => <option key={h} value={h}>{h}</option>)}</select></Campo>
          ))}
        </div>
      </Card>}
      {previa && <Card>
        <h3>Prévia: {previa.filter((c) => c.ativo).length} crianças ativas ({previa.filter((c) => !c.ativo).length} canceladas/outras)</h3>
        <div className="row wrap small">{(ed.turmas || []).map((t) => <Chip key={t.id}>{t.nome}: {previa.filter((c) => c.ativo && c.turmaId === t.id).length}</Chip>)}<Chip c="amarelo">sem turma: {previa.filter((c) => c.ativo && !c.turmaId).length}</Chip></div>
        <div className="row wrap small">
          <Chip c="amarelo">sem autorizados: {previa.filter((c) => c.ativo && !c.autorizados.length).length}</Chip>
          <Chip c="amarelo">dias não identificados: {previa.filter((c) => c.ativo && !c.dias.length).length}</Chip>
          <Chip c="amarelo">sem nascimento: {previa.filter((c) => c.ativo && !c.nascimento).length}</Chip>
          {previa.filter((c) => c.ativo && c.nascimento && !(idade(c.nascimento, ed.datas?.[0]) >= 2 && idade(c.nascimento, ed.datas?.[0]) <= 13)).map((c) => <Chip key={c.id} c="vermelho">conferir nascimento: {c.nome} ({fmtData(c.nascimento, false)}/{c.nascimento.slice(0, 4)})</Chip>)}
        </div>
        {(() => {
          const ativos = previa.filter((c) => c.ativo);
          const novas = ativos.filter((c) => !acharExistente(c));
          const mantidas = ativos.filter((c) => { const ex = acharExistente(c); return editadaNoApp(ex) && (ex.turmaId !== c.turmaId || (ex.dias || []).join() !== c.dias.join()); });
          return <>
            <div className="alerta azul small"><b>{novas.length} nova(s)</b>{novas.length ? `: ${novas.map((c) => c.nome).join(", ")}` : ""}. As demais só são atualizadas.</div>
            {mantidas.length > 0 && <div className="alerta amarelo small"><b>{mantidas.length} criança(s) alteradas no app mantêm turma e dias do app</b> (a planilha diz diferente):<br />{mantidas.map((c) => { const ex = acharExistente(c); return <div key={c.id}>• {c.nome}: app {turmaMap[ex.turmaId]?.nome || "?"} · {(ex.dias || []).map((d) => d.slice(8)).join(", ") || "todos"} — planilha {turmaMap[c.turmaId]?.nome || "?"} · {c.dias.map((d) => d.slice(8)).join(", ")}</div>; })}</div>}
          </>;
        })()}
        <div className="scrollx"><table className="t">
          <thead><tr><th>Criança</th><th>Turma</th><th>Dias</th><th>Alertas</th><th>Autorizados</th></tr></thead>
          <tbody>{previa.slice(0, 300).map((c) => (
            <tr key={c.id} style={{ opacity: c.ativo ? 1 : 0.4 }}>
              <td><b>{c.nome}</b><br /><span className="sub small">{c.nascimento ? fmtData(c.nascimento, false) + "/" + c.nascimento.slice(0, 4) : "?"} · ped. {c.pedido}{c.irmaos.length ? ` · irmão(s): ${c.irmaos.join(", ")}` : ""}{!c.ativo ? ` · ${c.statusOriginal}` : ""}</span></td>
              <td>{turmaMap[c.turmaId]?.nome || <span style={{ color: "#B42318" }}>?</span>}<br /><span className="sub small">{c.itemOriginal}</span></td>
              <td>{c.dias.length ? c.dias.map((d) => d.slice(8)).join(", ") : <span style={{ color: "#B42318" }}>?</span>}<br /><span className="sub small">{c.pacoteOriginal}</span></td>
              <td>{c.alertas.map((a) => ALERTAS[a]?.icone).join(" ")}</td>
              <td>{c.autorizados.map((a, i) => <div key={i}>{a.nome}{a.parentesco ? ` (${a.parentesco})` : ""} {a.tel}</div>)}{!c.autorizados.length && <span style={{ color: "#B42318" }}>nenhum</span>}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {feito ? <div className="alerta verde">Importação concluída: {feito.novos} novas, {feito.atualizados} atualizadas, {feito.inativados} inativadas. Revise as crianças com pendência em Mais › Crianças.</div> :
          <Btn v="ok" disabled={busy} onClick={gravar}>{busy ? "Gravando…" : `Importar ${previa.filter((c) => c.ativo).length} crianças`}</Btn>}
      </Card>}
    </>
  );
}
