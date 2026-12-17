import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const A = await (await b.newContext({ viewport: { width: 1000, height: 900 }, serviceWorkers: "block" })).newPage();
A.setDefaultTimeout(10000); A.on("dialog", (d) => d.accept());
const imp = async (f) => { await A.locator("nav.nav button", { hasText: "Mais" }).click(); await A.getByText("Importar inscrições").click(); await A.locator('input[type=file]').setInputFiles(f); await A.getByText(/Prévia:/).waitFor({ timeout: 15000 }); };
const ler = (id) => A.evaluate(async (id) => { const { db, doc, getDoc } = window.__tc; const s = await getDoc(doc(db, "edicoes/sd-dez-2026/criancas/" + id)); return s.exists() ? s.data() : null; }, id);
try {
await A.goto("http://localhost:5173/?emu=1");
await A.getByText("Criar conta (convite)").click();
await A.locator('input[type=email]').fill("admin@teste.com"); await A.locator('input[type=password]').fill("senha123");
await A.getByRole("button", { name: "Criar conta" }).click();
await A.getByText("Configurar a edição").waitFor({ timeout: 20000 }); await A.waitForTimeout(1500);
await A.getByRole("button", { name: "Salvar edição" }).click(); await A.getByText("Agora ·").waitFor({ timeout: 20000 });
await imp("/tmp/in/vanessa.xlsx"); await A.getByRole("button", { name: /^Importar \d+ crianças/ }).click(); await A.getByText("Importação concluída").waitFor({ timeout: 20000 });
// mudanças feitas "no app"
await A.evaluate(async () => { const { db, doc, setDoc } = window.__tc;
  await setDoc(doc(db, "edicoes/sd-dez-2026/criancas/659-maria-eduarda-mendonca-guimaraes"), { turmaId: "t34", turmaManual: true, atualizadoPor: "admin" }, { merge: true });
  await setDoc(doc(db, "edicoes/sd-dez-2026/criancas/636-liz-lopes-lobato"), { dias: ["2026-12-16", "2026-12-17"], atualizadoPor: "admin" }, { merge: true });
  await setDoc(doc(db, "edicoes/sd-dez-2026/criancas/manual-aurea-maria-magalhaes-bouchardet-ab12"), { nome: "Áurea Maria Magalhães Bouchardet", nascimento: "2021-03-03", turmaId: "t56", dias: ["2026-12-16", "2026-12-17", "2026-12-18"], ativo: true, revisado: true, origem: undefined ?? "manual", autorizados: [{ nome: "Diego Bouchardet", parentesco: "Pai", tel: "" }], atualizadoPor: "admin" });
});
await A.waitForTimeout(1500);
await imp("/tmp/in/vanessa2.xlsx");
console.log("AVISOS\n" + (await A.locator(".card", { hasText: "Prévia:" }).locator(".alerta").allInnerTexts()).join("\n"));
await A.getByRole("button", { name: /^Importar \d+ crianças/ }).click(); await A.getByText("Importação concluída").waitFor({ timeout: 20000 });
console.log(await A.getByText("Importação concluída").innerText());
const me = await ler("659-maria-eduarda-mendonca-guimaraes"), liz = await ler("636-liz-lopes-lobato"), au = await ler("manual-aurea-maria-magalhaes-bouchardet-ab12"), sam = await ler("690-samuel-eto-dutra");
console.log("MARIA EDUARDA turma", me.turmaId, "| LIZ dias", liz.dias.join(","), "| AUREA", au.turmaId, au.pedido, au.dias.join(","), au.responsavel?.nome, "| SAMUEL", sam?.turmaId, sam?.dias?.join(","));
await A.locator("nav.nav button", { hasText: "Mais" }).click(); await A.getByText("Crianças e responsáveis").click(); await A.waitForTimeout(1000);
console.log("AUREA na lista:", await A.getByText("Áurea Maria Magalhães Bouchardet", { exact: false }).count());
} catch (e) { console.log("FALHA", e.message.split("\n")[0]); await A.screenshot({ path: "/tmp/shots2/e8-falha.png", fullPage: true }); }
await b.close();
