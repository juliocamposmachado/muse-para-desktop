// Download protegido: o pacote nao fica mais neste repositorio publico.
// Assinantes baixam pelo site oficial apos verificacao de assinatura:
// https://muse-para-desktop-seven.vercel.app/
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(410).json({ erro: "download-no-site-oficial", site: "https://muse-para-desktop-seven.vercel.app/" });
};
