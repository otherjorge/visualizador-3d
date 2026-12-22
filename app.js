// Página do HTML 3D (era Visualizador 3D): lista dos modelos publicados, conversão no aparelho e publicação no GitHub Pages.
import { formato, ler, lerHtml, bloco, padrao, montarHtml, textoHtml, manterInterface, SO_NO_PC } from './conversor.js';

const $ = s => document.querySelector(s), fmtN = n => n.toLocaleString('pt-BR'), MB = b => (b / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// dono e repositório saem do endereço (dono.github.io/repositorio); fora do GitHub (teste local) usa o padrão
const REPO = (() => { const h = location.hostname.match(/^([^.]+)\.github\.io$/i), p = location.pathname.split('/').filter(Boolean)[0];
  return h && p ? { owner: h[1], repo: p } : { owner: 'otherjorge', repo: 'visualizador-3d' } })();
const SITE = new URL('.', location.href).href;
// no PC (ABRIR_HTML3D.cmd) a página roda no servidor local do app: modelos do disco e publicação pelo login do gh, sem chave
const LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? await fetch('api/ola', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null) : null;
// link e QR sempre do endereço público (é o que abre no celular)
const PUBLICO = LOCAL ? LOCAL.publico : /\.github\.io$/i.test(location.hostname) ? SITE : 'https://' + REPO.owner + '.github.io/' + REPO.repo + '/';
const TOKEN_KEY = 'vis3d_token';
let SEMCLONE = false;   /* PC sem o clone do site (outro computador, sem o login do gh): lista e modelos vêm do site no ar */
async function api(path, opt = {}) {
  const r = await fetch(path, { ...opt, headers: { 'X-Vis3d': '1', ...(opt.headers || {}) } }), t = await r.text();
  let d = null; try { d = t ? JSON.parse(t) : null } catch (e) { }
  if (!r.ok) throw Error((d && d.erro) || t.slice(0, 300) || 'HTTP ' + r.status);
  return d;
}
if (LOCAL) {
  $('#rodape').hidden = false; $('#rodape').textContent = 'HTML 3D v' + LOCAL.versao + ' · servidor deste PC';
  setInterval(() => api('api/ping', { method: 'POST' }).catch(() => { }), 30000);
  addEventListener('pagehide', e => navigator.sendBeacon('api/tchau', JSON.stringify({ motivo: 'pagehide', persisted: e.persisted, vis: document.visibilityState })));
}
// no PC as bibliotecas de conversão ficam guardadas logo ao abrir: se o servidor fechar, a conversão segue
const LIBS = ['lib/three/build/three.module.js', 'lib/occt/occt-import-js.js', 'lib/occt/occt-import-js.wasm', 'lib/web-ifc/web-ifc-api.js', 'lib/web-ifc/web-ifc.wasm', 'lib/fflate/browser.js'];
const store = { get(k) { try { return localStorage.getItem(k) } catch (e) { return null } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch (e) { } } };

// ---------- offline (service worker) ----------
let sw = null;
const pendentes = new Map();
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(r => { sw = r.active; renderLista();
    if (LOCAL) caches.open('vis3d-lib-v1').then(c => Promise.all(LIBS.map(async u => { const k = new URL(u, SITE).href; if (!(await c.match(k))) { const x = await fetch(k); if (x.ok) await c.put(k, x) } }))).catch(() => { }) }).catch(() => { });
  navigator.serviceWorker.addEventListener('message', e => { const d = e.data || {}, url = d.guardado || d.apagado || d.falhou; const f = pendentes.get(url); if (f) { pendentes.delete(url); f(d) } });
}
const pedir = msg => new Promise(res => { const url = msg.guardar || msg.apagar; pendentes.set(url, res); (navigator.serviceWorker.controller || sw).postMessage(msg); setTimeout(() => pendentes.has(url) && (pendentes.delete(url), res({ falhou: url, erro: 'tempo esgotado' })), 300000) });
const emCache = async url => { try { return !!(await caches.match(url)) } catch (e) { return false } };
const net = () => { const n = $('#net'); n.textContent = navigator.onLine ? 'ONLINE' : 'SEM INTERNET · MODO OFFLINE'; n.classList.toggle('off', !navigator.onLine) };
addEventListener('online', net); addEventListener('offline', net); net();

