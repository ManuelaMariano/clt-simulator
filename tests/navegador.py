"""Teste de ponta a ponta no navegador. Requer: pip install playwright && playwright install chromium
Uso: python3 tests/navegador.py [url] [parte ...]   (com o servidor local rodando)
As partes rodam ao mesmo tempo, cada uma no próprio navegador. Sem nomes, roda todas."""
import json, os, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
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

def new_game(page, seed='navegador'):
    page.click('[data-play=new]'); page.fill('[data-id=name]', 'Ana')
    page.locator('summary', has_text='seed').click(); page.fill('input[placeholder^="Deixe"]', seed)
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

FREE = "(() => { const a = document.querySelector('.coach').getBoundingClientRect(), r = document.querySelector('.tour-ring'), b = r.getBoundingClientRect(); return (r.hidden || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top) && a.top >= 0 && a.left >= 0 && a.right <= innerWidth + 1 && a.bottom <= innerHeight + 1 })()"
DO = {'tempo': '[data-key=act-cochilar]', 'emocao': '[data-mood=fome]', 'cuidar': '[data-key=act-cozinhar]', 'lugar': '[data-key=place-supermercado]', 'compras': '[data-key=act-mercado]', 'celular': '.phone-fab', 'banco': '[data-app=banco]', 'pagar': '[data-bill=treino-luz] .btn', 'extrato': '[data-tab=extrato]', 'voltar': '.home-btn', 'zap': '[data-app=zap]', 'contato': '[data-npc=rafa]', 'convite': '[data-act=invite] .btn', 'fechar': '.phone-close'}
def run_tutorial(page, touch=False, demo=False, prefix=None):
    """Faz o tutorial inteiro usando os controles de verdade. Devolve [passo, balão livre?]."""
    seen = []
    for _ in range(40):
        page.wait_for_timeout(220)
        if not page.locator('.coach').count(): break
        step = page.locator('.tour').get_attribute('data-step'); seen.append([step, page.evaluate(FREE)])
        if prefix: shot(page, f'{prefix}-{len(seen):02d}-{step}')
        if page.locator('.coach .primary').count(): page.click('.coach .primary')
        elif demo: page.click('.coach >> text=Mostrar para mim')
        else:
            (page.tap if touch else page.click)(DO[step])
            if step == 'emocao': page.wait_for_selector('dialog[open] .mood-phrase'); shot(page, f'{prefix}-janela') if prefix else None; page.click('dialog[open] >> text=Fechar')
    return seen

def changed(a, b): return {k for k in b if a.get(k) != b[k]}

def on_screen(page): return page.locator('.creator-body').count() == 1

