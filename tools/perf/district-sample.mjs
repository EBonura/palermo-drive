// Round-robin dense unvisited streets across 2 km squares. "Unvisited"
// means no benchmark route intersects the tile. It says nothing about
// tile visibility in a neighbouring frame or about manual testing.
export function sampleStreets(gaps, limit) {
  const groups=new Map();
  for(const tile of gaps){
    if(!tile.candidate || !tile.startsInside) continue;
    const square=Math.floor(tile.x/4)+'_'+Math.floor(tile.z/4);
    if(!groups.has(square)) groups.set(square,[]);
    groups.get(square).push(tile);
  }
  const ranked=[];
  for(const group of groups.values()){
    group.sort((a,b)=>b.props+b.buildings-a.props-a.buildings || a.key.localeCompare(b.key));
    group.forEach((tile,rank)=>ranked.push({tile,rank}));
  }
  return ranked.sort((a,b)=>a.rank-b.rank ||
    b.tile.buildings+b.tile.props-a.tile.buildings-a.tile.props ||
    a.tile.key.localeCompare(b.tile.key)).slice(0,limit).map(({tile})=>tile.key);
}
