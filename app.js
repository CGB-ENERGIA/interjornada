// Prazo (em dias) para apagar os registros do aparelho.
const DIAS_GUARDA = 60;

const $ = (id) => document.getElementById(id);
const fmt = (d) => new Date(d).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const hora = (d) => new Date(d).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dia = (d) => new Date(d).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
const descRepouso = ['Nenhum (11h)', 'Um (24h + 11h)', 'Dois (48h + 11h)'];
const normalizar = (c) => c.trim().toUpperCase().replace(/^0+(?=.)/, '');

const imagem = (src) => Object.assign(new Image(), { src });
const logoBranca = imagem('icons/logo-branca.png');
const logoCor = imagem('icons/logo-cor.png');

let foto = null;       // { tela, tiradaEm, local }
let salvo = null;      // registro já salvo que está na tela
let confirmado = false; // nome veio da lista oficial
let stream = null;
let lado = 'user';
let paradaEditada = false; // enquanto não mexer, a parada acompanha o relógio
let posicao = null;

// ---------- identificação ----------
let espera, consulta = 0;

function situacao(texto, tipo = '') {
  $('situacao').textContent = texto;
  $('situacao').className = `nota ${tipo}`;
}

// abre os campos de chapa e nome; confirmado = veio da lista (não pode ser editado)
function identificar(chapa, nome, ok) {
  confirmado = ok;
  $('chapa').value = chapa;
  $('nome').value = nome;
  $('chapa').readOnly = $('nome').readOnly = ok;
  $('identificado').hidden = false;
  $('opcoes').hidden = true;
  atualizar();
}

function esconderIdentificacao() {
  confirmado = false;
  $('chapa').value = $('nome').value = '';
  $('identificado').hidden = $('opcoes').hidden = true;
  atualizar();
}

const guardado = () => JSON.parse(localStorage.getItem('colaborador') || 'null');
const guardar = (chapa, nome, ok) => localStorage.setItem('colaborador', JSON.stringify({ chapa, nome, confirmado: ok }));

function escolher({ chapa, nome }) {
  guardar(chapa, nome, true);
  identificar(chapa, nome, true);
  situacao('Identificado na lista da CGB.', 'ok');
}

// não achou ou está sem conexão: a pessoa preenche os dois campos
function preencherNaMao(texto, aviso) {
  const numero = /^\d+$/.test(texto);
  identificar(numero ? texto : '', numero ? '' : texto, false);
  situacao(aviso, 'alerta');
}