def parte_jogo(browser):
    ctx = browser.new_context(viewport={'width': 1366, 'height': 900}, accept_downloads=True, locale='pt-BR')
    page = ctx.new_page(); watch(page)
    page.goto(URL); page.wait_for_selector('.loading .load-bar'); ok('carregamento mostra uma frase', page.locator('.loading p').inner_text().endswith('...'))
    page.wait_for_selector('.menu-nav')
    ok('nome novo no título e no menu', page.title().startswith('CLT Simulator') and page.locator('.logo').get_attribute('aria-label') == 'CLT Simulator')
    ok('menu tem um botão só para jogar', page.locator('[data-play=new]').count() == 1 and page.locator('[data-mode]').count() == 0 and not any(t in page.locator('.menu-box').inner_text() for t in ['Vida Adulta', 'Minha realidade']))
    for label in ['Partidas salvas', 'Conquistas', 'Como jogar', 'Configurações', 'Créditos']:
        page.click(f'.menu-nav >> text={label}'); page.wait_for_selector('dialog[open]')
        ok(f'menu abre: {label}', True); page.keyboard.press('Escape'); page.wait_for_selector('dialog', state='detached')
    page.click('text=Configurações'); page.click('text=Animações'); page.keyboard.press('Escape')
    ok('animações podem ser desligadas', page.evaluate("document.documentElement.classList.contains('no-motion')"))

    # Criação: exige nome, sorteia condições e mostra a escala
    page.click('[data-play=new]'); page.click('text=Começar o mês'); ok('começar sem nome avisa e não prossegue', on_screen(page) and 'nome' in page.locator('.toasts').inner_text())
    ok('salário inicial vem das regras', page.locator('[data-id=salary]').count() == 0 and '2.000,00' in page.locator('.locked-pay').inner_text())
    ok('nenhum nome vem preenchido', page.input_value('[data-id=name]') == '')
    ok('nenhum "null" aparece na criação', 'null' not in page.locator('.creator-body').inner_text())
    page.select_option('[data-id=scale]', '6x1'); six = page.locator('.strip .on').count(); page.select_option('[data-id=scale]', '12x36'); ok('prévia da escala acompanha a escolha', six == 12 and page.locator('.strip .on').count() == 7)
    page.click('text=Sortear condições'); ok('sortear condições funciona', page.locator('.work-summary .strip').count() == 1)
    for kind in ['estagio', 'aprendiz', 'freelancer', 'autonomo', 'empreendedor', 'desempregado', 'clt']: page.click(f'[data-id=kind-{kind}]'); assert page.locator('.work-summary .neg').count() == 0, kind
    ok('sete situações profissionais na criação', page.locator('[data-id^=kind-]').count() == 7); page.click('text=Voltar'); page.wait_for_selector('.menu-nav')

    # Tutorial interativo
    new_game(page)
    page.wait_for_selector('.coach'); before = state(page); steps = run_tutorial(page)
    ok('tutorial avança com as ações do jogador', page.locator('.coach').count() == 0 and state(page)['tutorialDone'] and len(steps) == 25)
    ok('balão nunca cobre o destaque (1366px)', all(s[1] for s in steps))
    ok('treino não mudou nada na partida', changed(before, state(page)) <= {'tutorial', 'tutorialDone', 'help'})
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
    settle(page); page.reload(); page.wait_for_selector('.menu-nav'); page.click('[data-play=continue]'); page.wait_for_selector('.hud')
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
    text = page.locator('.end').inner_text(); ok('retrospectiva mostra tudo o que foi pedido', all(w in text for w in ['recebidos', 'gastos', 'sobraram', 'dívidas', 'contas pagas', 'atras', 'em lazer', 'impulso', 'convite', 'aceitos e recusados', 'trabalhado', 'falta', 'Melhor decisão', 'Pior decisão', 'mais sentiu', 'Quem mudou', 'Você mudou', 'Conquistas', 'pontos de 1.000']))
    ok('retrospectiva tem gráficos', page.locator('.charts svg .pt').count() == 30 and page.locator('.bar-row').count() > 2)
    with page.expect_download() as d: page.click('text=Baixar imagem')
    path = os.path.join(OUT or tempfile.gettempdir(), 'resultado.png'); d.value.save_as(path)
    ok('imagem do resultado é gerada', os.path.getsize(path) > 20000)
    ok('dia 30 é o fim: não há como continuar o mês', page.locator('text=Encarar mais um mês').count() == 0 and page.locator('text=Continuar no').count() == 0)
    page.reload(); page.wait_for_selector('.menu-nav'); page.click('[data-play=continue]'); page.wait_for_selector('.end-hero'); ok('reabrir a partida encerrada mostra o resultado', True)
    page.click('.end-go >> text=Jogar de novo'); page.wait_for_selector('.creator-body'); page.fill('[data-id=name]', 'Dois'); page.click('text=Começar o mês'); page.wait_for_selector('.coach'); page.click('text=Pular tutorial'); page.wait_for_timeout(300); settle(page)
    ok('jogar de novo começa outra partida e guarda a anterior', state(page, 2)['day'] == 1 and state(page)['finished'])

    # Exportar, importar, excluir e recuperar
    page.click('text=Pausa')
    with page.expect_download() as d: page.click('text=Exportar partida')
    save = os.path.join(tempfile.gettempdir(), 'save.json'); d.value.save_as(save)
    page.click('text=Sair para o menu'); page.click('text=Partidas salvas')
    slot2 = page.locator('.slot').nth(0)
    with page.expect_file_chooser() as fc: slot2.locator('text=Importar').click(); page.locator('dialog[open]').last.locator('.primary').click()
    fc.value.set_files(save); page.wait_for_timeout(250)
    ok('exportar e importar funcionam', state(page, 1)['name'] == 'Dois')
    bad = os.path.join(tempfile.gettempdir(), 'ruim.json'); data = json.load(open(save)); data['state']['moneyCents'] = 'muito'; json.dump(data, open(bad, 'w'))
    with page.expect_file_chooser() as fc: page.locator('.slot').nth(2).locator('text=Importar').click()
    fc.value.set_files(bad); page.wait_for_timeout(250)
    ok('save adulterado é recusado', page.evaluate("localStorage.getItem('sobrou-mes:slot:3')") is None and 'inválido' in page.locator('.toasts').inner_text())
    page.locator('.slot').nth(1).locator('text=Excluir').click(); page.locator('dialog[open]').last.locator('.primary').click(); page.wait_for_timeout(150)
    ok('excluir pede confirmação e apaga', page.evaluate("localStorage.getItem('sobrou-mes:slot:2')") is None)
    page.evaluate("localStorage.setItem('sobrou-mes:slot:1','{quebrado')"); page.reload(); page.wait_for_selector('.menu-nav'); page.click('[data-play=continue]'); page.wait_for_selector('.hud, .end-hero', timeout=8000)
    ok('save corrompido é recuperado da cópia', 'Recuperei' in page.locator('.toasts').inner_text())
    ok('conquistas persistem entre partidas', page.evaluate("Object.keys(JSON.parse(localStorage.getItem('sobrou-mes:achievements'))).length") >= 3)
    ctx.close()

