import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const A = await (await b.newContext({ viewport: { width: 1100, height: 900 }, serviceWorkers: "block" })).newPage();
A.on("dialog", (d) => d.accept());
const imp = async (f) => {
  await A.getByRole("button", { name: /Mais/ }).click(); await A.getByText("Importar inscrições").click();
  await A.locator('input[type=file]').setInputFiles(f); await A.getByText(/Prévia:/).waitFor({ timeout: 15000 });
};
try {
await A.goto("http://localhost:5173/?emu=1");
await A.getByText("Criar conta (convite)").click();
await A.locator('input[type=email]').fill("admin@teste.com"); await A.locator('input[type=password]').fill("senha123");
await A.getByRole("button", { name: "Criar conta" }).click();
await A.getByText("Configurar a edição").waitFor({ timeout: 15000 }); await A.waitForTimeout(1500);
await A.getByRole("button", { name: "Salvar edição" }).click(); await A.getByText("Agora ·").waitFor({ timeout: 20000 });
await imp("/tmp/in/orders.xlsx");
await A.getByRole("button", { name: /^Importar \d+ crianças/ }).click(); await A.getByText("Importação concluída").waitFor({ timeout: 20000 });
await imp("/tmp/in/vanessa.xlsx");
const sels = await A.locator(".card", { hasText: "Colunas" }).locator("label, .campo").allInnerTexts();
const map = await A.evaluate(() => [...document.querySelectorAll(".card select")].map((s) => (s.closest("div")?.querySelector("label")?.innerText || "?") + " = " + (s.value || "—")));
console.log("MAPA\n" + map.join("\n"));
console.log("CHIPS", (await A.locator(".card", { hasText: "Prévia:" }).locator(".chip").allInnerTexts()).join(" | "));
const rows = await A.locator("table.t tbody tr").evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll("td")].slice(0, 3).map((td) => td.innerText.replace(/\n/g, " / ")).join(" || ")));
console.log("LINHAS\n" + rows.join("\n"));
await A.getByRole("button", { name: /^Importar \d+ crianças/ }).click(); await A.getByText("Importação concluída").waitFor({ timeout: 20000 });
console.log(await A.getByText("Importação concluída").innerText());
} catch (e) { console.log("FALHA", e.message.split("\n")[0]); await A.screenshot({ path: "/tmp/shots2/e4-falha.png", fullPage: true }); }
await b.close();