// ---------- lista ----------
let modelos = [];
async function carregarLista() {
  try { if (LOCAL) { const l = await api('api/lista'); SEMCLONE = l === null; modelos = SEMCLONE ? await (await fetch(PUBLICO + 'models.json?t=' + Date.now(), { cache: 'no-store' })).json() : l } else { const r = await fetch('models.json?t=' + Date.now(), { cache: 'no-store' }); modelos = r.ok ? await r.json() : [] } }
  catch (e) { try { const r = await caches.match(new URL('models.json', SITE).href); modelos = r ? await r.json() : [] } catch (e2) { modelos = [] } }
  renderDestaque(); renderLista();
}
/* capa (tela principal): canteiro de Mapele. Publicado no site = usa os dados da lista e mostra "Copiar link"; ainda não publicado = o app serve o HTML da pasta de trabalho deste PC (api/ola.canteiro) e o link público fica escondido */
const DESTAQUE = 'canteiro-mapele-3d';   /* slug do modelo publicado no site (m/canteiro-mapele-3d.html); sem ele na lista, cai na rota local m/canteiro-mapele.html */
async function renderDestaque() {
  const m = modelos.find(x => x.slug === DESTAQUE), a = $('#heroabrir'), mt = $('#herometa'), ch = $('#herochips'), lk = $('#herolink');
  if (!a) return;
  const rel = m ? m.arquivo : 'm/canteiro-mapele.html';
  a.href = new URL(rel, SEMCLONE ? PUBLICO : SITE).href; a.target = '_blank'; a.rel = 'noopener'   /* sempre em outra aba, para o app continuar aberto */
  if (m) {
    const d = m.disciplinas || [];
    if (d.length) ch.innerHTML = d.map(x => `<span>${esc(String(x.label).replace(/^\d+\s*-\s*/, ''))} <b>${fmtN(x.n || 0)}</b></span>`).join('');
    mt.textContent = (m.pecas > 1 ? fmtN(m.pecas) + ' peças · ' : '') + MB(m.bytes || 0).trim() + (m.dataTexto ? ' · ' + m.dataTexto : '');
    /* versão e data REAIS do que está no site (a lista guarda data e tamanho do 1º envio e fica velha quando a sala do canteiro troca o HTML) */
    if (LOCAL) { api('api/ola').then(o => { const cs = o && o.canteiro_site; if (!cs) return
      const dt = cs.quando ? new Date(cs.quando) : null, vs = cs.v ? parseInt(cs.v, 10) : 0, loc = o.canteiro
      let t = (cs.v ? 'v' + cs.v + ' · ' : '') + (m.pecas > 1 ? fmtN(m.pecas) + ' peças · ' : '') + MB(cs.bytes || m.bytes || 0).trim() + (dt ? ' · publicado em ' + dt.toLocaleDateString('pt-BR') + ' ' + dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '')
      if (loc && vs && loc.v > vs) t += ' · neste PC já há a v' + loc.v + ', ainda não publicada'
      mt.textContent = t }).catch(() => { }) }
    lk.hidden = false;
    lk.onclick = async () => { const u = new URL(rel, PUBLICO).href; try { await navigator.clipboard.writeText(u); lk.textContent = 'Link copiado ✓' } catch (e) { prompt('Link do canteiro de Mapele:', u) } setTimeout(() => lk.textContent = 'Copiar link', 2200) };
    return
  }
  lk.hidden = true; mt.textContent = ''
  if (LOCAL) { try { const o = await api('api/ola'), c = o && o.canteiro; if (c) { const dt = new Date(c.mtime * 1000); mt.textContent = 'v' + c.v + ' · ' + MB(c.bytes).trim() + ' · ' + dt.toLocaleDateString('pt-BR') + ' ' + dt.toLocaleTimeString('pt-BR') + ' · ainda não publicado, só neste PC' } } catch (e) { } }
}
async function renderLista() {
  const box = $('#lista');
  if (!modelos.length) { box.innerHTML = '<p class="muted">Nenhum modelo publicado ainda.</p>'; return }
  const ord = [...modelos].sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  box.replaceChildren(...await Promise.all(ord.map(async m => {
    const url = new URL(m.arquivo, SEMCLONE ? PUBLICO : SITE).href, off = !LOCAL && await emCache(url), c = document.createElement('div'); c.className = 'card';
    // no PC o modelo já está no disco (clone do site): sem botão de guardar
    c.innerHTML = `<b>${esc(m.projeto)} <span class="muted" style="font-weight:400">/ ${esc(m.sub)}</span></b>
      <div class="meta">${esc((m.disciplinas || []).map(d => d.label).join(' · '))}<br>${m.interface ? 'interface original' : fmtN(m.pecas || 0) + ' peças'} ·${MB(m.bytes || 0)} · ${esc(m.dataTexto || m.data || '')}${off ? '<br><span class="ok">✓ guardado neste aparelho (abre sem sinal)</span>' : LOCAL && !SEMCLONE ? '<br><span class="ok">✓ no disco deste PC (abre sem internet)</span>' : ''}</div>
      <div class="row"><a class="btn" href="${esc(SEMCLONE ? url : m.arquivo)}" target="_blank" rel="noopener">Abrir</a><button data-a="qr">Link / QR</button>${LOCAL ? '' : `<button data-a="off">${off ? 'Tirar do aparelho' : 'Guardar offline'}</button>`}<button data-a="del" class="bad" title="Apagar do site">Apagar</button></div>`;
    c.querySelector('[data-a=qr]').onclick = () => mostrarQr(m.projeto + ' / ' + m.sub, new URL(m.arquivo, PUBLICO).href);
    const bo = c.querySelector('[data-a=off]');
    if (bo) bo.onclick = async () => {
      if (!sw && !navigator.serviceWorker?.controller) return alert('Modo offline indisponível neste navegador.');
      bo.disabled = true; bo.textContent = off ? 'Tirando…' : 'Baixando ' + MB(m.bytes || 0) + '…';
      const r = await pedir(off ? { apagar: url } : { guardar: url });
      if (r.falhou) alert('Não deu para guardar: ' + (r.erro || 'sem internet?')); renderLista();
    };
    c.querySelector('[data-a=del]').onclick = () => apagarModelo(m);
    return c;
  })));
}
$('#reload').onclick = carregarLista;
// a tela é só a conversão; o botão "Modelos publicados" do canto de cima mostra a lista e,
// clicado de novo, esconde (Jorge 30/10 e 16/12). A conversão fica sempre na tela.
const verLista = abre => {
  $('#caixalista').hidden = !abre; $('#verlista').setAttribute('aria-expanded', abre);
  if (abre) scrollTo(0, 0);
};
$('#verlista').onclick = () => verLista($('#caixalista').hidden);

