import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const A = await (await b.newContext({ viewport: { width: 390, height: 760 }, serviceWorkers: "block" })).newPage();
A.setDefaultTimeout(8000); A.on("dialog", (d) => d.accept());
const out = [];
const checa = async (rot) => {
  const r = await A.evaluate(() => { const n = document.querySelector("nav.nav").getBoundingClientRect(); return { navTop: Math.round(n.top), navBottom: Math.round(n.bottom), vh: innerHeight, sy: Math.round(scrollY) }; });
  out.push(`${rot}: nav ${r.navTop}-${r.navBottom} (tela ${r.vh}, rolado ${r.sy}) ${r.navBottom === r.vh ? "OK fixa" : "ERRO"}`);
};
try {
await A.goto("http://localhost:5173/?emu=1");
await A.getByText("Criar conta (convite)").click();
await A.locator('input[type=email]').fill("admin@teste.com"); await A.locator('input[type=password]').fill("senha123");
await A.getByRole("button", { name: "Criar conta" }).click();
await A.getByText("Configurar a edição").waitFor({ timeout: 20000 }); await A.waitForTimeout(1500);
await A.getByRole("button", { name: "Salvar edição" }).click(); await A.getByText("Agora ·").waitFor({ timeout: 20000 });
await A.locator("nav.nav button", { hasText: "Mais" }).click(); await A.getByText("Importar inscrições").click();
await A.locator('input[type=file]').setInputFiles("/tmp/in/vanessa.xlsx"); await A.getByText(/Prévia:/).waitFor({ timeout: 15000 });
await A.getByRole("button", { name: /^Importar \d+ crianças/ }).click(); await A.getByText("Importação concluída").waitFor({ timeout: 20000 });
for (const hc of [false, true]) {
  await A.locator("nav.nav button", { hasText: "Mais" }).click();
  const cb = A.getByLabel(/Alto contraste/); if ((await cb.isChecked()) !== hc) await cb.click();
  await A.getByText("Turmas (chamada e saída)").click(); await A.locator(".item", { hasText: "3–4" }).click();
  await A.getByRole("button", { name: /Lista da turma/ }).click(); await A.waitForTimeout(500);
  await A.evaluate(() => scrollTo(0, 99999)); await A.waitForTimeout(300); await checa(`alto contraste ${hc ? "ligado" : "desligado"}, fim da lista`);
  await A.evaluate(() => scrollTo(0, 300)); await A.waitForTimeout(200); await checa(`alto contraste ${hc ? "ligado" : "desligado"}, meio`);
  await A.evaluate(() => scrollTo(0, 0)); await A.waitForTimeout(200);
  await A.locator(".item.click").first().click(); await A.waitForTimeout(500);
  const m = await A.evaluate(() => { const r = document.querySelector(".modal").getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }; });
  out.push(`ficha do 1º aluno (contraste ${hc}): ${m.top}-${m.bottom} de ${m.vh} ${m.top >= 0 && m.top < m.vh / 2 ? "OK visível" : "ERRO"}`);
  await A.screenshot({ path: `/tmp/shots2/e6-ficha-${hc}.png` });
  await A.getByRole("button", { name: "Fechar" }).click();
  await A.locator("nav.nav button", { hasText: "Agora" }).click();
}
} catch (e) { out.push("FALHA " + e.message.split("\n")[0]); await A.screenshot({ path: "/tmp/shots2/e6-falha.png" }); }
console.log(out.join("\n")); await b.close();
