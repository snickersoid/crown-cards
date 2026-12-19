import t2,os,json
from playwright.sync_api import sync_playwright
t2.os.makedirs('shots',exist_ok=True)
posts=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    for th in ['std','crown']:
        ctx=b.new_context(viewport=t2.VP['portrait'],device_scale_factor=2,has_touch=True); pg=ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.add_init_script("window.Telegram={WebApp:{initData:'mock',initDataUnsafe:{user:{id:<ADMIN_TG_ID>}},ready(){},expand(){},onEvent(){},isVersionAtLeast(){return false},safeAreaInset:{top:0}}};localStorage.setItem('cc_p2_set',JSON.stringify({theme:'%s',snd:false}));"%th)
        pg.route('**/telegram-web-app.js',lambda r:r.fulfill(body='',content_type='text/javascript'))
        holder={'v':t2.view(t2.SC['mine_call'])}
        def api(r):
            if r.request.method=='POST': posts.append((r.request.url.split('/')[-1],r.request.post_data))
            r.fulfill(json=holder['v'])
        pg.route('**/api/tavern/**',api)
        import mimetypes
        def loc(r):
            u=r.request.url.split('?')[0]; rel=(u.split('/tavern-po4zvhf6/')[1] if '/tavern-po4zvhf6/' in u else '') or 'index.html'
            f=os.path.join(t2.HERE,rel)
            if (rel in t2.LOCAL or rel.startswith('p2/')) and os.path.isfile(f):
                ct=mimetypes.guess_type(f)[0] or 'application/octet-stream'
                if rel.endswith('.js'): ct='text/javascript'
                r.fulfill(body=open(f,'rb').read(),content_type=ct)
            else: r.continue_()
        pg.route('**/tavern-po4zvhf6/**',loc)
        pg.goto(t2.BASE+'?online=poker&join=TEST1'); pg.wait_for_timeout(2200)
        # блокировка 350 мс: мгновенный клик не проходит
        posts.clear(); pg.evaluate("document.getElementById('p2bc').click()"); pg.wait_for_timeout(100); print(th,'клик сразу (должен быть заблокирован):',len(posts)==0 and 'ok' or 'FAIL',posts)
        pg.wait_for_timeout(600); pg.click('#p2bc'); pg.wait_for_timeout(400); print(th,'колл после блокировки:',posts)
        # слайдер и пресеты
        pg.goto(t2.BASE+'?online=poker&join=TEST1'); pg.wait_for_timeout(2200)
        pg.click('#p2presets .pz:nth-child(4)'); pg.wait_for_timeout(200); print(th,'после пресета:',pg.inner_text('#p2br'))
        pg.click('#p2presets .pz:nth-child(6)'); pg.wait_for_timeout(200); print(th,'ва-банк:',pg.inner_text('#p2br'))
        # опции
        pg.click('#p2opt'); pg.wait_for_timeout(300); pg.screenshot(path=f'shots/{th}_portrait_options.png')
        print(th,'errs',errs[:2]); ctx.close()
    b.close()