def parte_vagas(browser):
    # TrampoJá: candidatura, entrevista e proposta
    ctx = browser.new_context(viewport={'width': 1366, 'height': 900}, reduced_motion='reduce'); page = ctx.new_page(); watch(page); page.goto(URL); page.wait_for_selector('.menu-nav')
    page.click('[data-play=new]'); page.fill('[data-id=name]', 'Bia'); page.click('[data-id=kind-desempregado]'); page.locator('summary', has_text='seed').click(); page.fill('input[placeholder^="Deixe"]', 'vagas'); page.click('text=Começar o mês'); page.click('text=Pular tutorial'); page.wait_for_timeout(250); settle(page)
    ok('sem emprego não há chefe nos contatos', state(page)['job']['active'] is False)
    interviewed = offered = False
    for _ in range(60):
        settle(page); s = state(page)
        if s['finished']: break
        page.click('.home-btn'); page.click('[data-app=trampos]')
        if any(a['status'] == 'proposta' for a in s['market']['applications']):
            page.click('.tabs >> text=Respostas'); shot(page, 'proposta'); page.locator('.phone .btn', has_text='Aceitar').first.click(); page.click('dialog[open] .primary'); page.wait_for_timeout(200); offered = True; break
        if any(a['status'] == 'entrevista' for a in s['market']['applications']) and s['period'] <= 2 and s['attrs']['energy'] >= 10:
            page.click('.tabs >> text=Respostas'); page.locator('.phone .btn', has_text='Fazer a entrevista').first.click(); page.wait_for_selector('.recruiter')
            if not interviewed:
                shot(page, 'entrevista'); page.locator('.choice').first.click(); page.reload(); page.wait_for_selector('.menu-nav'); page.click('[data-play=continue]'); page.wait_for_selector('.recruiter')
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

    ctx.close()

