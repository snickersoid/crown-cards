// Уровень карты должен доходить до стола, а взять в колоду можно только своё.
const B='http://127.0.0.1:3210';
const H={'Content-Type':'application/json','X-Guest':'tier-'+Date.now()};
const j=async(p,b)=>(await fetch(B+p,{method:b?'POST':'GET',headers:H,body:b?JSON.stringify(b):undefined})).json();

let c=await j('/api/collection');
console.log('старт:', c.total, 'карт');

// Пыль на слияние: сжигаем десяток карт Орды Сурмага, они для колоды Crownville не нужны.
const spare=c.cards.filter(x=>x.side==='walkers').slice(0,10).map(x=>x.id);
console.log('сожгли:', (await j('/api/collection/burn',{ids:spare})).dust, 'пыли');

c=await j('/api/collection');
const three=c.cards.filter(x=>x.name==='Пехотинец'&&x.tier===0).slice(0,3).map(x=>x.id);
const m=await j('/api/collection/merge',{ids:three});
console.log('слияние:', m.error || (m.card.name+' '+m.card.tierName+' сила '+m.card.power+' (база '+m.card.base+')'));

// Собираем колоду из того, что есть, включая зелёного Пехотинца.
c=await j('/api/collection');
const used={}, pick=[];
// Генералов ровно четыре, поэтому берём их первыми, потом всё остальное.
const order=c.cards.slice().sort((a,b)=>((b.kind==='general')-(a.kind==='general'))||(b.tier-a.tier));
for(const x of order){
  if(x.side!=='crown'&&x.side!=='any') continue;
  const max=x.kind==='unit'?3:1;
  const n=used[x.name]||0;
  if(n>=max) continue;
  if(x.kind==='general'&&pick.filter(p=>p.kind==='general').length>=4) continue;
  used[x.name]=n+1; pick.push(x);
  if(pick.length>=30) break;
}
console.log('колода:', pick.length, 'карт · генералов', pick.filter(p=>p.kind==='general').length,
  '· с уровнем', pick.filter(p=>p.tier>0).length);
const body=pick.map(p=>({name:p.name,tier:p.tier}));
console.log('сохранение:', (await j('/api/deck',{side:'crown',cards:body})).error || 'ок');

// Чужого уровня в коллекции нет, такую колоду принимать нельзя.
const fake=body.slice(); fake[0]={name:fake[0].name,tier:4};
console.log('оранжевая, которой нет:', (await j('/api/deck',{side:'crown',cards:fake})).error);

const g=await j('/api/new',{side:'crown'});
const all=[...g.you.hand];
const green=all.find(x=>x.tier>0);
console.log('в партии:', green ? (green.name+' уровень '+green.tier+' сила '+green.power) : 'зелёная пока в колоде, не в руке');
console.log('всего карт в партии:', g.you.hand.length + g.you.deck);
