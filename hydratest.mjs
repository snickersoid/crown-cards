// Сверка Гидр на настоящем держателе: кошелёк с двумя NFT.
// В конце обязательно отпускаем закрепления, чтобы не занять их пробником.
const B='http://127.0.0.1:3210';
const H=(g)=>({'Content-Type':'application/json','X-Guest':g});
const j=async(g,p,b)=>(await fetch(B+p,{method:b?'POST':'GET',headers:H(g),body:b?JSON.stringify(b):undefined})).json();
const REAL='UQBeKX26hJHa_bpGNdCFv2K8VBkWuSJp654xr4r0BhD-gUg8';
const EMPTY='UQDszrEa-bP6fjXYXJVIy4PU0t_ySETGishmwSrnfiTzMB-L';

console.log('кривой адрес:', (await j('h1','/api/wallet',{address:'не адрес'})).error);
const r1=await j('h1','/api/wallet',{address:REAL});
console.log('первый привязал:', 'Гидр', r1.hydras, '· уровень', r1.nft, '· лига', r1.league);
console.log('профиль:', JSON.stringify((await j('h1','/api/me')).league));

// Второй аккаунт с тем же кошельком: закрепления уже заняты, лига не даётся.
const r2=await j('h2','/api/wallet',{address:REAL});
console.log('твинк с тем же кошельком:', 'своих Гидр', r2.hydras, '· занято другим', r2.taken, '· лига', r2.league);

// Отпускаем: перепривязываем на кошелёк без Гидр.
const r3=await j('h1','/api/wallet',{address:EMPTY});
console.log('после перепривязки:', 'Гидр', r3.hydras, '· лига', r3.league);
const r4=await j('h2','/api/wallet',{address:REAL});
console.log('теперь второй может забрать:', 'Гидр', r4.hydras, '· лига', r4.league);
const r5=await j('h2','/api/wallet',{address:EMPTY});
console.log('и его тоже отпустили:', 'Гидр', r5.hydras, '· лига', r5.league);