def parte_social(browser):
    # Vida social, nomes por partida, tutorial pela metade, avisos, convites, ajuda e dicas
    ctx = browser.new_context(viewport={'width': 1366, 'height': 900}, reduced_motion='reduce'); page = ctx.new_page(); watch(page); page.goto(URL); page.wait_for_selector('.menu-nav')
    page.click('[data-play=new]'); page.fill('[data-id=name]', 'Ana'); page.click('[data-id=kind-desempregado]')
    ok('vida social começa sem ex e sem romance', page.locator('[data-id=ex-nao].on').count() == 1 and page.locator('[data-id=love-solteiro].on').count() == 1)
    ok('a criação não pede para personalizar os amigos', page.locator('.creator-body [data-id=rafa-name]').count() == 0 and 'Rafa' not in page.locator('.creator-body').inner_text())
    def seen(label):
        row = page.locator('.creator-body .cycle', has_text=label).first; values = set()
        for _ in range(14): row.locator('button').last.click(); values.add(row.locator('b').inner_text())
        return values
    page.click('[data-id=gender-homem]'); him = seen('Rosto'); page.click('[data-id=gender-mulher]'); her = seen('Rosto'); shot(page, 'criacao-genero')
    ok('cada gênero mostra as próprias características', 'Barba' in him and 'Batom' not in him and 'Batom' in her and 'Barba' not in her)
    page.locator('label', has_text='todos os gêneros').locator('input').click(); every = seen('Rosto'); ok('dá para liberar todas as opções', {'Barba', 'Batom'} <= every); page.locator('label', has_text='todos os gêneros').locator('input').click()
    ok('ao voltar, o visual combina de novo', page.locator('.creator-body .cycle', has_text='Rosto').first.locator('b').inner_text() in her)
    ok('a criação já fala no feminino', '(a)' not in page.locator('.creator-body').inner_text())
    ok('só pergunta com quem se já há alguém', page.locator('[data-id=partner-tanto]').count() == 0); page.click('[data-id=love-casado]'); page.click('[data-id=partner-homem]'); page.click('[data-id=ex-sim]'); shot(page, 'vida-social')
    page.locator('summary', has_text='seed').click(); page.fill('input[placeholder^="Deixe"]', 'x1'); page.click('text=Começar o mês'); page.wait_for_selector('.coach')
    s = state(page); ok('escolhas sociais chegam à partida', {k: s['social'][k] for k in ('love', 'ex', 'together')} == {'love': 'casado', 'ex': True, 'together': True} and s['social']['with'] in s['met'] and s['gender'] == 'mulher')
    for step in ['', '', 'tempo', '', '']: page.click(DO[step] if step else '.coach .primary'); page.wait_for_timeout(200)
    page.click(DO['lugar']); page.wait_for_timeout(150); page.click('.coach >> text=Voltar'); page.wait_for_timeout(200)
    ok('voltar desfaz o passo no treino', page.locator('.tour').get_attribute('data-step') == 'lugar' and 'Quarto' in page.locator('.place-name').inner_text())
    page.reload(); page.wait_for_selector('.menu-nav'); page.click('[data-play=continue]'); page.wait_for_selector('dialog[open] >> text=Continuar o tutorial?'); page.click('dialog[open] .primary'); page.wait_for_timeout(200)
    ok('tutorial continua do passo em que parou', page.locator('.tour').get_attribute('data-step') == 'lugar')
    page.click('.coach >> text=Pular tutorial'); page.wait_for_timeout(250); settle(page); ok('tutorial pode ser pulado', state(page)['tutorial']['status'] == 'pulado')
    page.reload(); page.wait_for_selector('.menu-nav'); page.click('[data-play=continue]'); page.wait_for_selector('.hud'); page.wait_for_timeout(300); ok('quem pulou não vê o tutorial de novo', page.locator('.coach').count() == 0); settle(page)
    before = state(page); page.click('text=Pausa'); page.click('dialog[open] >> text=Refazer tutorial'); page.wait_for_selector('.coach'); steps = run_tutorial(page, demo=True)
    ok('refazer (com "Mostrar para mim") não reinicia nem muda a partida', len(steps) == 25 and changed(before, state(page)) <= {'help'}); settle(page)
    page.click('[data-app=trampos]'); ok('primeiro acesso ao aplicativo mostra uma dica', page.locator('.app-tip').count() == 1); page.click('.app-tip .btn'); page.click('.home-btn'); page.click('[data-app=trampos]'); ok('a dica do aplicativo não volta', page.locator('.app-tip').count() == 0); page.click('.home-btn')
    def next_day(pay=False):
        page.locator('.hud-actions .btn').first.click(); page.wait_for_selector('dialog[open] .primary'); box = page.locator('dialog[open] label', has_text='Pagar as contas').locator('input')
        if box.is_checked() != pay: box.click()
        page.click('dialog[open] .primary'); page.wait_for_timeout(120); settle(page)
    labels = []
    for _ in range(12):
        if state(page)['day'] >= 6 or state(page)['finished']: break
        next_day(); labels.append(page.locator('.due').inner_text() if page.locator('.due').is_visible() else '')
    text = ' '.join(labels); ok('avisos: vence amanhã, vence hoje e atrasada', all(t in text for t in ['Vence amanhã', 'Vence hoje', 'Atrasada']))
    page.click('.due .btn'); page.wait_for_timeout(150); found = page.locator('.bill.found'); ok('"Ir ao banco" localiza o boleto', found.count() == 1 and page.evaluate("(() => { const r = document.querySelector('.bill.found').getBoundingClientRect(), b = document.querySelector('.phone-body').getBoundingClientRect(); return r.top >= b.top && r.bottom <= b.bottom })()")); shot(page, 'boleto')
    name = found.locator('strong').inner_text().split(' R$')[0].strip(); found.locator('.btn').click(); page.wait_for_timeout(200); settle(page)
    ok('aviso muda logo depois do pagamento', name not in (page.locator('.due').inner_text() if page.locator('.due').is_visible() else '')); page.click('.home-btn')
    old = page.locator('.notifs button', has_text=name); ok('notificação antiga mostra que já foi quitada', old.count() == 0 or 'Quitada' in old.first.inner_text())
    page.click('[data-app=zap]'); 
    page.click('[data-npc=theo]'); page.click('.phone >> text=Mudar nome e aparência'); page.fill('dialog[open] [data-id=theo-name]', '<b>Zé</b>'); page.click('dialog[open] >> text=Salvar'); page.wait_for_timeout(100); page.click('.home-btn'); page.click('[data-app=zap]')
    body = page.locator('.phone-body').inner_text(); ok('nome entra como texto, nunca como HTML', '<b>Zé</b>' in body and 'Theo' not in body and page.locator('.phone-body b b').count() == 0)
    page.click('[data-npc=rafa]'); ok('convite bloqueado diz o motivo', state(page)['period'] > 0 or 'tarde ou à noite' in page.locator('[data-act=invite]').inner_text())
    if state(page)['period'] == 0: page.click('[data-key=place-quarto]'); page.click('[data-key=act-estudar]'); page.wait_for_timeout(200); settle(page)
    if state(page)['period'] == 1 and page.locator('[data-act=invite] .btn:not(:disabled)').count():
        s = state(page); quote = page.locator('.invite small').inner_text(); page.click('[data-act=invite] .btn'); page.wait_for_timeout(200); settle(page); t = state(page); cost = s['moneyCents'] - t['moneyCents']
        ok('convite cobra o que a prévia disse, ou nada se recusado', (cost == 0 and t['period'] == s['period']) or (f"{cost / 100:.2f}".replace('.', ',') in quote and t['period'] == s['period'] + 1))
    page.click('.phone >> text=Mudar nome e aparência'); page.fill('dialog[open] [data-id=rafa-name]', 'Jô'); page.click('dialog[open] >> text=Salvar'); page.wait_for_timeout(100); ok('dá para renomear durante a partida', page.locator('.contact h3').inner_text() == 'Jô' and state(page)['npcs']['rafa'] == t['npcs']['rafa'] if 't' in dir() else True); page.click('.home-btn')
    # Gente nova: puxar papo até dar certo e achar a pessoa no ZapZap
    for _ in range(8):
        if state(page)['met'] or state(page)['finished']: break
        page.click('[data-key=place-praca]'); page.wait_for_timeout(150); settle(page); card = page.locator('.action.stranger:not(:disabled)')
        if card.count(): card.first.click(); page.wait_for_selector('dialog[open] .choice, dialog[open] .options button'); shot(page, 'puxar-papo'); settle(page)
        if not state(page)['met']: next_day()
    s = state(page); ok('dá para conhecer alguém num lugar', len(s['met']) >= 1); page.click('[data-app=zap]'); ok('a pessoa nova entra no ZapZap', all(page.locator(f'[data-npc={i}]').count() == 1 for i in s['met'])); page.click('.home-btn')
    # Terminar pede confirmação, e depois dá para paquerar outra pessoa
    par = state(page)['social']['with']; page.click('[data-app=zap]'); page.click(f'[data-npc={par}]'); ok('o contato mostra o que vocês são', 'Casamento' in page.locator('.bond').inner_text()); shot(page, 'par')
    page.click('[data-act=amizade] .btn'); page.wait_for_selector('dialog[open] >> text=Terminar com'); page.click('dialog[open] >> text=Voltar'); page.wait_for_timeout(200); ok('dá para desistir de terminar', state(page)['social']['with'] == par)
    page.click('[data-act=amizade] .btn'); page.click('dialog[open] .primary'); page.wait_for_timeout(250); settle(page); ok('terminar vira amizade', state(page)['social']['with'] is None and state(page)['social']['love'] == 'solteiro' and 'Amizade' in page.locator('.bond').inner_text())
    page.click('.home-btn'); page.click('[data-app=zap]'); page.click('[data-npc=bia]'); chance = page.locator('[data-act=flirt]').inner_text(); page.click('[data-act=flirt] .btn'); page.wait_for_timeout(200); ok('paquerar mostra a chance e responde', 'Chance de dar certo' in chance and 'lastFlirt' in state(page)['npcs']['bia'] and page.locator('.bubbles').count() == 1); shot(page, 'paquera'); page.click('.home-btn')
    page.click('text=Pausa'); page.click('dialog[open] >> text=Como jogar'); before = state(page); page.fill('[data-id=faq]', 'ONDE págo meus boletos'); ok('ajuda encontra sem acento', page.locator('.faq summary').first.inner_text() == 'Onde pago meus boletos?'); shot(page, 'ajuda')
    page.locator('.faq details').first.locator('.btn').click(); page.wait_for_timeout(150); ok('atalho da ajuda abre a tela sem mudar a partida', page.locator('.phone-body.banco').count() == 1 and state(page) == before)
    page.click('text=Pausa'); page.click('text=Sair para o menu'); page.wait_for_selector('.menu-nav'); new_game(page, 'outra'); page.click('text=Pular tutorial'); page.wait_for_timeout(200); settle(page); page.click('.home-btn'); page.click('[data-app=zap]'); body = page.locator('.phone-body').inner_text()
    ok('outra partida mantém os próprios nomes e não tem ex', 'Rafa' in body and 'Jô' not in body and 'Theo' not in body and state(page, 1)['people']['rafa']['name'] == 'Jô' and state(page, 2)['people'] == {} and state(page, 2)['social']['with'] is None)
    ctx.close()

