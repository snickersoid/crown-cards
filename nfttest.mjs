// Проверяем, что бонусы Гидр включаются в своей лиге и упираются в потолок.
const B='http://127.0.0.1:3210';
const H=(g)=>({'Content-Type':'application/json','X-Guest':g});
const j=async(g,p,b)=>(await fetch(B+p,{method:b?'POST':'GET',headers:H(g),body:b?JSON.stringify(b):undefined})).json();

for (const g of ['lg1','plain1']) {
  const me=await j(g,'/api/me');
  let s=await j(g,'/api/new',{side:'crown'});
  console.log(g, '· лига', me.league, '· Гидр', me.nft,
    '· замен в муллигане', s.you.mulliganLeft, '· лидер раз', s.you.leaderLeft);
  s=await j(g,'/api/'+s.id+'/mulligan',{uids:[]});
  let played=0, gained=0;
  for(let i=0;i<6&&!s.over;i++){
    if(!s.yourTurn) break;
    const u=s.you.hand.filter(c=>c.kind==='unit');
    if(!u.length) break;
    const c=u[0];
    const before=c.power;
    s=await j(g,'/api/'+s.id+'/move',{type:'play',uid:c.uid,line:c.line});
    const on=Object.values(s.you.board).flat().find(x=>x.uid===c.uid);
    if(on){ played++; gained += on.power-before; }
  }
  console.log('   выложено юнитов', played, '· суммарная прибавка к базе', gained);
}
