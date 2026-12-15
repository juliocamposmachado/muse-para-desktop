// POST /api/download  { "email": "assinante@exemplo.com", "arquivo": "deb"|"fonte"|"manual" }
// Re-verifica a assinatura no Mercado Pago a cada download.
// Sem assinatura ativa (ou verificação indisponível), nenhum arquivo é entregue.

const { verificarAssinante, permitido, ipDaRequisicao, lerCorpoJson, aplicarCors } = require("./_verificar");
const PACOTE = require("./_pacote");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (aplicarCors(req, res)) return;
  if (req.method !== "POST") {
    return res.status(405).json({ erro: "metodo" });
  }
  if (!permitido(ipDaRequisicao(req), 30)) {
    return res.status(429).json({ erro: "limite" });
  }

  let corpo;
  try {
    corpo = await lerCorpoJson(req);
  } catch {
    return res.status(400).json({ erro: "email" });
  }

  const arquivo = PACOTE[corpo && corpo.arquivo];
  if (!arquivo) {
    return res.status(400).json({ erro: "arquivo" });
  }

  const resultado = await verificarAssinante(corpo.email);
  if (!resultado.ok) {
    const status = resultado.erro === "email" ? 400 : 503;
    return res.status(status).json({ erro: resultado.erro });
  }
  if (!resultado.assinante) {
    return res.status(403).json({ erro: "sem-assinatura" });
  }

  const bytes = Buffer.from(arquivo.base64, "base64");
  res.setHeader("Content-Type", arquivo.tipo);
  res.setHeader("Content-Disposition", `attachment; filename="${arquivo.nome}"`);
  res.setHeader("Content-Length", String(bytes.length));
  return res.status(200).end(bytes);
};
