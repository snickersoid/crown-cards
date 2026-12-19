import json,sys,os,mimetypes
from playwright.sync_api import sync_playwright
BASE='https://cards.crownville.online/play/tavern-po4zvhf6/'
HERE=os.path.dirname(os.path.abspath(__file__))
LOCAL={'index.html','index.js','poker2.js','poker2.css'}
def seat(name,stack,bet=0,**k):
    d=dict(name=name,stack=stack,bet=bet,bot=True); d.update(k); return d
def view(scn):
    N=scn.get('n',6)
    names=['Zarya','Кузнец','Трактирщик','Стражник','Ведьма','Пират','Эльф','Гном'][:N]
    seats=[seat(nm,1500-10*i) for i,nm in enumerate(names)]
    seats[0]['bot']=False; seats[0]['cards']=scn.get('mine',['8_c','K_s'])
    if scn.get('fold'): seats[min(2,N-1)]['folded']=True
    if scn.get('allin'): seats[N-1]['allin']=True
    if scn.get('sit'): seats[0]['sit']=True
    if scn.get('myfold'): seats[0]['folded']=True
    if scn.get('result') and N>3: seats[3]['cards']=['Q_d',None]
    for i,b in scn.get('bets',{}).items():
        if int(i)<N: seats[int(i)]['bet']=b
    for i,s in enumerate(seats): s['pos']=''
    seats[1 if N>2 else 0]['pos']='BTN'
    if N>2: seats[2]['pos']='SB'; seats[3%N]['pos']='BB'
    need=scn.get('need',20)
    toAct=scn.get('toAct',0)
    h=dict(canShow=bool(scn.get('canShow')),turnTotal=10000,events=[],myTurn=toAct==0,canCheck=need<=0,toCall=need,minTo=scn.get('minTo',120 if need>=60 else 40),maxTo=1500,canRaise=True,button=1,
      presets=[{'key':k,'to':x,'amt':x} for k,x in [('1/3',120),('1/2',180),('2/3',240),('3/4',280),('pot',360),('allin',1500)]],street=scn.get('street','preflop'),board=scn.get('board',[]),pot=scn.get('pot',75),toAct=toAct,left=8000,need=need,min=scn.get('min',20),max=1480,
      log=['Раздача 12. Блайнды 10/20'],result=scn.get('result'),next=0)
    return dict(code='TEST1',game='poker',n=0,rev=1,seat=0,open=False,waiting=False,over=False,sb=10,bb=20,buyin=1500,host=True,fill=False,solo=False,money='chips',cap=0,gold={'g':0},
      sit=bool(scn.get('sit')),seats=seats,hand=None if scn.get('nohand') else h,tour=dict(fee=0,no=1,level=3,sb=25,bb=50,ante=0,nextSb=50,nextBb=100,nextAnte=0,next=32000,left=N,total=N,tables=1))
FLOP=['A_s','10_h','3_d']
RES=dict(winners=[{'seat':0,'amt':420}],shown=[{'seat':0,'cards':['8_c','K_s'],'name':'Фулл-хаус','win':True,'best':['K_h','K_d','K_s','8_h','8_c']},{'seat':3,'cards':['Q_d','J_d'],'name':'Старшая карта','win':False}])
RES0=dict(winners=[{'seat':0,'amt':420}],shown=[])
SC={
 'mine_check':dict(street='flop',board=FLOP,pot=240,need=0,bets={},min=20),
 'mine_call':dict(street='flop',board=FLOP,pot=240,need=60,bets={1:60},min=60),
 'idle_pre':dict(street='flop',board=FLOP,pot=240,need=60,bets={1:60},toAct=2),
 'sitout':dict(street='flop',board=FLOP,pot=240,need=60,bets={1:60},toAct=2,sit=True),
 'showdown_show':dict(street='river',board=['K_h','K_d','3_d','8_h','2_s'],pot=0,toAct=-1,result=RES0,need=0,canShow=True),
 'showdown':dict(street='river',board=['K_h','K_d','3_d','8_h','2_s'],pot=0,toAct=-1,result=RES,need=0),
}
SC['n8_flop']=dict(n=8,street='flop',board=FLOP,pot=240,need=60,bets={1:60,2:20,5:60},min=60,fold=True,allin=True)
SC['n7_turn']=dict(n=7,street='turn',board=FLOP+['8_h'],pot=300,need=0,bets={3:40},toAct=2)
SC['n8_showdown']=dict(n=8,street='river',board=['K_h','K_d','3_d','8_h','2_s'],pot=0,toAct=-1,result=RES,need=0)
VP={'portrait':dict(width=390,height=844),'p360':dict(width=360,height=640),'land':dict(width=844,height=390),'desk':dict(width=950,height=780)}
JS_RECTS='''()=>{const q=(s)=>[...document.querySelectorAll(s)].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x*10)/10,Math.round(r.y*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10]});
 return {bf:q('#p2bf'),bc:q('#p2bc'),br:q('#p2br'),pre:q('#p2strip .pre'),pz:q('#p2presets .pz'),rg:q('#p2rg'),amt:q('#p2amt'),mn:q('#p2mn'),pl:q('#p2pl'),acts:q('#p2acts'),strip:q('#p2strip')}}'''