// ---------- QR ----------
function mostrarQr(titulo, url) {
  $('#qrt').textContent = titulo; $('#qrl').textContent = url;
  try { const q = qrcode(0, 'M'); q.addData(url); q.make(); $('#qr').innerHTML = q.createSvgTag({ cellSize: 5, margin: 3, scalable: true }) } catch (e) { $('#qr').textContent = '' }
  $('#copy').onclick = async () => { try { await navigator.clipboard.writeText(url); $('#copy').textContent = 'Copiado ✓' } catch (e) { prompt('Copie o link:', url) } };
  $('#copy').textContent = 'Copiar link'; $('#dqr').showModal();
}
$('#closeqr').onclick = () => $('#dqr').close();

// ---------- chave do GitHub ----------
$('#reponame').textContent = REPO.owner + '/' + REPO.repo;
/* no PC a chave colada fica guardada pelo servidor do app (vale em qualquer porta); no celular, no aparelho */
let TOK = store.get(TOKEN_KEY);
if (LOCAL && !TOK) { try { TOK = (await api('api/chave')).chave || null } catch (e) { } }
const temChave = () => !!LOCAL || !!TOK;
/* como publicar agora: 'pc' = login do gh deste PC (servidor do app); 'chave' = chave do site, como no celular (PC sem o
   login do gh: em 30/10 o BERCO deu "Failed to fetch" num PC assim); null = sem jeito, pedir a chave */
