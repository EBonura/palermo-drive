const fs=require('node:fs'),path=require('node:path');
const modules=path.resolve(__dirname,'../build/node_modules');
const js=require(modules+'/esbuild').buildSync({entryPoints:[__dirname+'/face-preview.js'],nodePaths:[modules],bundle:true,minify:true,write:false}).outputFiles[0].text;
const html=fs.readFileSync(__dirname+'/face-preview.html','utf8')
 .replace(/url\(([\w-]+\.woff2)\)/g,(_,font)=>'url(data:font/woff2;base64,'+fs.readFileSync(__dirname+'/../../assets/ui/fonts/'+font).toString('base64')+')')
 .replace('/*BUNDLE*/',()=>js.replaceAll('</script','<\\/script'));
fs.writeFileSync(process.argv[2]||'/tmp/Facci-di-Palermo.html',html);
