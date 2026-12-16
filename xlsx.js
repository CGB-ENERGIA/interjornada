// Lê as colunas CHAPA e NOME da aba ATIVOS de um .xlsx, no próprio navegador (o arquivo não é enviado).
async function abrirZip(dados) {
  const v = new DataView(dados);
  let fim = dados.byteLength - 22;
  while (fim >= 0 && v.getUint32(fim, true) !== 0x06054b50) fim--;
  if (fim < 0) throw new Error('O arquivo não é um .xlsx válido.');
  const arquivos = new Map();
  let p = v.getUint32(fim + 16, true);
  for (let i = v.getUint16(fim + 10, true); i > 0; i--) {
    const metodo = v.getUint16(p + 10, true), tamanho = v.getUint32(p + 20, true);
    const nomeTam = v.getUint16(p + 28, true), local = v.getUint32(p + 42, true);
    const nome = new TextDecoder().decode(new Uint8Array(dados, p + 46, nomeTam));
    const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    arquivos.set(nome, { metodo, bytes: new Uint8Array(dados, inicio, tamanho) });
    p += 46 + nomeTam + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async (nome) => {
    const a = arquivos.get(nome);
    if (!a) return '';
    const fluxo = new Blob([a.bytes]).stream();
    return new Response(a.metodo ? fluxo.pipeThrough(new DecompressionStream('deflate-raw')) : fluxo).text();
  };
}

const limpo = (t) => t.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-f]+);/gi, (_, e) =>
  ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' })[e] ?? String.fromCodePoint(Number(e[1] === 'x' ? `0${e.slice(1)}` : e.slice(1))));
const textos = (xml) => limpo([...xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => m[1]).join(''));
const atributo = (tag, nome) => tag.match(new RegExp(`\\s${nome}="([^"]*)"`))?.[1];

async function lerAtivos(dados, aba = 'ATIVOS') {
  const ler = await abrirZip(dados);
  const planilha = [...(await ler('xl/workbook.xml')).matchAll(/<sheet\s[^>]*>/g)].map((m) => m[0])
    .find((t) => limpo(atributo(t, 'name') || '').trim().toUpperCase() === aba);
  if (!planilha) throw new Error(`A aba ${aba} não foi encontrada.`);
  const ligacao = [...(await ler('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0])
    .find((t) => atributo(t, 'Id') === atributo(planilha, 'r:id'));
  const destino = atributo(ligacao, 'Target');
  const comuns = [...(await ler('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textos(m[1]));
  const xml = await ler(destino.startsWith('/') ? destino.slice(1) : `xl/${destino}`);

  let colunas;
  const lista = [];
  for (const [, linha] of xml.matchAll(/<row\b[^>]*?(?<!\/)>([\s\S]*?)<\/row>/g)) {
    const celulas = {};
    for (const [, atributos, conteudo = ''] of linha.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const coluna = atributos.match(/\sr="([A-Z]+)/)?.[1];
      const tipo = atributo(atributos, 't');
      const valor = conteudo.match(/<v>([^<]*)<\/v>/)?.[1] ?? '';
      celulas[coluna] = (tipo === 's' ? comuns[valor] ?? '' : tipo === 'inlineStr' ? textos(conteudo) : limpo(valor)).trim();
    }
    if (!colunas) {
      const achar = (titulo) => Object.keys(celulas).find((c) => celulas[c].toUpperCase() === titulo);
      if (achar('CHAPA') && achar('NOME')) colunas = [achar('CHAPA'), achar('NOME')];
    } else {
      const chapa = celulas[colunas[0]], nome = celulas[colunas[1]];
      if (chapa && nome) lista.push({ chapa, nome });
    }
  }
  if (!colunas) throw new Error('Não achei as colunas CHAPA e NOME.');
  return lista;
}

if (typeof module !== 'undefined') module.exports = { lerAtivos };