async function estadoGit() {
  for (let i = 0; i < 30; i++) { let g = 'erro'; try { g = (await api('api/ping', { method: 'POST' })).git } catch (e) { }
    if (g !== 'conferindo') return g; await new Promise(r => setTimeout(r, 2000)) }
  return 'conferindo';
}
async function modoEnvio(prog) {
  if (LOCAL) { prog && prog('Conferindo como este PC publica…'); if ((await estadoGit()) === 'ok') return 'pc' }
  return TOK ? 'chave' : null;
}
function pedirChave() { $('#cfg').click(); estadoChave(LOCAL ? 'Este PC não publica pelo login do GitHub (gh). Cole a chave abaixo uma vez: ela fica guardada neste PC e a publicação vai por ela.' : 'Para publicar, cole a chave do GitHub.') }
function estadoChave(msg) { $('#tokst').textContent = msg || (LOCAL ? (TOK ? 'Chave do site guardada neste PC ✓ (usada quando o PC não tem o login do GitHub).' : 'Sem chave guardada neste PC.') : TOK ? 'Chave configurada neste aparelho ✓' : 'Sem chave: dá para converter e baixar, mas não publicar.') }
async function textoLocal() {
  if (!LOCAL) return; const g = await estadoGit(); $('#cfglocal').hidden = false;
  $('#cfglocal').textContent = g === 'ok' ? 'Neste PC a publicação vai pelo login do GitHub já feito aqui (gh), sem chave.'
    : 'Este PC não publica pelo login do GitHub (' + g + '). A publicação vai pela chave, como no celular: cole uma vez e ela fica guardada neste PC.';
}
textoLocal();
$('#cfg').onclick = () => { $('#tok').value = ''; estadoChave(); textoLocal(); $('#dcfg').showModal() };
$('#closecfg').onclick = () => $('#dcfg').close();
$('#deltok').onclick = async () => { store.set(TOKEN_KEY, null); TOK = null; if (LOCAL) await api('api/chave', { method: 'POST', body: JSON.stringify({ chave: '' }) }).catch(() => { }); estadoChave() };
$('#savetok').onclick = async () => {
  const t = $('#tok').value.trim(); if (!t) return;
  estadoChave('Testando…');
  try { const r = await gh('/repos/' + REPO.owner + '/' + REPO.repo, {}, t); if (!r.permissions || !r.permissions.push) throw Error('a chave não tem permissão de escrita em ' + REPO.repo);
    store.set(TOKEN_KEY, t); TOK = t; if (LOCAL) await api('api/chave', { method: 'POST', body: JSON.stringify({ chave: t }) });
    $('#tok').value = ''; estadoChave(LOCAL ? 'Chave salva e testada ✓ (guardada neste PC)' : 'Chave salva e testada ✓') }
  catch (e) { estadoChave('Não funcionou: ' + e.message) }
};
async function gh(path, opt = {}, tok = TOK) {
  if (!tok) throw Error('configure a chave em "Publicação"');
  const r = await fetch('https://api.github.com' + path, { ...opt, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + tok, 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) } });
  if (!r.ok) throw Error('GitHub ' + r.status + ': ' + (await r.text()).slice(0, 180));
  return r.status === 204 ? null : r.json();
}
const b64 = u8 => { const o = []; for (let i = 0; i < u8.length; i += 49152) o.push(btoa(String.fromCharCode.apply(null, u8.subarray(i, i + 49152)))); return o.join('') };
// um commit só com vários arquivos (bytes = null apaga)
async function commit(arquivos, msg, prog, modo) {
  if (modo === 'pc') {   // grava no clone do PC e o servidor faz commit e push com o login do gh
    for (const a of arquivos) { a.bytes && prog && prog('Gravando ' + a.path + ' (' + MB(a.bytes.length) + ')…');
      await api('api/arquivo?path=' + encodeURIComponent(a.path), a.bytes === null ? { method: 'DELETE' } : { method: 'PUT', body: a.bytes }) }
    prog && prog('Enviando ao GitHub…'); await api('api/enviar', { method: 'POST', body: JSON.stringify({ msg }) }); return;
  }
  const R ='/repos/' + REPO.owner + '/' + REPO.repo, ref = await gh(R + '/git/ref/heads/main'), pai = ref.object.sha, cm = await gh(R + '/git/commits/' + pai), tree = [];
  for (const a of arquivos) {
    if (a.bytes === null) { tree.push({ path: a.path, mode: '100644', type: 'blob', sha: null }); continue }
    prog && prog('Enviando ' + a.path + ' (' + MB(a.bytes.length) + ')…');
    const b = await gh(R + '/git/blobs', { method: 'POST', body: JSON.stringify({ content: b64(a.bytes), encoding: 'base64' }) });
    tree.push({ path: a.path, mode: '100644', type: 'blob', sha: b.sha });
  }
  const t = await gh(R + '/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: cm.tree.sha, tree }) });
  const c = await gh(R + '/git/commits', { method: 'POST', body: JSON.stringify({ message: msg, tree: t.sha, parents: [pai] }) });
  await gh(R + '/git/refs/heads/main', { method: 'PATCH', body: JSON.stringify({ sha: c.sha }) });
}
async function listaAtual(modo) {
  if (modo === 'pc') return api('api/lista');   /* sem o login do gh a lista vem do GitHub (o PC não tem o clone) */
  try { const r = await gh('/repos/' + REPO.owner + '/' + REPO.repo + '/contents/models.json?ref=main'); const s = atob(r.content.replace(/\s/g, ''));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(s, c => c.charCodeAt(0)))) }
  catch (e) { if (/ 404:/.test(e.message)) return []; throw e }
}
const json = v => new TextEncoder().encode(JSON.stringify(v, null, 1) + '\n');
// espera o GitHub Pages pôr no ar (lista com o carimbo novo)
async function esperarNoAr(carimbo, prog) {
  for (let i = 0; i < 90; i++) {
    prog('Publicado. Aguardando o site atualizar (' + (i * 5) + ' s)…');
    // sempre o endereço público (no PC, o models.json local já está novo antes de o site atualizar)
    try { const l = await (await fetch(PUBLICO + 'models.json?t=' + Date.now(), { cache: 'no-store' })).json(); if (carimbo === null ? true : l.some(m => m.data === carimbo)) { modelos = l; return true } } catch (e) { }
    await new Promise(r => setTimeout(r, 5000));
  }
  return false;
}
// apagar pede o nome digitado e guarda o modelo por alguns minutos para o Desfazer (em 22/10 um clique tirou o navio do ar)
const DESFAZER_MIN = 10;
let desfeito = null;
function pedirNome(m) {
  const alvo = (m.projeto || m.slug).trim(), norm = s => s.trim().toLocaleUpperCase('pt-BR');
  $('#delnome').textContent = m.projeto + ' / ' + m.sub; $('#delpede').textContent = alvo; $('#delconf').value = ''; $('#delok').disabled = true;
  $('#delnota').textContent = 'Depois de apagar, o botão Desfazer devolve o modelo no mesmo link por ' + DESFAZER_MIN + ' min, enquanto esta página estiver aberta.';
  $('#delconf').oninput = () => { $('#delok').disabled = norm($('#delconf').value) !== norm(alvo) };
  return new Promise(res => {
    const d = $('#ddel'), fim = v => { d.onclose = null; d.close(); res(v) };
    $('#delok').onclick = () => fim(true); $('#delcancel').onclick = () => fim(false); d.onclose = () => res(false);
    d.showModal(); $('#delconf').focus();
  });
}
async function apagarModelo(m) {
  if (!temChave()) return pedirChave();
  if (!(await pedirNome(m))) return;
  const modo = await modoEnvio(); if (!modo) return pedirChave();
  // a cópia para o Desfazer: no PC vem do disco; no celular, do site (ou do que já está guardado no aparelho)
  let bytes = null;
  try { const r = await fetch(new URL(m.arquivo, SEMCLONE ? PUBLICO : SITE).href, { cache: 'no-store' }); if (r.ok) bytes = new Uint8Array(await r.arrayBuffer()) } catch (e) { }
  if (!bytes && !confirm('Não deu para guardar uma cópia para desfazer (sem internet?). Apagar mesmo assim?')) return;
  try { const l = (await listaAtual(modo)).filter(x => x.slug !== m.slug);
    await commit([{ path: m.arquivo, bytes: null }, { path: 'models.json', bytes: json(l) }], 'Apaga ' + m.slug, null, modo);
    modelos = l; renderLista(); if (bytes) mostrarDesfazer(m, bytes) } catch (e) { alert('Não apagou: ' + e.message) }
}
function mostrarDesfazer(m, bytes) {
  if (desfeito) clearInterval(desfeito);
  const ate = Date.now() + DESFAZER_MIN * 60000, box = $('#desfazer');
  const esconder = () => { clearInterval(desfeito); desfeito = null; box.hidden = true; box.replaceChildren() };
  const pinta = () => { const s = Math.max(0, Math.round((ate - Date.now()) / 1000)); if (!s) return esconder();
    box.querySelector('span').textContent = 'Apagado: ' + m.projeto + ' / ' + m.sub + '. Dá para desfazer por mais ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + '.' };
  box.innerHTML = '<span class="small warn"></span><button class="pri">Desfazer</button>';
  desfeito = setInterval(pinta, 1000); pinta(); box.hidden = false;
  box.querySelector('button').onclick = async ev => {
    const b = ev.currentTarget; b.disabled = true; b.textContent = 'Devolvendo…'; clearInterval(desfeito);
    try { const modo = await modoEnvio(); if (!modo) throw Error('sem o login do GitHub e sem a chave do site neste PC');
      const l = (await listaAtual(modo)).filter(x => x.slug !== m.slug); l.push(m);
      await commit([{ path: m.arquivo, bytes }, { path: 'models.json', bytes: json(l) }], 'Devolve ' + m.slug + ' (desfazer)', null, modo);
      esconder(); modelos = l; renderLista() }
    catch (e) { b.disabled = false; b.textContent = 'Desfazer'; desfeito = setInterval(pinta, 1000); alert('Não devolveu: ' + e.message) }
  };
}

// ---------- conversão ----------
let arquivos = [], gerado = null;
const log = (t, cls) => { const p = document.createElement('div'); if (cls) p.className = cls; p.textContent = t; $('#log').append(p); $('#log').scrollTop = 1e9; return p };
const estado = t => { $('#estado').textContent = t };
function addArquivos(lista) {
  const pc = [];
  for (const f of lista) {
    const fmt = formato(f.name);
    if (!fmt) { log(f.name + ': formato não aceito.', 'err'); continue }
    if (arquivos.some(a => a.f.name === f.name && a.f.size === f.size) || pc.some(a => a.f.name === f.name && a.f.size === f.size)) { log(f.name + ': já está na lista.', 'warn'); continue }
    if (SO_NO_PC.has(fmt)) { pc.push({ f, fmt }); continue }
    arquivos.push({ f, fmt, label: f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ') });
  }
  renderArquivos();
  if (pc.length) converterNoPc(pc).catch(e => log('Conversão parou: ' + e.message, 'err'));
}
/* v1.4: SolidWorks, eDrawings, DWG e PDF 3D viram STEP/STL no PC (o servidor do app chama o programa e a página baixa o resultado).
   Sem o app (site na internet) não há programa para chamar: a mensagem diz o caminho. */
const ext = n => (n.split('.').pop() || '').toLowerCase();
const NOME_PROG = { sw: 'SolidWorks', edw: 'eDrawings', dwg: 'DWG', pdf3d: 'PDF 3D' };
let convRodando = false;
async function converterNoPc(pc) {
  const conv = (LOCAL && LOCAL.conv) || [];
  const avisa = (f, fmt, porque) => log(f.name + ': ' + porque, 'warn');
  if (!LOCAL) { for (const { f, fmt } of pc) avisa(f, fmt, 'o ' + NOME_PROG[fmt] + ' só converte no app HTML 3D do PC (no site não há programa para abrir). Abra o app no computador ou exporte STEP e solte o STEP aqui.'); return }
  const asm = pc.some(x => ext(x.f.name) === 'sldasm');
  const alvos = [], apoio = [];
  for (const x of pc) {
    const e = ext(x.f.name);
    if (e === 'slddrw') { avisa(x.f, x.fmt, 'desenho do SolidWorks não tem modelo 3D. Solte a peça (.sldprt) ou a montagem (.sldasm).'); continue }
    if (!conv.includes(e)) { avisa(x.f, x.fmt, 'este PC ainda não converte .' + e + ' aqui. Exporte STEP no programa e solte o STEP.'); continue }
    if (x.fmt === 'sw' && asm && e === 'sldprt') apoio.push(x); else alvos.push(x);   // peça solta junto com montagem = referência da montagem
  }
  if (!alvos.length) return;
  if (convRodando) { for (const x of alvos) avisa(x.f, x.fmt, 'espere a conversão atual terminar e solte de novo.'); return }
  convRodando = true;
  const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join('');
  const sobe = async x => { const r = await fetch('api/conv/enviar?id=' + id + '&nome=' + encodeURIComponent(x.f.name), { method: 'POST', body: x.f, headers: { 'X-Vis3d': '1' } });
    if (!r.ok) throw Error(((await r.json().catch(() => null)) || {}).erro || 'o app recusou o envio (HTTP ' + r.status + ')') };
  try {
    for (const x of [...apoio, ...alvos]) { const l = log(x.f.name + ': enviando ' + MB(x.f.size) + ' para o app…'); await sobe(x); l.textContent = x.f.name + ': enviado (' + MB(x.f.size) + ').' }
    for (const x of alvos) {
      const l = log(x.f.name + (x.fmt === 'edw' ? ': o eDrawings não guarda malha que se exporte; procurando o original para converter no SolidWorks deste PC…' : ': convertendo no ' + NOME_PROG[x.fmt] + ' deste PC — o primeiro leva cerca de 1 minuto…'));
      await api('api/conv/iniciar', { method: 'POST', body: JSON.stringify({ id, arquivo: x.f.name }) });
      /* 21/12/2026: o estado vai por POST. O service worker de versões antigas refazia todo GET de api/ SEM o cabeçalho X-Vis3d, o app
         recusava (403) e a página dizia "Conversão parou: sem essa conversão" com a conversão pronta. POST nunca passa pelo service worker.
         Falha passageira (rede, app ocupado) não derruba mais a conversão: tenta de novo até 40 vezes seguidas (~1 min). */
      let d, falhas = 0;
      for (;;) {
        await new Promise(r => setTimeout(r, 1500));
        try { d = await api('api/conv/estado?id=' + id, { method: 'POST' }); falhas = 0 }
        catch (e) { if (++falhas > 40) throw Error('perdi contato com o app (' + e.message + ')'); l.textContent = x.f.name + ': reconectando ao app… (' + falhas + ')'; continue }
        l.textContent = x.f.name + ': ' + (d.passos[d.passos.length - 1] || 'convertendo…') + ' (' + d.segundos + ' s)';
        if (d.estado !== 'rodando') break }
      if (d.estado !== 'ok') { l.textContent = x.f.name + ': não converteu — ' + (d.erro || 'erro sem detalhe'); l.className = 'err'; for (const av of (d.avisos || [])) log(x.f.name + ': ' + av, 'warn'); continue }
      const r = await fetch('api/conv/saida?id=' + id, { method: 'POST', headers: { 'X-Vis3d': '1' } });
      if (!r.ok) { l.textContent = x.f.name + ': converteu, mas o resultado não veio (HTTP ' + r.status + ')'; l.className = 'err'; continue }
      /* STEP gigante (montagem com centenas de peças) o app devolve já como malha leve .glb; o resto segue STEP/STL */
      const fm = d.formato === 'glb' ? 'glb' : d.formato || 'step', fmt = fm === 'glb' ? 'gltf' : fm;
      const buf = await r.arrayBuffer(), nome = x.f.name.replace(/\.[^.]+$/, '') + '.' + fm;
      l.textContent = x.f.name + ': convertido em ' + d.segundos + ' s → ' + nome + ' (' + MB(buf.byteLength) + ').'; l.className = 'ok';
      for (const av of (d.avisos || [])) log(x.f.name + ': ' + av, 'warn');
      arquivos.push({ f: new File([buf], nome), fmt, label: x.f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ') });
      renderArquivos();
    }
  } finally {
    convRodando = false;
    api('api/conv/limpar', { method: 'POST', body: JSON.stringify({ id }) }).catch(() => { });   // apaga a pasta de trabalho do PC
  }
}
/* v1.3: só um HTML SOZINHO pode sair com a interface dele; com mais de um arquivo, tudo vira disciplina de um HTML só */
const manterHtml = () => arquivos.length === 1 && arquivos[0].fmt === 'html' && !$('#converter').checked;
$('#converter').onchange = () => renderArquivos();
function renderArquivos() {
  const box = $('#files'); box.replaceChildren();
  $('#convhtml').hidden = !(arquivos.length === 1 && arquivos[0].fmt === 'html');
  arquivos.forEach((a, i) => {
    const r = document.createElement('div'); r.className = 'file';
    r.innerHTML = `<div><div class="nm">${esc(a.f.name)}</div><div class="fmt">${a.fmt.toUpperCase()} · ${MB(a.f.size)}${a.fmt === 'html' ? (manterHtml() ? ' · interface do próprio HTML (só ganha link e QR)' : ' · disciplinas do próprio HTML') : ''}</div></div>
      <input type="text" value="${esc(a.label)}" aria-label="Nome da disciplina" ${a.fmt === 'html' ? 'placeholder="(nomes do HTML)"' : ''}><button class="bad" aria-label="Tirar arquivo">✕</button>`;
    r.querySelector('input').oninput = e => { a.label = e.target.value };
    r.querySelector('button').onclick = () => { arquivos.splice(i, 1); renderArquivos() };
    box.append(r);
  });
  $('#go').disabled = !arquivos.length;
  if (!$('#projeto').value && arquivos.length) $('#projeto').value = (arquivos[0].label.split(/[\s_-]+/)[0] || 'MODELO').toUpperCase();
}
const drop = $('#drop');
drop.onclick = () => $('#pick').click(); drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') $('#pick').click() };
$('#pick').onchange = e => { addArquivos(e.target.files); e.target.value = '' };
drop.ondragover = e => { e.preventDefault(); drop.classList.add('on') }; drop.ondragleave = () => drop.classList.remove('on');
drop.ondrop = e => { e.preventDefault(); drop.classList.remove('on'); addArquivos(e.dataTransfer.files) };

const tick = () => new Promise(r => setTimeout(r, 30));
/* v1.3 (Jorge 16/12: "tudo tem origem"): vários arquivos entram cada um na origem do seu arquivo, nada é recentrado.
   Disciplina longe de todas as outras costuma ser unidade ou eixo trocado: avisa, mas não mexe. */
function conferirOrigem(discs) {
  log('Posição: cada arquivo entrou pela origem dele (nada foi recentrado).', 'ok');
  const cx = discs.filter(d => d.cx), une = l => l.reduce((b, d) => [b[0].map((v, i) => Math.min(v, d.cx[0][i])), b[1].map((v, i) => Math.max(v, d.cx[1][i]))], [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]]);
  if (cx.length < 2) return;
  for (const d of cx) {
    const o = une(cx.filter(x => x !== d)), tam = Math.max(...[0, 1, 2].map(i => o[1][i] - o[0][i]), ...[0, 1, 2].map(i => d.cx[1][i] - d.cx[0][i]));
    const dist = Math.hypot(...[0, 1, 2].map(i => Math.max(0, o[0][i] - d.cx[1][i], d.cx[0][i] - o[1][i])));
    if (dist > Math.max(5, tam)) log(`  ${d.label}: está a ${dist.toFixed(1)} m dos outros modelos. Se era para ficar junto, confira a unidade e o eixo desse arquivo (ou a origem dele no programa de onde saiu).`, 'warn');
  }
}
const metaDe = (origem, nota) => ({ titulo: ($('#projeto').value || 'Modelo') + ' • ' + ($('#sub').value || '3D'), projeto: $('#projeto').value || 'MODELO', sub: $('#sub').value || 'modelo 3D',
  origem, nota, gerado: new Date().toLocaleString('pt-BR') });
function pronto(g, t0, oque) {   // g = {html, meta, discs, pecas, interface?}: resumo, prévia e botão de publicar
  const bytes = g.bytes = new TextEncoder().encode(g.html), seg = ((performance.now() - t0) / 1000).toFixed(0); gerado = g;
  $('#resumo').innerHTML = `<b>${esc(g.meta.projeto)} / ${esc(g.meta.sub)}</b> · ${oque} · <b>${MB(bytes.length)}</b> · ${seg} s` +
    (bytes.length > 95e6 ? '<br><span class="err">Passa de 95 MB: o GitHub não aceita. Use qualidade Leve ou separe as disciplinas.</span>' : bytes.length > 40e6 ? '<br><span class="warn">Arquivo grande: no iPhone pode demorar ou faltar memória. A qualidade Leve ajuda.</span>' : '');
  const old = $('#prev').src; $('#prev').src = URL.createObjectURL(new Blob([bytes], { type: 'text/html' })); if (old.startsWith('blob:')) URL.revokeObjectURL(old);
  $('#result').classList.add('on'); $('#pub').disabled = bytes.length > 95e6; $('#pubst').textContent = temChave() ? '' : 'Para publicar, configure a chave em "Publicação".';
  estado('Pronto. Confira a prévia.'); log('Pronto em ' + seg + ' s.', 'ok');
}
$('#go').onclick = async () => {
  $('#go').disabled = true; $('#result').classList.remove('on'); $('#log').replaceChildren(); gerado = null;
  const t0 = performance.now(), discs = [], qual = $('#qual').value, origens = [];
  try {
    if (manterHtml()) {   /* HTML com interface própria (v1.2): sai como veio, só ganha link e QR */
      if (arquivos.length > 1) throw Error('HTML com interface própria é publicado sozinho: tire os outros arquivos, ou marque "Converter o HTML para a tela do HTML 3D".');
      const a = arquivos[0]; estado('Lendo ' + a.f.name + '…'); log('Lendo ' + a.f.name + ' (' + MB(a.f.size) + ')…'); await tick();
      const meta = metaDe(a.f.name, 'Interface original do arquivo, mantida pelo HTML 3D.'), r = manterInterface(await textoHtml(a.f), meta);
      log(r.isolado ? '  Interface mantida, num quadro isolado: o código do arquivo não alcança o site nem a chave do GitHub do aparelho.' : '  Interface mantida como veio (HTML gerado pelo próprio HTML 3D).', 'ok');
      pronto({ html: r.html, meta, discs: [], pecas: 0, interface: 'original' }, t0, 'interface original');
      $('#go').disabled = !arquivos.length; return;
    }
    const molde = await (await fetch('molde.html')).text();
    let k = 0;
    for (const a of arquivos) {
      estado('Lendo ' + a.f.name + '…'); log('Lendo ' + a.f.name + ' (' + MB(a.f.size) + ')…'); await tick();
      if (a.f.size > 120e6 && a.fmt !== 'html') log('  Arquivo muito grande (' + MB(a.f.size) + '): pode levar vários minutos e não gerar nada. Se der erro, reduza a montagem no SolidWorks e exporte de novo.', 'warn');
      let fontes;
      if (a.fmt === 'html') { fontes = lerHtml(await a.f.text(), a.f.name).map(x => ({ unit: 1, up: 'Z', ...x }));   /* metro, salvo se o leitor disser outra */ if (fontes.length === 1 && a.label) fontes[0].label = a.label }
      else { const src = await ler(a.f, a.fmt), p = padrao(a.fmt, src);
        fontes = [{ label: a.label || a.f.name, src, unit: $('#unid').value === 'auto' ? p.unit : +$('#unid').value, up: $('#eixo').value === 'auto' ? p.up : $('#eixo').value }] }
      for (const fo of fontes) {
        const d = await bloco({ src: fo.src, unit: fo.unit, up: fo.up, label: fo.label, key: 'd' + (k++), qual, arquivo: a.f.name }, estado);
        if (fo.src.bloco) log(`  ${d.label}: ${fmtN(d.n)} peças (bloco reaproveitado como está)`);
        else { const [x, y, z] = d.tam, s = { x, y, z };
          log(`  ${d.label}: ${fmtN(d.n)} peças · ${fmtN(d.tri)} triângulos · ${MB(d.b64.length)} · caixa ${s.x.toFixed(2)} × ${s.y.toFixed(2)} × ${s.z.toFixed(2)} m (comprimento × largura × altura)`);
          /* v1.4.1 (teste 21/12/2026, montagem do corrimão inox: STEP de 342 MB, 8.926 peças, 271 s e NENHUMA face): ler "pronto" com 0 triângulos enganava. */
          if (!d.tri) throw Error(`a leitura de "${a.f.name}" (${MB(a.f.size)}) não gerou nenhuma face: o arquivo é grande demais para o navegador (limite prático ~100 MB de STEP). Abra no SolidWorks, deixe só as peças que precisa (subconjunto ou configuração leve, sem parafusos e ferragens) e exporte de novo.`);
          if (d.red.length) log(`  ${d.red.length} geometrias simplificadas por excesso de detalhe`, 'warn');
          if (Math.max(s.x, s.y, s.z) > 2000 || Math.max(s.x, s.y, s.z) < 0.01) log('  Tamanho estranho: confira a unidade do arquivo.', 'warn') }
        d.off = !!fo.off; discs.push(d); origens.push(fo.src.origem || a.f.name); await tick();
      }
    }
    const usadas = new Set();   // chave de disciplina única (dois HTMLs do navio trazem as mesmas chaves)
    for (const d of discs) { let k = d.key, i = 2; while (usadas.has(k)) k = d.key + '_' + i++; usadas.add(k); d.key = k }
    if (arquivos.length > 1) conferirOrigem(discs);
    estado('Montando o HTML…'); await tick();
    const meta = metaDe([...new Set(origens)].join(' + '), 'Cores originais do arquivo. Convertido pelo HTML 3D.'), pecas = discs.reduce((s, d) => s + d.n, 0);
    pronto({ html: montarHtml(molde, discs, meta), meta, discs: discs.map(d => ({ label: d.label, n: d.n })), pecas }, t0, `${discs.length} disciplina(s) · ${fmtN(pecas)} peças`);
  } catch (e) { console.error(e); estado(''); log('Erro: ' + (e.message || e), 'err');
    if (LOCAL && !(await fetch('api/ola', { cache: 'no-store' }).then(r => r.ok, () => false))) log('O servidor do app fechou. Feche esta janela e abra de novo pelo ABRIR_HTML3D.cmd.', 'err') }
  $('#go').disabled = !arquivos.length;
};
$('#baixar').onclick = () => { if (!gerado) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([gerado.bytes], { type: 'text/html' }));
  a.download = (gerado.meta.projeto + '_' + gerado.meta.sub).replace(/[^\w\-]+/g, '_').toUpperCase() + '_3D.html'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000) };
const slugDe = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'modelo';
$('#pub').onclick = async () => {
  if (!gerado) return; if (!temChave()) return pedirChave();
  const st = t => { $('#pubst').textContent = t }, slug = slugDe(gerado.meta.projeto + '-' + gerado.meta.sub);
  $('#pub').disabled = true;
  const modo = await modoEnvio(st); if (!modo) { st(''); $('#pub').disabled = false; return pedirChave() }
  try {
    st('Lendo a lista do site…'); const l = await listaAtual(modo), ja = l.find(m => m.slug === slug);
    if (ja && !confirm('Já existe "' + ja.projeto + ' / ' + ja.sub + '". Substituir? (o link continua o mesmo)')) { st(''); $('#pub').disabled = false; return }
    const agora = new Date(), carimbo = agora.toISOString(), item = { slug, projeto: gerado.meta.projeto, sub: gerado.meta.sub, arquivo: 'm/' + slug + '.html',
      disciplinas: gerado.discs, pecas: gerado.pecas, bytes: gerado.bytes.length, data: carimbo, dataTexto: agora.toLocaleString('pt-BR'), ...(gerado.interface ? { interface: gerado.interface } : {}) };
    const nova = [...l.filter(m => m.slug !== slug), item];
    await commit([{ path: item.arquivo, bytes: gerado.bytes }, { path: 'models.json', bytes: json(nova) }], (ja ? 'Atualiza ' : 'Publica ') + slug, st, modo);
    const ok = await esperarNoAr(carimbo, st), url = new URL(item.arquivo, PUBLICO).href;
    st(ok ? 'No ar ✓' : 'Enviado; o site ainda está atualizando (tente em 1–2 min).'); renderLista(); mostrarQr(item.projeto + ' / ' + item.sub, url);
  } catch (e) { st('Erro: ' + e.message) }
  $('#pub').disabled = false;
};

carregarLista();