async function consultar(q) {
  const r = await fetch(`api/colaborador?q=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error();
  return r.json();
}

async function buscar() {
  const q = $('busca').value.trim();
  const minha = ++consulta;
  if (!/^\d+$/.test(q) && q.length < 3) return situacao('Digite ao menos 3 letras do nome, ou a chapa completa.');
  situacao('Buscando na lista…');
  try {
    const { itens, mais } = await consultar(q);
    if (minha !== consulta || salvo) return;
    if (!itens.length) return preencherNaMao(q, 'Não encontrado na lista. Confira o que digitou ou preencha chapa e nome abaixo.');
    if (itens.length === 1) return escolher(itens[0]);
    $('opcoes').replaceChildren(...itens.map((c) => {
      const botao = Object.assign(document.createElement('button'), { type: 'button', className: 'secundario', textContent: `${c.nome} · ${c.chapa}` });
      botao.onclick = () => { $('busca').value = c.nome; escolher(c); };
      const li = document.createElement('li');
      li.append(botao);
      return li;
    }));
    $('opcoes').hidden = false;
    situacao(mais ? 'Há mais resultados. Digite o sobrenome, ou toque no seu nome.' : 'Toque no seu nome.');
  } catch {
    if (minha !== consulta || salvo) return;
    preencherNaMao(q, 'Sem conexão com a lista. Preencha chapa e nome abaixo.');
  }
}

// ao abrir o app: mostra quem usou por último e confere na lista
async function revalidar() {
  const eu = guardado();
  if (!eu) return;
  const minha = ++consulta;
  $('busca').value = eu.chapa;
  identificar(eu.chapa, eu.nome, eu.confirmado);
  situacao('');
  try {
    const { itens } = await consultar(eu.chapa);
    if (minha !== consulta || salvo) return;
    if (itens.length) return escolher(itens[0]);
    if (eu.confirmado) { localStorage.removeItem('colaborador'); preencherNaMao(eu.chapa, 'Sua chapa não está mais na lista. Confira com o seu supervisor.'); }
  } catch {
    if (minha === consulta && eu.confirmado) situacao('Sem conexão: usando a identificação já confirmada neste aparelho.', 'ok');
  }
}

// ---------- cálculo ----------
const horaValida = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

// data local de hoje no formato AAAA-MM-DD
function diaISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function calcular() {
  const data = $('data').value;
  const marcado = document.querySelector('[name=repouso]:checked');
  if (!data || !horaValida($('parada').value) || !marcado) return null;
  const parada = new Date(`${data}T${$('parada').value}`);
  if (isNaN(parada) || parada > Date.now()) return null; // só agora ou antes
  const repouso = Number(marcado.value);
  const horas = 11 + 24 * repouso;
  return { parada: parada.getTime(), repouso, horas, retorno: parada.getTime() + horas * 3600000 };
}

function atualizar() {
  const invalida = [...document.querySelectorAll('.hora')].some((c) => c.value.length === 5 && !horaValida(c.value));
  const data = $('data').value;
  const futura = data && horaValida($('parada').value) && new Date(`${data}T${$('parada').value}`) > Date.now();
  $('erroHora').textContent = invalida ? 'Hora inválida. Use de 00:00 a 23:59.'
    : futura ? 'A parada não pode ser no futuro. Informe a hora atual ou uma anterior.' : '';
  const c = calcular();
  $('retornoHora').textContent = c ? hora(c.retorno) : '--:--';
  $('retornoDia').textContent = c ? dia(c.retorno) : 'Informe a parada e o repouso';
  $('detalhe').textContent = c ? `${c.horas}h após a parada` : '';
  const falta = [
    !($('chapa').value.trim() && $('nome').value.trim()) && 'identificação',
    !(horaValida($('turno').value) && horaValida($('turnoFim').value)) && 'turno padrão',
    !c && 'parada e repouso',
    !foto && 'foto',
  ].filter(Boolean);
  $('salvar').disabled = falta.length > 0 || !!salvo;
  $('falta').textContent = salvo || !falta.length ? '' : `Falta: ${falta.join(', ')}.`;
}

// ---------- banco local ----------
const banco = new Promise((ok, erro) => {
  const req = indexedDB.open('interjornada', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('registros', { keyPath: 'id' });
  req.onsuccess = () => ok(req.result);
  req.onerror = () => erro(req.error);
});

async function operar(modo, acao) {
  const db = await banco;
  return new Promise((ok, erro) => {
    const tx = db.transaction('registros', modo);
    const req = acao(tx.objectStore('registros'));
    tx.oncomplete = () => ok(req.result);
    tx.onerror = tx.onabort = () => erro(tx.error);
  });
}

// todos os dados do registro, montados só quando a pessoa abre
function detalhes(r) {
  const bloco = document.createElement('details');
  bloco.append(Object.assign(document.createElement('summary'), { textContent: 'Ver registro completo' }));
  bloco.addEventListener('toggle', () => {
    if (!bloco.open || bloco.querySelector('dl')) return;
    const dados = document.createElement('dl');
    for (const [rotulo, valor] of [
      ['Colaborador', r.nome],
      ['Chapa', r.confirmado ? r.chapa : `${r.chapa} (não confirmada na lista)`],
      ['Turno padrão', r.turno ? `${r.turno} às ${r.turnoFim || '—'}` : '—'],
      ['Parada', fmt(r.parada)],
      ['Repousos', descRepouso[r.repouso]],
      ['Retorno a partir de', `${hora(r.retorno)} de ${dia(r.retorno)}`],
      ['Foto registrada em', fmt(r.tiradaEm)],
      ['Localização', textoLocal(r.local)],
    ]) {
      dados.append(
        Object.assign(document.createElement('dt'), { textContent: rotulo }),
        Object.assign(document.createElement('dd'), { textContent: valor }),
      );
    }
    bloco.append(dados);
    if (r.relatorio) bloco.append(Object.assign(document.createElement('img'), { src: URL.createObjectURL(r.relatorio), alt: 'Relatório com a foto do registro' }));
  });
  return bloco;
}

async function listar() {
  const limite = Date.now() - DIAS_GUARDA * 86400000;
  const todos = await operar('readonly', (s) => s.getAll());
  for (const r of todos.filter((r) => r.id < limite)) await operar('readwrite', (s) => s.delete(r.id));
  const validos = todos.filter((r) => r.id >= limite).reverse();

  $('lista').replaceChildren(...validos.map((r) => {
    const li = document.createElement('li');
    const titulo = document.createElement('strong');
    titulo.textContent = `Retorno ${fmt(r.retorno)}`;
    const texto = document.createElement('span');
    texto.textContent = `Parada ${fmt(r.parada)}`;
    const linha = document.createElement('div');
    linha.className = 'linha';
    const enviar = document.createElement('button');
    enviar.className = 'whats';
    enviar.textContent = 'Enviar';
    enviar.onclick = () => compartilhar(r);
    const apagar = document.createElement('button');
    apagar.className = 'secundario';
    apagar.textContent = 'Apagar';
    apagar.onclick = async () => {
      if (!confirm('Apagar este registro?')) return;
      await operar('readwrite', (s) => s.delete(r.id));
      if (salvo?.id === r.id) limpar();
      listar();
    };
    linha.append(enviar, apagar);
    li.append(titulo, texto, detalhes(r), linha);
    return li;
  }));
  $('vazio').hidden = validos.length > 0;
}

// ---------- câmera (sem opção de galeria) ----------
function pararCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  $('video').hidden = $('controles').hidden = true;
  $('abrir').hidden = !!salvo;
}

function buscarPosicao() {
  posicao = new Promise((ok) => {
    if (!navigator.geolocation) return ok(null);
    navigator.geolocation.getCurrentPosition(
      (p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude, precisao: Math.round(p.coords.accuracy) }),
      () => ok(null),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  });
}

async function abrirCamera() {
  pararCamera();
  $('erroCamera').textContent = '';
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: lado, width: { ideal: 1280 } }, audio: false });
    $('video').srcObject = stream;
    await $('video').play();
  } catch {
    pararCamera();
    $('erroCamera').textContent = 'A câmera não abriu. Libere a permissão de câmera nas configurações do navegador e tente de novo.';
    return;
  }
  $('video').hidden = $('controles').hidden = false;
  $('abrir').hidden = $('previa').hidden = true;
  buscarPosicao();
}

const textoLocal = (l) => (l ? `${l.lat.toFixed(6)}, ${l.lon.toFixed(6)} (±${l.precisao} m)` : 'Localização não disponível');

async function capturar() {
  const v = $('video');
  if (!v.videoWidth) return;
  $('capturar').disabled = true;
  $('capturar').textContent = 'Registrando…';
  const tela = document.createElement('canvas');
  tela.width = v.videoWidth;
  tela.height = v.videoHeight;
  const ctx = tela.getContext('2d');
  ctx.drawImage(v, 0, 0);
  const tiradaEm = Date.now();
  v.pause();
  const local = await posicao;

  const linhas = [`${$('chapa').value.trim()} ${$('nome').value}`.trim(), new Date(tiradaEm).toLocaleString('pt-BR'), textoLocal(local)].filter(Boolean);
  const fonte = Math.round(Math.min(tela.width, tela.height) / 22);
  const alto = fonte * 1.35 * linhas.length + fonte;
  ctx.fillStyle = 'rgba(74,11,22,.75)';
  ctx.fillRect(0, tela.height - alto, tela.width, alto);
  ctx.fillStyle = '#fff';
  ctx.font = `600 ${fonte}px system-ui, sans-serif`;
  ctx.textBaseline = 'top';
  linhas.forEach((t, i) => ctx.fillText(t, fonte / 2, tela.height - alto + fonte / 2 + i * fonte * 1.35, tela.width - fonte));

  foto = { tela, tiradaEm, local };
  pararCamera();
  $('previa').src = tela.toDataURL('image/jpeg', 0.85);
  $('previa').hidden = false;
  $('abrir').textContent = 'Tirar outra foto';
  $('capturar').disabled = false;
  $('capturar').textContent = 'Tirar foto';
  atualizar();
}

// ---------- relatório (imagem única com dados, foto e marca d'água) ----------
function marcaDagua(ctx, logo, x, y, w, h, largura, alfa) {
  if (!logo.naturalWidth) return;
  const altura = largura * logo.naturalHeight / logo.naturalWidth;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate(-Math.PI / 7);
  ctx.globalAlpha = alfa;
  const raio = Math.hypot(w, h) / 2;
  for (let j = -raio, n = 0; j < raio; j += altura * 2.2, n++) {
    for (let i = -raio - (n % 2) * largura * 0.7; i < raio; i += largura * 1.4) ctx.drawImage(logo, i, j, largura, altura);
  }
  ctx.restore();
}

async function montarRelatorio(r, imagemFoto) {
  await Promise.all([logoBranca.decode(), logoCor.decode()]).catch(() => {});
  const L = 1080, M = 56;
  const escala = Math.min((L - 2 * M) / imagemFoto.width, 1200 / imagemFoto.height);
  const fw = imagemFoto.width * escala, fh = imagemFoto.height * escala;
  const tela = document.createElement('canvas');
  tela.width = L;
  tela.height = Math.round(1095 + fh);
  const ctx = tela.getContext('2d');
  const escrever = (t, x, y, tam, peso = 400, cor = '#2b2a2a') => {
    ctx.fillStyle = cor;
    ctx.font = `${peso} ${tam}px system-ui, sans-serif`;
    ctx.fillText(t, x, y, L - x - M);
  };

  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, L, tela.height);
  marcaDagua(ctx, logoCor, 0, 0, L, tela.height, 220, 0.18);

  ctx.fillStyle = '#711424';
  ctx.fillRect(0, 0, L, 160);
  if (logoBranca.naturalWidth) ctx.drawImage(logoBranca, M, 40, 80 * logoBranca.naturalWidth / logoBranca.naturalHeight, 80);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.font = '600 36px system-ui, sans-serif';
  ctx.fillText('Registro de interjornada', L - M, 94);
  ctx.textAlign = 'left';

  escrever(r.nome, M, 240, 48, 700);
  escrever(`Chapa ${r.chapa}${r.confirmado ? '' : ' · nome digitado, não confirmado na lista'}`, M, 290, 30, 400, '#5d5a5b');
  escrever('Parou em', M, 370, 30, 400, '#5d5a5b');
  escrever(fmt(r.parada), 330, 370, 34, 600);
  escrever('Repousos', M, 425, 30, 400, '#5d5a5b');
  escrever(descRepouso[r.repouso], 330, 425, 34, 600);

  escrever('Turno padrão', M, 480, 30, 400, '#5d5a5b');
  escrever(`${r.turno} às ${r.turnoFim}`, 330, 480, 34, 600);

  ctx.fillStyle = '#711424';
  ctx.fillRect(M, 520, L - 2 * M, 350);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '400 34px system-ui, sans-serif';
  ctx.fillText('Retorno a partir de', L / 2, 580);
  ctx.font = '800 170px system-ui, sans-serif';
  ctx.fillText(hora(r.retorno), L / 2, 755);
  ctx.font = '600 44px system-ui, sans-serif';
  ctx.fillText(dia(r.retorno), L / 2, 830);
  ctx.textAlign = 'left';
  marcaDagua(ctx, logoBranca, M, 520, L - 2 * M, 350, 160, 0.3); // por cima do horário

  ctx.drawImage(imagemFoto, (L - fw) / 2, 910, fw, fh);
  marcaDagua(ctx, logoBranca, (L - fw) / 2, 910, fw, fh, 200, 0.16);

  const base = 910 + fh;
  escrever(`Foto registrada em ${new Date(r.tiradaEm).toLocaleString('pt-BR')}`, M, base + 60, 30, 600);
  escrever(textoLocal(r.local), M, base + 105, 28, 400, '#5d5a5b');
  escrever(`CGB · gerado no aparelho do colaborador`, M, base + 150, 24, 400, '#5d5a5b');

  return new Promise((ok) => tela.toBlob(ok, 'image/jpeg', 0.85));
}

// ---------- salvar / compartilhar ----------
function resumo(r) {
  return [
    '*CGB · Registro de interjornada*',
    `Colaborador: ${r.chapa} - ${r.nome}`,
    `Turno padrão: ${r.turno} às ${r.turnoFim}`,
    `Parada: ${fmt(r.parada)}`,
    `Repousos: ${descRepouso[r.repouso]}`,
    `*Retorno a partir de: ${hora(r.retorno)} de ${dia(r.retorno)}*`,
    r.local ? `Local: https://maps.google.com/?q=${r.local.lat},${r.local.lon}` : 'Local: não disponível',
  ].join('\n');
}