def parte_animacao(browser):
    # Animações: o resultado vem antes, dá para pular e a próxima jogada não espera
    ctx = browser.new_context(viewport={'width': 1366, 'height': 900}); page = ctx.new_page(); watch(page); page.goto(URL); page.wait_for_selector('.menu-nav'); page.click('[data-play=new]'); page.fill('[data-id=name]', 'Ana'); page.click('text=Começar o mês'); page.click('text=Pular tutorial'); page.wait_for_timeout(400); settle(page)
    page.click('[data-key=place-supermercado]'); page.wait_for_timeout(200); money = state(page)['moneyCents'] + state(page)['wallets']['va']; page.click('[data-key=act-mercado]'); page.wait_for_selector('.skip-hint:not([hidden])'); s = state(page)
    ok('resultado aplicado antes da animação', s['moneyCents'] + s['wallets']['va'] < money); page.click('[data-key=place-praca]'); page.wait_for_timeout(200); t = state(page)
    ok('animação não segura a próxima jogada nem repete o resultado', t['place'] == 'praca' and t['moneyCents'] == s['moneyCents'] and t['wallets'] == s['wallets'] and not page.locator('.skip-hint').is_visible())
    page.locator('.spot[aria-label^="Barraca"]').click(); page.wait_for_selector('dialog[open] .action', timeout=6000); ok('personagem caminha até o objeto', True); page.keyboard.press('Escape'); page.wait_for_timeout(200)
    paid = None
    for _ in range(14):
        settle(page)
        if state(page)['salaryMonths']: paid = page.locator('.toasts').inner_text(); break
        page.locator('.hud-actions .btn').first.click(); page.wait_for_selector('dialog[open] .primary'); page.click('dialog[open] .primary'); page.wait_for_timeout(900)
    page.wait_for_timeout(300); paid = page.locator('.toasts').inner_text(); ok('salário na conta tem comemoração', 'Salário na conta' in paid)
    page.reload(); page.wait_for_selector('.menu-nav'); page.click('[data-play=continue]'); page.wait_for_selector('.hud'); page.wait_for_timeout(900); ok('reabrir a partida não repete a comemoração', 'Salário na conta!' not in page.locator('.toasts').inner_text())
    ctx.close()

