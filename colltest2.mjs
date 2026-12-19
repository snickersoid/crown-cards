// Доводим до слияния: копим пыль сжиганием, набираем три одинаковые карты.
const B='http://127.0.0.1:3210';
const H={'Content-Type':'application/json','X-Guest':'merge-probe-'+Date.now()};
const j=async(p,b)=>(await fetch(B+p,{method:b?'POST':'GET',headers:H,body:b?JSON.stringify(b):undefined})).json();

await j('/api/collection');
await j('/api/pack/open',{name:'Бесплатный'});
let c=await j('/api/collection');

// Копим пыль: сжигаем всё, что есть больше чем в одном экземпляре сверх нужного.
const byName={};
for(const x of c.cards){ if(x.tier===0) (byName[x.name]=byName[x.name]||[]).push(x); }
let trio=Object.values(byName).find(a=>a.length>=3);
if(!trio){
  // Не набралось само: докупаем недостающие копии за пыль.
  const need=Object.values(byName).sort((a,b)=>b.length-a.length)[0];
  const burnIds=c.cards.filter(x=>!need.some(n=>n.id===x.id)).slice(0,45).map(x=>x.id);
  const b1=await j('/api/collection/burn',{ids:burnIds});
  console.log('сожгли', burnIds.length, 'карт, пыли', b1.dust);
  while(true){
    const r=await j('/api/collection/buy',{name:need[0].name,tier:0});
    if(r.error){ console.log('покупка остановлена:', r.error); break; }
    const cc=await j('/api/collection');
    const n=cc.cards.filter(x=>x.name===need[0].name&&x.tier===0).length;
    if(n>=3) break;
  }
  c=await j('/api/collection');
  trio=c.cards.filter(x=>x.name===need[0].name&&x.tier===0);
}
// Пыль на само слияние: сжигаем дюжину карт, не участвующих в тройке.
const spare=(await j('/api/collection')).cards.filter(x=>!trio.some(t=>t.id===x.id)).slice(0,12).map(x=>x.id);
const bd=await j('/api/collection/burn',{ids:spare});
console.log('сожгли на пыль:', spare.length, 'карт, пыли', bd.dust);
console.log('к слиянию:', trio[0].name, '· копий', trio.length,
  '· номера', trio.slice(0,3).map(x=>'#'+x.no).join(' '));
const ids=trio.slice(0,3).map(x=>x.id);
console.log('слияние двух карт:', (await j('/api/collection/merge',{ids:ids.slice(0,2)})).error);
const m=await j('/api/collection/merge',{ids});
if(m.error) console.log('слияние:', m.error);
else console.log('получилось:', m.card.name, m.card.tierName, 'сила', m.card.power,
  '(база '+m.card.base+') номер #'+m.card.no, '· пыли осталось', m.dust);
const fin=await j('/api/collection');
console.log('итого карт', fin.total, '· уникальных', fin.unique);
