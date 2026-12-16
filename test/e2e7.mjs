import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const A = await (await b.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block" })).newPage();
A.setDefaultTimeout(8000); A.on("dialog", (d) => d.accept());
const erros = []; A.on("pageerror", (e) => erros.push(e.message));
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
await A.locator("nav.nav button", { hasText: "Agora" }).click();
for (const [t, nomes] of [["3–4", ["Liz Lopes Lobato", "Bernardo Bolina Cabral"]], ["7–10", ["Ava Manso Garzon"]]]) {
  await A.locator(".card", { hasText: t }).first().click(); await A.getByRole("button", { name: /Fazer chamada/ }).click();
  for (const n of nomes) await A.locator(".item", { hasText: n }).getByRole("button", { name: "✓" }).click();
  await A.waitForTimeout(500); await A.locator("nav.nav button", { hasText: "Agora" }).click();
}
await A.getByText("Presentes ›").click();
console.log("TITULO", await A.locator("main h1").first().innerText());
console.log("LISTA", (await A.locator(".lista .item b").allInnerTexts()).join(" | "));
console.log("CHIPS", (await A.locator(".sticky .chip").allInnerTexts()).join(" | "));
await A.getByText("Liz Lopes Lobato", { exact: true }).click(); await A.waitForTimeout(400);
console.log("FICHA", (await A.locator(".modal h2").innerText()));
await A.screenshot({ path: "/tmp/shots2/e7-ficha.png" });
await A.getByRole("button", { name: "Fechar" }).click();
await A.getByRole("button", { name: "Voltar" }).first().click();
console.log("VOLTOU", await A.locator("main h1").first().innerText());
} catch (e) { console.log("FALHA", e.message.split("\n")[0]); await A.screenshot({ path: "/tmp/shots2/e7-falha.png" }); }
console.log("ERROS", erros); await b.close();