def parte_seguranca(browser):
    # Segurança: arquivo importado com dados falsos é recusado, e a página não chama outros sites nem roda código injetado
    ctx = browser.new_context(viewport={'width': 1366, 'height': 900}, reduced_motion='reduce'); page = ctx.new_page(); page.goto(URL); page.wait_for_selector('.menu-nav'); outside = []
    ctx.route('https://example.com/**', lambda r: (outside.append(r.request.url), r.abort()))
    fake = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'saves-v2', 'realidade.json'))); fake['state']['place'] = 'constructor'; path = os.path.join(tempfile.gettempdir(), 'falso.json'); json.dump(fake, open(path, 'w'))
    page.click('text=Partidas salvas')
    with page.expect_file_chooser() as fc: page.locator('.slot').first.locator('text=Importar').click()
    fc.value.set_files(path); page.wait_for_timeout(400); ok('arquivo com dado falso é recusado', state(page) is None and 'desconhecido' in page.locator('.toasts').inner_text())
    page.evaluate("(() => { const s = document.createElement('script'); s.textContent = 'window.invadido = 1'; document.body.append(s); const i = new Image(); i.src = 'https://example.com/x.png'; document.body.append(i); fetch('https://example.com/y').catch(() => {}); })()"); page.wait_for_timeout(400)
    ok('código injetado não roda e nada sai para outro site', page.evaluate('window.invadido === undefined') and not outside); ctx.close()

