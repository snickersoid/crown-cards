// Собираем колоду из 28 карт с ровно четырьмя генералами и проверяем, что
// партия начинается именно ею, а не колодой по умолчанию из 30.
const B='http://127.0.0.1:3210';
const H={'Content-Type':'application/json','X-Guest':'deck-probe'};
const j=async(p,b)=>(await fetch(B+p,{method:b?'POST':'GET',headers:H,body:b?JSON.stringify(b):undefined})).json();

const meta=await j('/api/meta/cards');
const gens=meta.cards.filter(c=>c.kind==='general'&&c.side==='crown').map(c=>c.name);
const units=meta.cards.filter(c=>c.kind==='unit'&&c.side==='crown');
const cards=[...gens];
for(const u of units){ for(let i=0;i<Math.min(u.copies,3)&&cards.length<28;i++) cards.push(u.name); }
const specials=meta.cards.filter(c=>c.side==='any'&&c.kind!=='order').map(c=>c.name);
for(const s of specials){ if(cards.length<28) cards.push(s); }
console.log('собрано карт', cards.length, 'генералов', cards.filter(n=>gens.includes(n)).length);
console.log('сохранение:', JSON.stringify(await j('/api/deck',{side:'crown',cards})));
const m=await j('/api/new',{side:'crown'});
console.log('в партии: рука', m.you.hand.length, '+ колода', m.you.deck, '=', m.you.hand.length+m.you.deck);
console.log('у соперника по умолчанию:', m.foe.hand + m.foe.deck);
// Колода с пятью генералами должна отклоняться.
console.log('пять генералов:', JSON.stringify(await j('/api/deck',{side:'crown',cards:cards.concat([gens[0]])})));
