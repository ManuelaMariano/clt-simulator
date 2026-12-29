"""Teste de ponta a ponta no navegador. Requer: pip install playwright && playwright install chromium
Uso: python3 tests/navegador.py [url]   (com o servidor local rodando)"""
import json, os, sys, tempfile
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8000/'
OUT = os.environ.get('CAPTURAS')
errors, done = [], []

def ok(name, value):
    print(('ok    ' if value else 'FALHA ') + name)
    done.append(bool(value))

def shot(page, name):
    if OUT: page.wait_for_timeout(5500 if name == 'final' else 500); page.screenshot(path=f'{OUT}/{name}.png')

def watch(page):
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)

def state(page, slot=1): return page.evaluate(f"JSON.parse(localStorage.getItem('sobrou-mes:slot:{slot}'))")

def new_game(page, seed='navegador', mode='desafio'):
    page.click(f'[data-mode={mode}]'); page.fill('[data-id=name]', 'Ana')
    page.click('summary'); page.fill('input[placeholder^="Deixe"]', seed)
    page.click('text=Começar o mês')

def settle(page):
    """Resolve janelas até o jogo ficar livre."""
    for _ in range(40):
        page.wait_for_timeout(60)
        dialog = page.locator('dialog[open]').last
        if page.locator('dialog[open]').count() == 0:
            page.wait_for_timeout(160)
            if page.locator('dialog[open]').count() == 0: return
            continue
        choice = dialog.locator('.choice:not(:disabled)')
        (choice.first if choice.count() else dialog.locator('.btn').last).click(timeout=5000)

