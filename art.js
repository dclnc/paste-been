// Small line illustrations built from scalable paths, with no external imagery.
function artwork(viewBox, contents, style='') {
  return `<svg class="art ${style}" viewBox="${viewBox}" fill="none" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${contents}</svg>`;
}
function series(n, draw) {
  return Array.from({length:n}, (_,i)=>draw(i)).join('');
}
// Sunset, ridges and water. Each ridge has a seeded, slightly irregular skyline.
function landscape(seed) {
  let state=seed+47;
  const random=()=> (state=state*16807%2147483647)/2147483647;
  const inks = [
    ['#eddfc3','#d95c32','#d59c74','#ad6545','#733a32','#4d302c'],
    ['#e4e4d5','#da914e','#9ab4b6','#64868f','#365362','#1d3640'],
    ['#eae1c2','#ed9d34','#b6ac7c','#747e53','#465d4d','#213832'],
    // Autumn (seed 6) has its own golden palette rather than repeating Sunset's.
    ['#f0e2c2','#d98a2b','#d2a86a','#a9703a','#7a4526','#4a2c1d']
  ][seed===6?3:seed%3];
  const [sky,sun]=inks;
  const cx=220+random()*360;
  // Two decimals are far finer than a pixel here and keep the markup short.
  const at=n=>Math.round(n*100)/100;
  let drawing=`<rect width="800" height="200" fill="${sky}"/><g class="sun"><circle cx="${cx}" cy="87" r="49" fill="${sun}"/>`;
  drawing+=`<g class="rays" stroke="${sun}" opacity=".32" stroke-width=".65">${series(11,i=>`<circle cx="${cx}" cy="87" r="${56+i*7}"/>`)}</g></g>`;
  drawing+=`<path stroke="${sun}" opacity=".21" stroke-width=".8" d="${series(110,()=>`M${at(random()*800)} ${at(random()*110)}h${at(random()*45)}`)}"/>`;
  for(let k=0;k<4;k++) {
    let path='M0 200', trees='';
    for(let x=0;x<=800;x+=2) {
      const phase=seed*11+k*3;
      const y=Math.round(121+21*k-Math.abs(x-cx)*.116+Math.sin(x/73+phase)*19+Math.sin(x/32+k)*6+Math.sin(x/6+k)*1.4+random()*3);
      path+=`L${x} ${y}`;
      if(k>=2 && (x>cx+105 || x<cx-115)) {
        const h=random()**3*(k===3?48:16)+2;
        trees+=`M${x} ${at(y-h)}l${at(h*.17)} ${at(h+5)}h-${at(h*.34)}Z`;
      }
    }
    drawing+=`<path class="ridge ridge-${k}" fill="${inks[k+2]}" d="${path}L800 200Z${trees}"/>`;
    if(k===1) {
      drawing+=`<path fill="${inks[2]}" d="M0 147H800V200H0Z"/>`;
      // Ripples of nearly the same strength share one path: 12 elements rather than 140.
      const ripples=Array(12).fill('');
      for(let i=0;i<140;i++) {
        const strength=Math.floor(random()*12);
        ripples[strength]+=`M${at(cx+(random()-.5)*335)} ${at(147+random()*48)}h${at(random()*37)}`;
      }
      drawing+=`<g class="reflections" stroke="${sun}">${series(12,i=>`<path opacity="${at(i*.05+.025)}" d="${ripples[i]}"/>`)}</g>`;
    }
  }
  drawing+='<g class="flock">'+series(5,i=>`<path d="M${cx-134+i*19} ${50+Math.cos(i*4)*13}q6 0 8 4q2 -5 8 -6" stroke="${inks[5]}" stroke-width="1.3"/>`)+'</g>';
  return artwork('0 0 800 200', drawing,'landscape');
}
