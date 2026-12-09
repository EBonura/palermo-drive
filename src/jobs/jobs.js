// The job modules of the director (src/jobs/mission-director.js, docs/missions-director.md): one file per new mission type, each loaded on its own so that one that fails
// leaves the others and the game alone. loadJobs(X) is called once by src/events/missions.js when the director exists; a module's default export is setup(X).
const MODULES = [
  () => import('./job-hit.js'),         // hit so many people
  () => import('./job-quiet.js'),       // the quiet job, by night in the worst quarters
  () => import('./job-delivery.js'),    // Tekkamancia deliveries
  () => import('./job-roadworks.js'),   // streets closed for works
  () => import('./job-pedalo.js'),      // the pedalò of Mondello
  () => import('./job-festino.js'),     // the Festino di Santa Rosalia
  () => import('./job-tour.js'),        // the Tour della Morte: three food stops for zio Fabri
  () => import('./job-wanderer.js'),    // the Sicilian Wanderer: a drive for his video, and back to do it again
  () => import('./job-uni.js'),         // the university jobs of Viale delle Scienze, most of them on foot
  () => import('./job-civic.js'),       // Senzu cìvicu: bad civic behaviour to slap right, on foot, anywhere
  () => import('./job-foot.js'),        // on foot: a pint at the pub, the steamed-up cars of Monte Pellegrino
  () => import('./job-sound.js'),       // the sound system for the Shakalab dancehall of Piazza Magione (src/streetlife/dancehall.js)
  () => import('./job-zsazsa.js'),      // Palermo perduta: Zsa Zsa, 2010 (a guitar to the battle of the bands)
  () => import('./job-sciarpi.js'),     // Sciaippi rosanero: ten Palermo scarves round the Barbera for Ninu râ Curva
];
export function loadJobs(X) {
  for (const load of MODULES) load().then(m => m.default(X)).catch(e => { if (X.params.has('debug')) console.warn('[missions] job module not loaded:', e && e.message); });
}