async function compartilhar(r) {
  const arquivo = new File([r.relatorio], `interjornada-${r.chapa}-${r.id}.jpg`, { type: 'image/jpeg' });
  if (navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], text: resumo(r) });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  // Sem compartilhamento de arquivo: baixa o relatório para anexar na conversa.
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(arquivo), download: arquivo.name });
  link.click();
  alert('O relatório foi baixado. Anexe essa imagem na conversa do WhatsApp.');
  location.href = `https://wa.me/?text=${encodeURIComponent(resumo(r))}`;
}

async function salvar() {
  const c = calcular();
  if (!c || !foto) return;
  $('salvar').disabled = true;
  $('salvar').textContent = 'Gerando relatório…';
  const registro = { id: Date.now(), chapa: normalizar($('chapa').value), nome: $('nome').value.trim(), confirmado, turno: $('turno').value, turnoFim: $('turnoFim').value, ...c, tiradaEm: foto.tiradaEm, local: foto.local };
  try {
    registro.relatorio = await montarRelatorio(registro, foto.tela);
    await operar('readwrite', (s) => s.add(registro));
  } catch {
    $('salvar').textContent = 'Salvar e gerar relatório';
    atualizar();
    $('falta').textContent = 'Não foi possível salvar. Verifique o espaço livre no aparelho e tente de novo.';
    return;
  }
  salvo = registro;
  guardar(registro.chapa, registro.nome, confirmado);
  localStorage.setItem('turno', registro.turno);
  localStorage.setItem('turnoFim', registro.turnoFim);
  navigator.storage?.persist?.();
  $('previa').src = URL.createObjectURL(registro.relatorio);
  $('salvar').textContent = 'Salvar e gerar relatório';
  travar(true);
  atualizar();
  listar();
  $('whats').scrollIntoView({ block: 'center' });
}

