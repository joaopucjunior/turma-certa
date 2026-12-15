import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const A = await (await b.newContext({ viewport: { width: 420, height: 900 }, serviceWorkers: "block" })).newPage();
A.on("dialog", (d) => d.accept());
try {
await A.goto("http://localhost:5173/?emu=1");
await A.getByText("Criar conta (convite)").click();
await A.locator('input[type=email]').fill("admin@teste.com"); await A.locator('input[type=password]').fill("senha123");
await A.getByRole("button", { name: "Criar conta" }).click();
await A.getByText("Configurar a edição").waitFor({ timeout: 15000 }); await A.waitForTimeout(1500);
await A.getByRole("button", { name: "Salvar edição" }).click();
await A.getByText("Agora ·").waitFor({ timeout: 20000 });
await A.evaluate(async () => { const { db, doc, setDoc } = window.__tc; await setDoc(doc(db, "edicoes/sd-dez-2026"), { turmas: [{ id: "t35", nome: "3–5 · Vaga-lumes", faixa: "3 a 5 anos", cor: "#06B1CE" }, { id: "t67", nome: "6–7 · Cometas", faixa: "6 e 7 anos", cor: "#C8578E" }, { id: "t89", nome: "8–9", faixa: "8 e 9 anos", cor: "#F5853F" }, { id: "t1012", nome: "10–12", faixa: "10 a 12 anos", cor: "#1B8A6B" }] }, { merge: true }); });
// importa com turmas antigas (como o João fez)
await A.getByRole("button", { name: /Mais/ }).click(); await A.getByText("Importar inscrições").click();
await A.locator('input[type=file]').setInputFiles("/tmp/in/orders.xlsx");
await A.getByRole("button", { name: /^Importar \d+ crianças/ }).click(); await A.getByText("Importação concluída").waitFor({ timeout: 20000 });
await A.getByText("Turmas antigas (4 grupos).").waitFor({ timeout: 10000 }); console.log("banner ok");
await A.getByRole("button", { name: "Trocar as turmas agora" }).click();
await A.getByRole("button", { name: /Usar 3–4/ }).click();
await A.getByRole("button", { name: "Salvar edição" }).click(); await A.waitForTimeout(2000);
console.log("banner depois:", await A.getByText("Turmas antigas (4 grupos).").count());
await A.getByRole("button", { name: /Mais/ }).click(); await A.getByText("Importar inscrições").click();
await A.locator('input[type=file]').setInputFiles("/tmp/in/orders.xlsx");
await A.getByText(/Prévia:/).waitFor();
console.log((await A.locator(".card", { hasText: "Prévia:" }).locator(".chip").allInnerTexts()).slice(0, 4).join(" | "));
await A.getByRole("button", { name: /^Importar \d+ crianças/ }).click(); await A.getByText("Importação concluída").waitFor({ timeout: 20000 });
console.log(await A.getByText("Importação concluída").innerText());
await A.getByRole("button", { name: /Mais/ }).click(); console.log(await A.getByText(/versão/).innerText());
} catch (e) { console.log("FALHA", e.message.split("\n")[0]); await A.screenshot({ path: "/tmp/shots2/e3-falha.png", fullPage: true }); }
await b.close();