def on_screen(page): return page.locator('.creator-body').count() == 1

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={'width': 1366, 'height': 900}, accept_downloads=True, locale='pt-BR')
    page = ctx.new_page(); watch(page)
    page.goto(URL); page.wait_for_selector('.loading .load-bar'); ok('carregamento mostra uma frase', page.locator('.loading p').inner_text().endswith('...'))
    page.wait_for_selector('.menu-nav')
    ok('nome novo no título e no menu', page.title().startswith('CLT Simulator') and page.locator('.logo').get_attribute('aria-label') == 'CLT Simulator')
    ok('menu identifica os três modos', page.locator('[data-mode]').count() == 3)
    for label in ['Partidas salvas', 'Conquistas', 'Como jogar', 'Configurações', 'Créditos']:
        page.click(f'.menu-nav >> text={label}'); page.wait_for_selector('dialog[open]')
        ok(f'menu abre: {label}', True); page.keyboard.press('Escape'); page.wait_for_selector('dialog', state='detached')
    page.click('text=Configurações'); page.click('text=Animações'); page.keyboard.press('Escape')
    ok('animações podem ser desligadas', page.evaluate("document.documentElement.classList.contains('no-motion')"))

    # Criação: exige nome, sorteia condições e mostra a escala
    page.click('[data-mode=vida]'); page.click('text=Começar o mês'); ok('começar sem nome avisa e não prossegue', on_screen(page) and 'nome' in page.locator('.toasts').inner_text())
    ok('nenhum nome vem preenchido', page.input_value('[data-id=name]') == '')
    ok('nenhum "null" aparece na criação', 'null' not in page.locator('.creator-body').inner_text())
    page.select_option('[data-id=scale]', '6x1'); six = page.locator('.strip .on').count(); page.select_option('[data-id=scale]', '12x36'); ok('prévia da escala acompanha a escolha', six == 12 and page.locator('.strip .on').count() == 7)
    page.click('text=Sortear condições'); ok('sortear condições funciona', page.locator('.work-summary .strip').count() == 1)
    for kind in ['estagio', 'aprendiz', 'freelancer', 'autonomo', 'empreendedor', 'desempregado', 'clt']: page.click(f'[data-id=kind-{kind}]'); assert page.locator('.work-summary .neg').count() == 0, kind
    ok('sete situações profissionais na criação', page.locator('[data-id^=kind-]').count() == 7); page.click('text=Voltar'); page.wait_for_selector('.menu-nav')

    # Tutorial interativo
    new_game(page)
    page.wait_for_selector('.coach')
    for _ in range(3): page.click('.coach .primary')
    page.click('[data-key=place-supermercado]'); page.click('[data-key=act-mercado]'); page.wait_for_timeout(200)
    page.click('[data-app=banco]'); page.wait_for_timeout(100); page.click('.coach .primary'); page.click('.coach .primary')
    ok('tutorial avança com as ações do jogador', page.locator('.coach').count() == 0 and state(page)['tutorialDone'])
    settle(page)

    # Lugares, objetos clicáveis e aplicativos
    places = page.locator('.place').count(); seen = 0
    for i in range(places):
        page.locator('.place').nth(i).click(); page.wait_for_timeout(40)
        seen += page.locator('.action').count() > 0 and page.locator('.spot').count() > 0
    ok(f'{places} cenários abrem com objetos e atividades', places == 12 and seen == 12)
    page.click('[data-key=place-quarto]'); page.click('.spot[aria-label^="Cama"]', position={'x': 40, 'y': 40}); page.wait_for_selector('dialog[open] .action')
    ok('objeto do cenário abre suas atividades', True); page.keyboard.press('Escape')
    page.click('.home-btn')
    for app in ['banco', 'zap', 'fome', 'loja', 'trampos', 'calendario', 'academia', 'faculdade', 'socialapp', 'calculadora']:
        page.click(f'[data-app={app}]'); ok(f'aplicativo abre: {app}', page.locator(f'.phone-body.{app}').inner_text().strip() != ''); page.click('.home-btn')
    page.click('[data-app=calculadora]')
    for k in ['1', '2', ',', '5', '×', '4', '=']: page.click(f'.keys >> text="{k}"')
    ok('calculadora calcula', '50' in page.locator('.calc-screen').inner_text()); page.click('.home-btn')

    # Dinheiro, clique duplo e recarregar
    before = state(page); page.click('[data-app=banco]')
    page.locator('.phone .row', has_text='Internet').locator('.btn').dblclick(); page.wait_for_timeout(200)
    after = state(page); paid = [l for l in after['ledger'] if l['desc'] == 'Internet']
    ok('clique duplo paga a conta uma vez só', len(paid) == 1 and before['moneyCents'] + paid[0]['cents'] == after['moneyCents'])
    settle(page); page.reload(); page.wait_for_selector('.menu-nav'); page.click('text=Continuar:'); page.wait_for_selector('.hud')
    ok('recarregar a página mantém a partida', state(page)['moneyCents'] == after['moneyCents']); settle(page)

    # Falta ao trabalho pede confirmação
    page.click('[data-key=place-quarto]'); page.click('[data-key=act-cochilar]'); page.wait_for_selector('dialog[open]')
    ok('faltar ao trabalho pede confirmação', 'faltar' in page.locator('dialog[open]').inner_text().lower()); page.click('dialog[open] >> text=Voltar'); page.wait_for_timeout(80)
    page.click('[data-key=place-escritorio]'); page.click('[data-key=act-trabalhar]'); page.wait_for_selector('[data-behavior]'); ok('expediente oferece nove comportamentos', page.locator('[data-behavior]').count() == 9); page.click('[data-behavior=normal]'); page.wait_for_timeout(250); settle(page)
    ok('trabalhar ocupa dois períodos', state(page)['period'] == 2 or state(page)['day'] == 2)

    # Compra parcelada e resposta no ZapZap
    page.click('.home-btn'); page.click('[data-app=loja]'); page.locator('.row', has_text='Jiboia').locator('.btn').click()
    page.select_option('.phone select', '3'); page.click('.phone >> text=no crédito'); page.click('dialog[open] .primary'); page.wait_for_timeout(200)
    ok('compra parcelada entra no cartão', len([c for c in state(page)['card']['charges'] if 'Jiboia' in c['desc']]) == 3); settle(page)

    # Joga até o fim pelo piloto automático
    chats = 0
    for _ in range(140):
        settle(page)
        if page.locator('.end-hero').count(): break
        if state(page)['chat']['inbox'] and chats < 3:
            page.click('.home-btn'); page.click('[data-app=zap]'); page.locator('.unread').first.click(); page.locator('.reply:not(:disabled)').last.click(); page.wait_for_timeout(120); chats += 1; settle(page)
        page.locator('.hud-actions .btn').first.click(); page.wait_for_selector('dialog[open] .primary'); page.click('dialog[open] .primary'); page.wait_for_timeout(60)
    ok('conversas do ZapZap aceitam resposta', chats > 0)
    ok('partida chega ao fim do dia 30', page.locator('.end-hero').count() == 1); shot(page, 'final')
    ok('desafio mostra nota e objetivos', page.locator('.rank').count() == 1 and page.locator('.score li').count() == 3)
    ok('retrospectiva tem gráficos', page.locator('.charts svg .pt').count() == 30 and page.locator('.bar-row').count() > 2)
    with page.expect_download() as d: page.click('text=Baixar imagem do resultado')
    path = os.path.join(OUT or tempfile.gettempdir(), 'resultado.png'); d.value.save_as(path)
    ok('imagem do resultado é gerada', os.path.getsize(path) > 20000)
    page.click('text=Continuar no Vida Adulta'); page.wait_for_selector('.hud'); settle(page)
    ok('segundo mês começa no Vida Adulta', state(page)['month'] == 2 and state(page)['mode'] == 'vida')
    page.click('text=Pausa'); page.click('dialog[open] >> text=Histórico'); page.wait_for_timeout(150); ok('histórico tem o mês encerrado', page.locator('dialog .bar-row').count() == 1); page.keyboard.press('Escape'); page.wait_for_timeout(100); page.keyboard.press('Escape'); page.wait_for_timeout(100)

    # Exportar, importar, excluir e recuperar
    page.click('text=Pausa')
    with page.expect_download() as d: page.click('text=Exportar partida')
    save = os.path.join(tempfile.gettempdir(), 'save.json'); d.value.save_as(save)
    page.click('text=Sair para o menu'); page.click('text=Partidas salvas')
    slot2 = page.locator('.slot').nth(1)
    with page.expect_file_chooser() as fc: slot2.locator('text=Importar').click()
    fc.value.set_files(save); page.wait_for_timeout(250)
    ok('exportar e importar funcionam', state(page, 2)['month'] == 2)
    bad = os.path.join(tempfile.gettempdir(), 'ruim.json'); data = json.load(open(save)); data['state']['moneyCents'] = 'muito'; json.dump(data, open(bad, 'w'))
    with page.expect_file_chooser() as fc: page.locator('.slot').nth(2).locator('text=Importar').click()
    fc.value.set_files(bad); page.wait_for_timeout(250)
    ok('save adulterado é recusado', page.evaluate("localStorage.getItem('sobrou-mes:slot:3')") is None and 'inválido' in page.locator('.toasts').inner_text())
    page.locator('.slot').nth(1).locator('text=Excluir').click(); page.locator('dialog[open]').last.locator('.primary').click(); page.wait_for_timeout(150)
    ok('excluir pede confirmação e apaga', page.evaluate("localStorage.getItem('sobrou-mes:slot:2')") is None)
    page.evaluate("localStorage.setItem('sobrou-mes:slot:1','{quebrado')"); page.reload(); page.wait_for_selector('.menu-nav'); page.click('text=Continuar:'); page.wait_for_selector('.hud, .end-hero', timeout=8000)
    ok('save corrompido é recuperado da cópia', 'Recuperei' in page.locator('.toasts').inner_text())
    ok('conquistas persistem entre partidas', page.evaluate("Object.keys(JSON.parse(localStorage.getItem('sobrou-mes:achievements'))).length") >= 3)
    ctx.close()

    # TrampoJá: candidatura, entrevista e proposta
    ctx = browser.new_context(viewport={'width': 1366, 'height': 900}); page = ctx.new_page(); watch(page); page.goto(URL); page.wait_for_selector('.menu-nav')
    page.click('[data-mode=vida]'); page.fill('[data-id=name]', 'Bia'); page.click('[data-id=kind-desempregado]'); page.click('summary'); page.fill('input[placeholder^="Deixe"]', 'vagas'); page.click('text=Começar o mês'); page.click('text=Pular tutorial'); page.wait_for_timeout(250); settle(page)
    ok('sem emprego não há chefe nos contatos', state(page)['job']['active'] is False)
    interviewed = offered = False
    for _ in range(60):
        settle(page); s = state(page)
        if s['finished']:
            page.click('text=Encarar mais um mês'); page.wait_for_selector('.hud'); page.wait_for_timeout(200); continue
        page.click('.home-btn'); page.click('[data-app=trampos]')
        if any(a['status'] == 'proposta' for a in s['market']['applications']):
            page.click('.tabs >> text=Respostas'); shot(page, 'proposta'); page.locator('.phone .btn', has_text='Aceitar').first.click(); page.click('dialog[open] .primary'); page.wait_for_timeout(200); offered = True; break
        if any(a['status'] == 'entrevista' for a in s['market']['applications']) and s['period'] <= 2 and s['attrs']['energy'] >= 10:
            page.click('.tabs >> text=Respostas'); page.locator('.phone .btn', has_text='Fazer a entrevista').first.click(); page.wait_for_selector('.recruiter')
            if not interviewed:
                shot(page, 'entrevista'); page.locator('.choice').first.click(); page.reload(); page.wait_for_selector('.menu-nav'); page.click('text=Continuar:'); page.wait_for_selector('.recruiter')
                ok('entrevista continua de onde parou ao recarregar', 'pergunta 2 de 4' in page.locator('dialog[open]').inner_text().lower())
            while page.locator('dialog[open] .choice').count() and page.locator('.recruiter').count(): page.locator('dialog[open] .choice').first.click(); page.wait_for_timeout(50)
            interviewed = True; page.locator('dialog[open] .btn').last.click(); continue
        if sum(a['status'] in ('enviada', 'resultado', 'entrevista') for a in s['market']['applications']) < 3:
            page.click('.tabs >> text=Vagas'); free = page.locator('.vacancy .btn:not(:disabled)')
            if free.count(): free.first.click(); page.wait_for_timeout(80)
        page.locator('.hud-actions .btn').first.click(); page.wait_for_selector('dialog[open] .primary'); page.click('dialog[open] .primary'); page.wait_for_timeout(60)
    ok('entrevista pela interface', interviewed); ok('proposta aceita vira emprego', offered and state(page)['job']['active'])
    settle(page); page.click('.home-btn'); page.click('[data-app=trampos]'); page.click('.tabs >> text=Vagas'); page.locator('.filters select').first.select_option('300000')
    ok('filtro de salário funciona', all(int(''.join(c for c in t if c.isdigit())) >= 300000 for t in page.locator('.vacancy .price').all_inner_texts()))
    page.locator('.hud-actions .btn').first.click(); page.wait_for_selector('dialog[open] [data-days]'); day = state(page)['day']; page.select_option('[data-days]', '7'); page.click('dialog[open] .primary'); page.wait_for_timeout(300)
    ok('automático joga vários dias ou para na decisão', state(page)['day'] >= day or state(page)['month'] > 1); settle(page)

    # Minha realidade
    page.click('text=Pausa'); page.click('text=Sair para o menu'); page.wait_for_selector('.menu-nav'); page.click('[data-mode=realidade]'); page.fill('[data-id=name]', 'Caio')
    page.fill('input[placeholder^="Ex.: conf"]', 'Astronauta'); page.locator('.work-section .money', has_text='Salário').locator('input').fill('3333'); page.locator('.money', has_text='Moradia').locator('input').fill('777'); page.select_option('[data-id=scale]', 'custom'); page.locator('.days label', has_text='Segunda').locator('input').check(); shot(page, 'realidade')
    page.click('text=Começar o mês'); page.wait_for_selector('.coach'); page.click('text=Pular tutorial'); page.wait_for_timeout(200); s = state(page, 2)
    ok('Minha realidade usa os valores digitados', s['mode'] == 'realidade' and s['job']['salaryCents'] == 333300 and s['job']['title'] == 'Astronauta' and s['job']['offDays'] == [6, 0] and any(b['cents'] == 77700 for b in s['bills']))
    ctx.close()

    # Partidas da versão antiga, direto do navegador
    folder = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'saves-v1')
    for name in sorted(os.listdir(folder)):
        ctx = browser.new_context(viewport={'width': 1366, 'height': 900}); page = ctx.new_page(); watch(page); old = json.load(open(os.path.join(folder, name)))['state']
        page.goto(URL); page.evaluate('(t) => { localStorage.setItem("sobrou-mes:slot:1", t); }', json.dumps(old)); page.reload(); page.wait_for_selector('.menu-nav'); page.click('text=Continuar:'); page.wait_for_selector('.hud, .end-hero')
        page.wait_for_timeout(150); backup = page.evaluate("localStorage.getItem('sobrou-mes:slot:1:v1')"); settle(page) if page.locator('.hud').count() else None
        ok(f'save antigo abre: {name[:-5]}', backup and json.loads(backup) == old and state(page)['version'] == 2 and state(page)['name'] == old['name']); ctx.close()

    # Teclado e telas pequenas
    for w, h, touch in [(360, 740, True), (390, 844, True), (820, 1180, True), (1920, 1080, False)]:
        ctx = browser.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); page = ctx.new_page(); watch(page)
        page.goto(URL); page.wait_for_selector('.menu-nav'); page.wait_for_timeout(200); wide = [page.evaluate('document.documentElement.scrollWidth')]; shot(page, f'menu-{w}')
        page.click('[data-mode=realidade]'); page.wait_for_timeout(100); shot(page, f'criacao-{w}'); wide.append(page.evaluate('document.documentElement.scrollWidth')); page.click('text=Voltar'); page.click('[data-mode=desafio]'); page.fill('[data-id=name]', 'Ana'); page.click('text=Começar o mês'); page.click('text=Pular tutorial'); page.wait_for_timeout(300); settle(page)
        wide.append(page.evaluate('document.documentElement.scrollWidth')); shot(page, f'jogo-{w}')
        if w < 1080: (page.tap if touch else page.click)('.phone-fab'); page.wait_for_timeout(150); page.click('[data-app=trampos]'); page.wait_for_timeout(100); wide.append(page.evaluate('document.documentElement.scrollWidth')); shot(page, f'celular-{w}'); ok(f'celular abre em {w}px', page.locator('.phone').is_visible()); page.click('.phone-close')
        small = page.evaluate("[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&!b.matches('.spot,.home-btn')&&b.offsetHeight<36).map(b=>b.className)")
        ok(f'sem rolagem lateral e botões tocáveis em {w}px', max(wide) <= w and not small)
        if small or max(wide) > w: print('   ', wide, small)
        ctx.close()
    ctx = browser.new_context(viewport={'width': 1200, 'height': 800}); page = ctx.new_page(); watch(page); page.goto(URL); page.wait_for_selector('.menu-nav')
    page.keyboard.press('Tab'); page.keyboard.press('Enter'); page.wait_for_selector('.creator-body'); page.focus('[data-id=name]'); page.keyboard.type('Ana')
    page.focus('button:has-text("Começar o mês")'); page.keyboard.press('Enter'); page.wait_for_selector('.coach'); page.focus('button:has-text("Pular tutorial")'); page.keyboard.press('Enter'); page.wait_for_timeout(300); settle(page)
    page.focus('[data-key=place-cozinha]'); page.keyboard.press('Enter'); page.wait_for_timeout(100)
    ok('dá para jogar pelo teclado', 'Cozinha' in page.locator('.place-name').inner_text() and page.evaluate("document.activeElement.dataset.key") == 'place-cozinha')
    browser.close()

ok('nenhum erro no console', not errors)
for e in errors[:8]: print('   ', e)
print(f'{sum(done)} de {len(done)} verificações passaram')
sys.exit(0 if all(done) else 1)
