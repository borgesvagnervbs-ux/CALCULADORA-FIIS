// Cloud Function do Firebase: GET /api/fii/:ticker
import { onRequest } from "firebase-functions/v2/https";
import { buscarFII } from "./fii.js";

export const api = onRequest(
  { region: "southamerica-east1", cors: true, maxInstances: 3, memory: "256MiB" },
  async (req, res) => {
    const m = req.path.match(/\/fii\/([^/]+)\/?$/i);
    if (!m) return res.status(404).json({ ok: false, error: "Use /api/fii/CODIGO" });
    try {
      const dados = await buscarFII(m[1], { brapiToken: process.env.BRAPI_TOKEN });
      res.set("Cache-Control", "public, max-age=300, s-maxage=900");
      res.json(dados);
    } catch (e) {
      res.status(e.status || 502).json({ ok: false, error: e.message });
    }
  }
);
