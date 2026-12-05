// Servidor opcional (Render ou local): node server.js -> http://localhost:3000
// Usa a mesma lógica da Cloud Function do Firebase.
// Token da brapi (opcional): defina a variável de ambiente BRAPI_TOKEN. Nunca coloque o token no código.
import express from "express";
import cors from "cors";
import { buscarFII } from "./functions/fii.js";

const app = express();
app.use(cors());
app.use(express.static(".", { index: "index.html", dotfiles: "ignore" }));

app.get("/api/fii/:ticker", async (req, res) => {
  try {
    res.json(await buscarFII(req.params.ticker, { brapiToken: process.env.BRAPI_TOKEN }));
  } catch (e) {
    res.status(e.status || 502).json({ ok: false, error: e.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Servidor ativo na porta ${PORT}`));
