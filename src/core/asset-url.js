// Where assets/ is, as an address: one level further up in the source tree (src/core/, the browser loading the modules as they are) than in the production bundle (js/app.js).
// __PD_PROD__ is defined by tools/build/build.mjs; every module that fetches a file of assets/ builds its address here, so moving a module to another folder changes nothing.
export const assetUrl = p => new URL((typeof __PD_PROD__ !== 'undefined' ? '../assets/' : '../../assets/') + p, import.meta.url).href;