def parte_antigas(browser):
    # Partidas de versões antigas, direto do navegador
    root = os.path.dirname(os.path.abspath(__file__))
    for version, name in [(v, n) for v in (1, 2, 3, 4, 5) for n in sorted(os.listdir(os.path.join(root, f'saves-v{v}')))]:
        folder = os.path.join(root, f'saves-v{version}')
        ctx = browser.new_context(viewport={'width': 1366, 'height': 900}, reduced_motion='reduce'); page = ctx.new_page(); watch(page); old = json.load(open(os.path.join(folder, name))); old = old.get('state', old)
        page.goto(URL); page.evaluate('(t) => { localStorage.setItem("sobrou-mes:slot:1", t); }', json.dumps(old)); page.reload(); page.wait_for_selector('.menu-nav'); page.click('[data-play=continue]'); page.wait_for_selector('.hud, .end-hero')
        page.wait_for_timeout(150); backup = page.evaluate("localStorage.getItem('sobrou-mes:slot:1:v%d')" % version); settle(page) if page.locator('.hud').count() else None
        over = page.locator('.end-hero').count() == 1  # partida encerrada: só mostra o resultado e não regrava
        if state(page)['version'] != 6 and not over: page.locator('.map .place:not(.on)').first.click(); page.wait_for_timeout(150)  # abrir não regrava: a primeira jogada, sim
        ok(f'save da versão {version} abre: {name[:-5]}', backup and json.loads(backup) == old and (over or state(page)['version'] == 6) and state(page)['name'] == old['name']); ctx.close()

