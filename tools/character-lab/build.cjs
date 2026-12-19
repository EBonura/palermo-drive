const fs=require('fs'),path=require('path')
const modules=path.resolve(process.argv[2]||'tools/build/node_modules')
for(const name of ['creator','verify']){
 const verify=name==='verify'
 const js=require(modules+'/esbuild').buildSync({entryPoints:[__dirname+'/'+name+(verify?'.mjs':'.js')],loader:{'.png':'dataurl'},platform:verify?'node':'browser',bundle:true,nodePaths:[modules],minify:true,write:false}).outputFiles[0].text
 if(verify){Function('require',js)(require);continue}
 fs.writeFileSync(__dirname+'/'+name+'.html',fs.readFileSync(__dirname+'/'+name+'-template.html','utf8').replace('/*BUNDLE*/',()=>js.replaceAll('</script','<\\/script')))
}
