// Полный круг коллекции: открыть пак, сжечь лишнее в пыль, слить три в одну.
const B='http://127.0.0.1:3210';
const H={'Content-Type':'application/json','X-Guest':'coll-probe-'+Date.now()};
const j=async(p,b)=>(await fetch(B+p,{method:b?'POST':'GET',headers:H,body:b?JSON.stringify(b):undefined})).json();

let c=await j('/api/collection');
console.log('старт: карт', c.total, 'пыли', c.dust);

const pack=await j('/api/pack/open',{name:'Бесплатный'});
console.log('бесплатный пак:', pack.cards.map(x=>x.name+' ('+x.tierName+' #'+x.no+')').join(', '));
console.log('повторно сразу:', (await j('/api/pack/open',{name:'Бесплатный'})).error);
console.log('платный пак:', (await j('/api/pack/open',{name:'Королевский'})).error);

// Сжигаем три карты и смотрим пыль.
c=await j('/api/collection');
const burnIds=c.cards.filter(x=>x.tier===0).slice(0,3).map(x=>x.id);
const b1=await j('/api/collection/burn',{ids:burnIds});
console.log('сожгли 3 серых, пыли стало', b1.dust);

// Копим на слияние: покупаем две копии одной карты, чтобы стало три.
c=await j('/api/collection');
const target=c.cards.find(x=>x.tier===0).name;
const have=c.cards.filter(x=>x.name===target&&x.tier===0).length;
console.log('цель слияния:', target, '· есть копий', have);
// Пыль на покупку недостающих плюс на само слияние.
console.log('покупка без пыли:', (await j('/api/collection/buy',{name:target,tier:0})).error);
