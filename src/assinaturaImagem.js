// Tratamento da assinatura enviada (foto ou digitalização):
// separa o traço do papel, pinta de preto, deixa o fundo transparente, recorta e deixa na horizontal.

function carregarImagem(file) {
  return new Promise((ok, erro) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = (e) => { URL.revokeObjectURL(url); erro(e); };
    img.src = url;
  });
}

function mediana(valores) {
  const v = Float32Array.from(valores).sort();
  return v[Math.floor(v.length / 2)];
}

// Gira um canvas em múltiplos de 90° (sentido horário)
export function girarCanvas(src, graus) {
  const g = ((graus % 360) + 360) % 360;
  if (!g) return src;
  const c = document.createElement("canvas");
  c.width = g === 180 ? src.width : src.height;
  c.height = g === 180 ? src.height : src.width;
  const ctx = c.getContext("2d");
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((g * Math.PI) / 180);
  ctx.drawImage(src, -src.width / 2, -src.height / 2);
  return c;
}

// Retorna um canvas com o traço preto em fundo transparente, já recortado e na horizontal
export async function tratarAssinatura(file) {
  const img = await carregarImagem(file);
  const escala = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * escala), h = Math.round(img.naturalHeight * escala);
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const dados = ctx.getImageData(0, 0, w, h);
  const px = dados.data;

  // Já é transparente (um PNG tratado)? Só pinta de preto e recorta.
  let temTransparencia = false;
  for (let i = 3; i < px.length; i += 4 * 97) if (px[i] < 250) { temTransparencia = true; break; }

  // Cor do papel: mediana da luminância
  const lum = new Float32Array(w * h), sat = new Float32Array(w * h);
  const amostra = [];
  for (let p = 0, i = 0; p < w * h; p++, i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    lum[p] = 0.299 * r + 0.587 * g + 0.114 * b;
    sat[p] = Math.max(r, g, b) - Math.min(r, g, b);
    if (p % 13 === 0) amostra.push(lum[p]);
  }
  const papel = mediana(amostra);
  const papelSat = mediana(Array.from(sat).filter((_, i) => i % 13 === 0));

  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let p = 0, i = 0; p < w * h; p++, i += 4) {
    let a;
    if (temTransparencia) a = px[i + 3] / 255;
    else {
      // Traço = mais escuro que o papel ou bem mais colorido (caneta vermelha/azul)
      const s = Math.max(papel - lum[p], (sat[p] - papelSat) * 0.9);
      a = Math.min(1, Math.max(0, (s - 22) / 38));
    }
    px[i] = 0; px[i + 1] = 0; px[i + 2] = 0; px[i + 3] = Math.round(a * 255);
    if (a > 0.5) {
      const x = p % w, y = (p / w) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) throw new Error("sem-traco");
  ctx.putImageData(dados, 0, 0);

  const m = 12;
  x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(h - 1, y1 + m);
  const rec = document.createElement("canvas");
  rec.width = x1 - x0 + 1; rec.height = y1 - y0 + 1;
  rec.getContext("2d").drawImage(c, x0, y0, rec.width, rec.height, 0, 0, rec.width, rec.height);

  // Assinatura "em pé" (mais alta que larga): gira para a horizontal. Os botões de girar corrigem o sentido.
  return rec.height > rec.width * 1.15 ? girarCanvas(rec, -90) : rec;
}

// Converte o canvas final em PNG de até 700 px de largura
export function canvasParaPng(canvas) {
  const escala = Math.min(1, 700 / canvas.width);
  const c = document.createElement("canvas");
  c.width = Math.round(canvas.width * escala); c.height = Math.round(canvas.height * escala);
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}