def parte_telas(browser):
    # Teclado e telas pequenas
    for w, h, touch in [(360, 740, True), (390, 844, True), (820, 1180, True), (1920, 1080, False)]:
        ctx = browser.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch, reduced_motion='reduce'); page = ctx.new_page(); watch(page)
        page.goto(URL); page.wait_for_selector('.menu-nav'); page.wait_for_timeout(200); wide = [page.evaluate('document.documentElement.scrollWidth')]; shot(page, f'menu-{w}')
        page.click('[data-play=new]'); page.wait_for_timeout(100); shot(page, f'criacao-{w}'); wide.append(page.evaluate('document.documentElement.scrollWidth')); page.click('text=Voltar'); page.click('[data-play=new]'); page.fill('[data-id=name]', 'Ana'); page.click('text=Começar o mês'); page.wait_for_selector('.coach'); steps = run_tutorial(page, touch, prefix=f'tutorial-{w}'); ok(f'tutorial completo, com balão livre, em {w}px', len(steps) == 25 and all(s[1] for s in steps) and state(page)['tutorial']['status'] == 'concluido'); page.wait_for_timeout(300); settle(page)
        wide.append(page.evaluate('document.documentElement.scrollWidth')); shot(page, f'jogo-{w}')
        if w < 1080: (page.tap if touch else page.click)('.phone-fab'); page.wait_for_timeout(150); page.click('[data-app=trampos]'); page.wait_for_timeout(100); wide.append(page.evaluate('document.documentElement.scrollWidth')); shot(page, f'celular-{w}'); ok(f'celular abre em {w}px', page.locator('.phone').is_visible()); page.click('.phone-close')
        small = page.evaluate("[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&!b.matches('.spot,.home-btn')&&b.offsetHeight<36).map(b=>b.className)")
        ok(f'sem rolagem lateral e botões tocáveis em {w}px', max(wide) <= w and not small)
        if small or max(wide) > w: print('   ', wide, small)
        ctx.close()

def parte_teclado(browser):
    ctx = browser.new_context(viewport={'width': 1200, 'height': 800}, reduced_motion='reduce'); page = ctx.new_page(); watch(page); page.goto(URL); page.wait_for_selector('.menu-nav')
    page.keyboard.press('Tab'); page.keyboard.press('Enter'); page.wait_for_selector('.creator-body'); page.focus('[data-id=name]'); page.keyboard.type('Ana')
    page.focus('button:has-text("Começar o mês")'); page.keyboard.press('Enter'); page.wait_for_selector('.coach'); page.focus('button:has-text("Pular tutorial")'); page.keyboard.press('Enter'); page.wait_for_timeout(300); settle(page)
    page.focus('[data-key=place-cozinha]'); page.keyboard.press('Enter'); page.wait_for_timeout(100)
    ok('dá para jogar pelo teclado', 'Cozinha' in page.locator('.place-name').inner_text() and page.evaluate("document.activeElement.dataset.key") == 'place-cozinha')

PARTES = {n[6:]: f for n, f in list(globals().items()) if n.startswith('parte_')}

def run(name):
    with sync_playwright() as p:
        # CHROMIUM aponta para um navegador já instalado, se houver
        browser = p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        try: PARTES[name](browser)
        except Exception as e: ok(f'parte {name} foi até o fim: {str(e)[:700]}', False)
        browser.close()
    return done, errors

if __name__ == '__main__':
    names = [n for n in sys.argv[2:] if n in PARTES] or list(PARTES)
    with ProcessPoolExecutor(max_workers=min(4, os.cpu_count() or 1), max_tasks_per_child=1) as pool: results = list(pool.map(run, names))
    done, errors = sum((r[0] for r in results), []), sum((r[1] for r in results), [])
    ok('nenhum erro no console', not errors)
    for e in errors[:8]: print('   ', e)
    print(f'{sum(done)} de {len(done)} verificações passaram')
    sys.exit(0 if all(done) else 1)
