// Verificação de assinante via API do Mercado Pago (assinaturas / preapproval).
// Docs: GET https://api.mercadopago.com/preapproval/search
// Filtros usados: payer_email, preapproval_plan_id, status=authorized.
// O token vem de process.env.MERCADO_PAGO_ACCESS_TOKEN (nunca do código).

const PLANO_ID = "27711e1c2cc14e03add6cf902140b195"; // Muse para Desktop — Assinatura mensal
const API_BASE = "https://api.mercadopago.com";
const TIMEOUT_MS = 8000;
// Administrador (dono do produto): libera download/instalação sem assinatura,
// para testar. Só este e-mail exato; comparação após trim + minúsculas.
const EMAIL_ADMIN = "juliocamposmachado@gmail.com";

function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || "").trim());
}

// Retorna:
//  { ok: true, assinante: boolean }
//  { ok: false, erro: "config" | "api" | "timeout" | "email" }
async function verificarAssinante(emailBruto) {
  const email = String(emailBruto || "").trim().toLowerCase();
  if (!emailValido(email)) return { ok: false, erro: "email" };
  if (email === EMAIL_ADMIN) return { ok: true, assinante: true, admin: true };

  const token = process.env.MERCADO_PAGO_ACCESS_TOKEN;
  if (!token) return { ok: false, erro: "config" };

  const params = new URLSearchParams({
    payer_email: email,
    preapproval_plan_id: PLANO_ID,
    status: "authorized",
    limit: "20",
  });

  let resp;
  try {
    resp = await fetch(`${API_BASE}/preapproval/search?${params}`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    const timeout = e && (e.name === "TimeoutError" || e.name === "AbortError");
    return { ok: false, erro: timeout ? "timeout" : "api" };
  }

  if (!resp.ok) {
    // 401/403 = token inválido; 5xx = instabilidade. Nunca liberar por engano.
    console.error("mercadopago preapproval/search HTTP", resp.status);
    return { ok: false, erro: "api" };
  }

  let dados;
  try {
    dados = await resp.json();
  } catch {
    return { ok: false, erro: "api" };
  }

  const resultados = Array.isArray(dados.results) ? dados.results : [];
  const ativa = resultados.some((r) => {
    if (!r || r.status !== "authorized") return false;
    if (r.preapproval_plan_id && r.preapproval_plan_id !== PLANO_ID) return false;
    // Semáforo vermelho = cobrança pendente não paga: não libera.
    // Verde/amarelo/branco = em dia ou em retentativa de cobrança já paga antes.
    const semaforo = r.summarized && r.summarized.semaphore;
    if (semaforo === "red") return false;
    return true;
  });

  return { ok: true, assinante: ativa };
}

// Throttle simples por IP (memória da instância) contra abuso/enumeração.
const janelas = new Map();
function permitido(ip, maximo = 12, janelaMs = 60000) {
  const agora = Date.now();
  const chave = String(ip || "desconhecido");
  const lista = (janelas.get(chave) || []).filter((t) => agora - t < janelaMs);
  if (lista.length >= maximo) {
    janelas.set(chave, lista);
    return false;
  }
  lista.push(agora);
  janelas.set(chave, lista);
  return true;
}

function ipDaRequisicao(req) {
  const fwd = req.headers && req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd) return fwd.split(",")[0].trim();
  return (req.socket && req.socket.remoteAddress) || "desconhecido";
}

async function lerCorpoJson(req) {
  if (req.body && typeof req.body === "object") return req.body;
  const partes = [];
  for await (const parte of req) partes.push(parte);
  const texto = Buffer.concat(partes).toString("utf8");
  if (!texto) return {};
  return JSON.parse(texto);
}

// CORS: permite a página estática (GitHub Pages) chamar esta API em outro domínio.
// Só origens conhecidas do próprio projeto; sem credenciais/cookies envolvidos.
const ORIGENS_PERMITIDAS = new Set([
  "https://juliocamposmachado.github.io",
  "https://muse-para-desktop-seven.vercel.app",
  "https://muse-para-desktop-app.vercel.app",
  "https://muse-para-desktop.vercel.app",
]);
function aplicarCors(req, res) {
  const origem = req.headers && req.headers.origin;
  if (origem && ORIGENS_PERMITIDAS.has(origem)) {
    res.setHeader("Access-Control-Allow-Origin", origem);
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Vary", "Origin");
  }
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return true;
  }
  return false;
}

module.exports = { verificarAssinante, emailValido, permitido, ipDaRequisicao, lerCorpoJson, aplicarCors, PLANO_ID };