function travar(sim) {
  document.querySelectorAll('#busca, #chapa, #nome, #turno, #turnoFim, #parada, #data, #agora, [name=repouso]').forEach((e) => (e.disabled = sim));
  $('abrir').hidden = $('salvar').hidden = sim;
  $('whats').hidden = $('novo').hidden = !sim;
}

function marcarAgora() {
  const d = new Date();
  $('data').value = $('data').max = diaISO();
  $('parada').value = d.toTimeString().slice(0, 5);
}

function limpar() {
  foto = salvo = null;
  travar(false);
  pararCamera();
  $('previa').hidden = true;
  $('abrir').textContent = 'Abrir câmera';
  $('turno').value = localStorage.getItem('turno') || '';
  $('turnoFim').value = localStorage.getItem('turnoFim') || '';
  document.querySelectorAll('[name=repouso]').forEach((e) => (e.checked = false));
  paradaEditada = false;
  marcarAgora();
  atualizar();
  revalidar();
}

// ---------- início ----------
$('prazo').textContent = DIAS_GUARDA;
document.querySelectorAll('.hora').forEach((campo) => {
  campo.addEventListener('input', () => {
    const n = campo.value.replace(/\D/g, '').slice(0, 4);
    campo.value = n.length > 2 ? `${n.slice(0, -2)}:${n.slice(-2)}` : n;
  });
  // "7" ou "17" viram 07:00 ou 17:00 ao sair do campo
  campo.addEventListener('blur', () => {
    if (/^\d{1,2}$/.test(campo.value)) campo.value = `${campo.value.padStart(2, '0')}:00`;
    else if (/^\d:\d\d$/.test(campo.value)) campo.value = `0${campo.value}`;
    atualizar();
  });
  campo.addEventListener('focus', () => campo.select());
});
// no computador o ícone desenhado não abre o calendário sozinho
$('data').onclick = () => { try { $('data').showPicker(); } catch {} };
$('agora').onclick = () => { paradaEditada = false; marcarAgora(); atualizar(); };
document.querySelectorAll('#parada, #data').forEach((e) => e.addEventListener('input', () => { paradaEditada = true; }));
document.querySelector('main').addEventListener('input', atualizar);
$('busca').addEventListener('input', () => {
  consulta++;
  esconderIdentificacao();
  situacao('');
  clearTimeout(espera);
  if ($('busca').value.trim()) espera = setTimeout(buscar, 700);
});
$('abrir').onclick = abrirCamera;
$('virar').onclick = () => { lado = lado === 'user' ? 'environment' : 'user'; abrirCamera(); };
$('capturar').onclick = capturar;
$('salvar').onclick = salvar;
$('whats').onclick = () => compartilhar(salvo);
$('novo').onclick = () => { limpar(); scrollTo(0, 0); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pararCamera();
  else { if (!salvo && !paradaEditada) { marcarAgora(); atualizar(); } listar(); if (!salvo && guardado()) revalidar(); }
});

let pedidoInstalacao;
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  pedidoInstalacao = e;
  $('instalar').hidden = false;
});
$('instalar').onclick = () => { pedidoInstalacao.prompt(); $('instalar').hidden = true; };

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
limpar();
listar();
