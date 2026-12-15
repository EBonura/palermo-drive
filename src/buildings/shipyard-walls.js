// Cantieri Navali, Palermo. Pale folded steel cladding, concrete plinths,
// roof lights and large assembly bays. Sources for shape and proportions:
// https://commons.wikimedia.org/wiki/File:Cantieri_navali_palermo.jpg
// https://aresdifesa.it/una-nave-supporto-fornita-da-fincantieri-alla-marina-militare/
// https://www.immobiliare.it/annunci/125967289/ (Via Utveggio, Brancaccio)
// Individual door positions and the paint scheme are illustrative.
export function paintAssemblyBay(g) {
  const fill = (x, y, w, h, colour) => { g.fillStyle = colour; g.fillRect(x, y, w, h); };
  const fade = (x, y, w, h, a, b) => {
    const grad = g.createLinearGradient(0, y, 0, y + h);
    grad.addColorStop(0, a); grad.addColorStop(1, b); fill(x, y, w, h, grad);
  };
  fade(0, 0, 128, 128, '#e6e3d9', '#aba89c');
  for (let x = 0; x < 128; x += 4) {
    fill(x, 0, 1, 128, '#584e464f');
    fill(x+1, 0, 1, 128, '#fffdf680');
  }
  fill(0, 0, 128, 4, '#535754');
  fade(0, 4, 128, 12, '#302b23a9', '#302b2300');
  // High ribbon glazing and raised mullions are broad enough to read
  // after mip filtering at the opposite end of the dry dock.
  for (const x of [3, 67]) {
    fill(x, 17, 58, 23, '#434745');
    fade(x+1, 19, 56, 18, '#354651', '#799499');
    for (let i = 0; i < 6; i++) {
      fill(x+1+i*9, 19, 2, 18, '#242f32');
      fill(x+3+i*9, 19, 1, 18, '#b6c0b3');
      if (i % 3 === 0) fill(x+4+i*9, 19, 6, 18, '#c1c9c632');
    }
    fill(x+1, 28, 56, 1.5, '#20333b');
    fill(x, 38, 58, 1, '#eee6cd');
    fade(x, 40, 58, 10, '#413b3075', '#413b3000');
  }
  for (const y of [53, 84]) {
    fill(0, y, 128, 2, '#706e65');
    fill(0, y+2, 128, 1, '#fffdef');
  }
  // Concrete kick wall with a faded oxide stripe and runoff marks.
  fade(0, 104, 128, 24, '#aca395', '#6a625b');
  fill(0, 99, 128, 5, '#9c4e35');
  for (let i = 0; i < 24; i++) {
    const x = (i*37)%127;
    fade(x, i%2 ? 40 : 104, 1+i%3, 5+(i*17)%21, '#77472b65', '#77472b00');
  }
  for (const x of [0, 62, 124]) {
    fill(x, 5, 4, 123, '#717675');
    fill(x, 5, 2, 123, '#dad9cd');
    fill(x+4, 5, 3, 123, '#49342135');
  }
  // Recessed sliding doors and inspection lights.
  fill(36, 59, 56, 69, '#252f32');
  for (let x = 40; x < 88; x += 12) {
    fade(x, 63, 11, 65, '#23363d', '#576868');
    fill(x, 65, 1, 63, '#b6bcae');
    fill(x+2, 91, 8, 7, '#162124');
    fill(x+2, 92, 8, 3, '#839997');
    for (let y = 70; y < 128; y += 9) fill(x+1, y, 10, 1, '#1f282a7a');
  }
  fill(31, 56, 66, 4, '#565854');
  fill(31, 56, 66, 1, '#f9eedb');
  fade(31, 60, 66, 10, '#131510b8', '#13151000');
  for (const x of [32, 92]) for (let y = 103; y < 128; y += 4) fill(x, y, 4, 4, y%8 === 7 ? '#372e26' : '#dfaf49');
  fill(104, 108, 10, 20, '#464c4a');
  fill(105, 109, 8, 18, '#66716b');
  fill(106, 111, 6, 4, '#223239');
  fill(108, 117, 4, 1, '#dcd6bc');
  for (let y = 74; y <= 83; y += 3) fill(12, y, 14, 2, '#424a49');
}

export function paintAssemblyRoof(g, white) {
  const fill = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  fill(0, 0, 128, 128, white ? '#dddcd5' : '#c8a789');
  for (let i = 0; i < 128; i += 8) {
    fill(i,0,2,128,'#53433365');
    fill(i+2,0,1,128,'#fffdec98');
  }
  for (const y of [15, 58, 101]) {
    fill(0, y, 128, 14, '#554f46');
    fill(0, y, 128, 2, '#fffceb');
    fill(0, y+3, 128, 8, white ? '#809097' : '#746e66');
    for (let x = 0; x < 128; x += 16) fill(x,y+2,2,10,'#e2ddcf');
  }
}