JS_OV='''()=>{const R=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}};
 const ov=(a,b)=>a.x<b.x+b.w-1&&b.x<a.x+a.w-1&&a.y<b.y+b.h-1&&b.y<a.y+a.h-1;
 const out=[];const pl=[...document.querySelectorAll('#p2seats .pl')];
 const plates=pl.map(e=>({s:e.dataset.seat,r:R(e.querySelector('.plate'))}));
 const U=e=>{const rs=[...e.querySelectorAll('.pcs,.plate,.cb')].map(R).filter(r=>r.w>0);const x=Math.min(...rs.map(r=>r.x)),y=Math.min(...rs.map(r=>r.y)),X=Math.max(...rs.map(r=>r.x+r.w)),Y=Math.max(...rs.map(r=>r.y+r.h));return {x,y,w:X-x,h:Y-y}};
 const groups=pl.map(e=>({s:e.dataset.seat,r:U(e)}));
 const mid=(()=>{const rs=[...document.querySelectorAll('#p2board,.potmain')].map(R);const x=Math.min(...rs.map(r=>r.x)),y=Math.min(...rs.map(r=>r.y)),X=Math.max(...rs.map(r=>r.x+r.w)),Y=Math.max(...rs.map(r=>r.y+r.h));return {x,y,w:X-x,h:Y-y}})();
 for(let i=0;i<groups.length;i++){ if(ov(groups[i].r,mid)) out.push('group '+groups[i].s+' x board');
  for(let j=i+1;j<groups.length;j++) if(ov(groups[i].r,groups[j].r)) out.push('group '+groups[i].s+' x '+groups[j].s);}
 const me=document.querySelector('#p2seats .pl.me');
 if(me){const cs=[...me.querySelectorAll('.pcs .pc')].map(R);if(cs.length==2&&ov(cs[0],cs[1]))out.push('hero cards overlap');
  const cb=me.querySelector('.cb');if(cb&&cs.length){const b=R(cb);if(b.y<cs[0].y+cs[0].h-1)out.push('badge over cards')}}
 const t=document.querySelector('#p2tab').getBoundingClientRect();
 pl.forEach(e=>{const r=e.getBoundingClientRect();if(r.x<t.x-1||r.right>t.right+1||r.y<t.y-1||r.bottom>t.bottom+1)out.push('seat '+e.dataset.seat+' out of table')});
 return out}'''
def run(themes,vps,scns,rect_check=True,shots=True):
    allr={}; probs=[]
    with sync_playwright() as p:
        b=p.chromium.launch()
        for th in themes:
            for vn in vps:
                vp=VP[vn]
                ctx=b.new_context(viewport=vp,device_scale_factor=2 if vn!='desk' else 1,has_touch=vp['width']<900)
                pg=ctx.new_page(); errs=[]
                pg.on('pageerror',lambda e:errs.append(str(e)))
                pg.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)
                pg.add_init_script("window.Telegram={WebApp:{initData:'mock',initDataUnsafe:{user:{id:<ADMIN_TG_ID>}},ready(){},expand(){},onEvent(){},isVersionAtLeast(){return false},safeAreaInset:{top:0}}};localStorage.setItem('cc_p2_set',JSON.stringify({theme:'%s',snd:false}));"%th)
                pg.route('**/telegram-web-app.js',lambda r:r.fulfill(body='',content_type='text/javascript'))
                holder={}
                def api(r):
                    u=r.request.url
                    if '/api/tavern/' in u: r.fulfill(json=holder['v'])
                    else: r.continue_()
                def loc(r):
                    u=r.request.url.split('?')[0]; rel=(u.split('/tavern-po4zvhf6/')[1] if '/tavern-po4zvhf6/' in u else '') or 'index.html'
                    f=os.path.join(HERE,rel)
                    if (rel in LOCAL or rel.startswith('p2/')) and os.path.isfile(f):
                        ct=mimetypes.guess_type(f)[0] or 'application/octet-stream'
                        if rel.endswith('.js'): ct='text/javascript'
                        r.fulfill(body=open(f,'rb').read(),content_type=ct,headers={'Access-Control-Allow-Origin':'*'})
                    else: r.continue_()
                pg.route('**/api/tavern/**',api); pg.route('**/tavern-po4zvhf6/**',loc)
                for sn in scns:
                    sc=SC[sn] if isinstance(sn,str) else sn[1]; nm=sn if isinstance(sn,str) else sn[0]
                    holder['v']=view(sc)
                    pg.goto(BASE+'?online=poker&join=TEST1',wait_until='load'); pg.wait_for_timeout(2300)
                    if sc.get('click_pre'): pg.click('.pre[data-pre=cf]'); pg.wait_for_timeout(200)
                    if shots: pg.screenshot(path=f'shots/{th}_{vn}_{nm}.png')
                    r=pg.evaluate(JS_RECTS); allr[(th,vn,nm)]=r
                    ov=pg.evaluate(JS_OV)
                    if ov: probs.append((th,vn,nm,ov))
                    if errs: probs.append((th,vn,nm,'JS:'+str(errs[:2]))); errs.clear()
                ctx.close()
        b.close()
    return allr,probs
if __name__=='__main__':
    a=sys.argv[1:]
    themes=['std','crown'] if 'both' in a or not a else [x for x in a if x in('std','crown')]
    vps=[x for x in a if x in VP] or list(VP)
    scn=[x for x in a if x in SC] or list(SC)
    os.makedirs('shots',exist_ok=True)
    allr,probs=run(themes,vps,scn)
    # тест неподвижности: по каждой теме и окну все состояния дают одинаковые координаты
    bad=0
    for th in themes:
        for vn in vps:
            keys=[k for k in allr if k[0]==th and k[1]==vn]
            ref=allr[keys[0]]
            for k in keys[1:]:
                for el_,v in allr[k].items():
                    if v!=ref[el_]: bad+=1; print('MOVED',k,el_,v,'vs',ref[el_])
    print('RECTS:',len(allr),'states; moved elements:',bad)
    for pr in probs: print('PROB',pr)
