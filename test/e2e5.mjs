import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const A = await (await b.newContext({ viewport: { width: 420, height: 900 }, serviceWorkers: "block" })).newPage();
A.on("dialog", (d) => d.dismiss());
A.setDefaultTimeout(6000);
const erros = []; A.on("pageerror", (e) => erros.push(e.message));
const h1 = async () => { await A.waitForTimeout(350); return (await A.locator("main h1").first().innerText().catch(() => "?")).trim(); };
const back = async () => { await A.getByRole("button", { name: "Voltar" }).first().click(); };
const mais = async () => { await A.locator("nav.nav button", { hasText: "Mais" }).click(); };
const res = []; let falhas = 0;
const exp = async (nome, re) => { const t = await h1(); const ok = re.test(t); if (!ok) falhas++; res.push(`${ok ? "OK " : "ERRO"} ${nome}: “${t}”`); console.log(res[res.length - 1]); };
try {
await A.goto("http://localhost:5173/?emu=1");
await A.getByText("Criar conta (convite)").click();
await A.locator('input[type=email]').fill("admin@teste.com"); await A.locator('input[type=password]').fill("senha123");
await A.getByRole("button", { name: "Criar conta" }).click();
await A.getByText("Configurar a edição").waitFor({ timeout: 20000 }); await A.waitForTimeout(1500);
await A.getByRole("button", { name: "Salvar edição" }).click(); await A.getByText("Agora ·").waitFor({ timeout: 20000 });
await mais(); await A.getByText("Importar inscrições").click();
await A.locator('input[type=file]').setInputFiles("/tmp/in/vanessa.xlsx"); await A.getByText(/Prévia:/).waitFor({ timeout: 15000 });
A.removeAllListeners("dialog"); A.on("dialog", (d) => d.accept());
await A.getByRole("button", { name: /^Importar \d+ crianças/ }).click(); await A.getByText("Importação concluída").waitFor({ timeout: 20000 });
A.removeAllListeners("dialog"); A.on("dialog", (d) => d.dismiss());
await back(); await exp("Importar → Voltar = Mais (sem título) ou início", /\?|Agora/);
await A.locator("nav.nav button", { hasText: "Agora" }).click();
// 1. Agora → turma → chamada → voltar
await A.locator(".card", { hasText: "3–4" }).first().click(); await exp("Agora → turma", /Visão da turma/);
await A.getByRole("button", { name: /Fazer chamada/ }).click(); await exp("turma → chamada", /Chamada/);
await back(); await exp("chamada → Voltar = turma", /Visão da turma/);
await A.getByRole("button", { name: /Saída/ }).first().click(); await exp("turma → saída", /Saída/);
await back(); await exp("saída → Voltar = turma", /Visão da turma/);
await A.getByRole("button", { name: /Contagem/ }).click(); await back(); await exp("contagem → Voltar = turma", /Visão da turma/);
await A.getByRole("button", { name: /Registrar/ }).click(); await back(); await exp("registrar → Voltar = turma", /Visão da turma/);
await A.getByRole("button", { name: /Camisas e 1º dia/ }).click(); await exp("turma → camisas", /Camisas/); await back(); await exp("camisas → Voltar = turma", /Visão da turma/);
await A.getByRole("button", { name: /Lista da turma/ }).click(); await back(); await exp("lista → Voltar = turma", /Visão da turma/);
await A.getByRole("button", { name: /Fazer chamada/ }).click(); await A.goBack(); await exp("chamada → voltar do celular = turma", /Visão da turma/);
await back(); await exp("turma → Voltar = Agora", /Agora/);
// 2. Mais → Turmas → turma → chamada
await mais(); await A.getByText("Turmas (chamada e saída)").click(); await exp("Mais → Turmas", /Turmas/);
await A.locator(".item", { hasText: "5–6" }).click(); await exp("Turmas → turma", /Visão da turma/);
await A.getByRole("button", { name: /Fazer chamada/ }).click(); await back(); await exp("chamada → Voltar = turma", /Visão da turma/);
await back(); await exp("turma → Voltar = lista de Turmas", /Turmas/);
await A.locator("main button", { hasText: "‹" }).first().click(); await A.waitForTimeout(300);
res.push((await A.getByText("Turmas (chamada e saída)").count()) ? "OK  Turmas → Voltar = Mais" : (falhas++, "ERRO Turmas → Voltar não voltou ao Mais"));
// 3. telas do Mais
for (const [item, re] of [["Crianças e responsáveis", /Crianças/], ["Importar inscrições", /Importar/], ["Equipe: convites", /Equipe/], ["Banco de atividades", /atividades/i], ["Manual e aceites", /Manual/], ["Relatórios (Excel)", /Relatórios/], ["Lista de contingência", /contingência|Contingência|Lista/], ["Auditoria", /Auditoria/], ["Edição, datas e turmas", /Edição/], ["Camisas e chegada", /Camisas/], ["Pendências", /Pendências/]]) {
  await mais(); await A.getByText(item, { exact: false }).first().click(); await exp(`Mais → ${item}`, re);
  const temVoltar = await A.getByRole("button", { name: "Voltar" }).count();
  if (temVoltar) { await back(); await A.waitForTimeout(300); const ok = (await A.getByText("Turmas (chamada e saída)").count()) > 0 || /Agora/.test(await h1()); if (!ok) falhas++; res.push(`${ok ? "OK " : "ERRO"}   ↳ Voltar volta ao Mais/início: “${await h1()}”`); }
  else res.push(`--   ↳ (tela sem botão Voltar)`);
}
// 4. Relatórios → contingência → voltar
await mais(); await A.getByText("Relatórios (Excel)").click(); await A.getByText("Lista de contingência").last().click(); await exp("Relatórios → contingência", /contingência|Contingência|Lista/);
await back(); await exp("contingência → Voltar = Relatórios", /Relatórios/);
// 5. Crianças → ficha (modal) → fechar → voltar
await back(); await mais(); await A.getByText("Crianças e responsáveis").click();
// 6. abas
await A.locator("nav.nav button", { hasText: "Programação" }).click(); await exp("aba Programação", /Programação/);
if (await A.getByRole("button", { name: "Voltar" }).count()) { await back(); await exp("Programação → Voltar = Agora", /Agora/); }
await A.locator("nav.nav button", { hasText: "Avisos" }).click(); await exp("aba Avisos", /Avisos/);
await A.locator("nav.nav button", { hasText: "Saídas" }).click(); await exp("aba Saídas", /Saídas/);
} catch (e) { falhas++; res.push("FALHA " + e.message.split("\n")[0]); await A.screenshot({ path: "/tmp/shots2/e5-falha.png", fullPage: true }); }
console.log(res.join("\n")); console.log("FALHAS", falhas, "ERROS", erros);
await b.close();
