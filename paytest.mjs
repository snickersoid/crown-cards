// Сундук, счёт и вскрытие. Игрок настоящий, из Телеграма: бесплатный пак и
// покупки гостям намеренно недоступны.
import { headersFor } from './tguser.mjs';
const B='http://127.0.0.1:3210';
const H=headersFor(900000100+Math.floor(Math.random()*9000), 'Сундук');
const j=async(p,b)=>(await fetch(B+p,{method:b?'POST':'GET',headers:H,body:b?JSON.stringify(b):undefined})).json();

console.log('старт сундука:', (await j('/api/collection')).chest);
const free=await j('/api/pack/free',{});
console.log('забрали бесплатный:', free.item ? free.item.pack : free.error);
let c=await j('/api/collection');
console.log('в сундуке:', c.chest.map(x=>x.pack+' ('+x.src+')'));
console.log('повторно:', (await j('/api/pack/free',{})).error);

const inv=await j('/api/pack/buy',{name:'Королевский'});
console.log('счёт:', inv.id, '·', inv.gram, 'GRAM · комментарий', inv.comment);
console.log('тот же счёт при повторе:', (await j('/api/pack/buy',{name:'Королевский'})).id===inv.id);
console.log('статус:', (await j('/api/pack/invoice/'+inv.id)).status);

const before=(await j('/api/collection')).total;
const op=await j('/api/pack/open',{itemId:c.chest[0].id});
console.log('вскрыли:', op.cards ? op.cards.map(x=>x.name+' '+x.tierName).join(', ') : op.error);
const after=await j('/api/collection');
console.log('карт', before, '->', after.total, '· сундук пуст:', after.chest.length===0);
console.log('повторное вскрытие:', (await j('/api/pack/open',{itemId:c.chest[0].id})).error);
console.log('вход в турнир:', (await j('/api/season/join',{})).gram, 'GRAM');
console.log('задания:', (await j('/api/tasks')).tasks.map(t=>t.title+' '+t.done+'/'+t.need).join(' · '));
