// POST /api/verificar-assinante  { "email": "assinante@exemplo.com" }
// Respostas:
//  200 { assinante: true|false }
//  400 { erro: "email" }        e-mail inválido
//  429 { erro: "limite" }       muitas tentativas
//  503 { erro: "config"|"api"|"timeout" }  verificação indisponível (nunca libera)

const { verificarAssinante, permitido, ipDaRequisicao, lerCorpoJson, aplicarCors } = require("./_verificar");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (aplicarCors(req, res)) return;
  if (req.method !== "POST") {
    return res.status(405).json({ erro: "metodo" });
  }
  if (!permitido(ipDaRequisicao(req))) {
    return res.status(429).json({ erro: "limite" });
  }

  let corpo;
  try {
    corpo = await lerCorpoJson(req);
  } catch {
    return res.status(400).json({ erro: "email" });
  }

  const resultado = await verificarAssinante(corpo && corpo.email);
  if (!resultado.ok) {
    const status = resultado.erro === "email" ? 400 : 503;
    return res.status(status).json({ erro: resultado.erro });
  }
  return res.status(200).json({ assinante: resultado.assinante, admin: !!resultado.admin });
};
