// Create a portable copy without duplicating the maintained calculation source.
const fs=require("node:fs");
const read=file=>fs.readFileSync(__dirname+"/"+file,"utf8");
const html=read("index.html")
  .replace('<script src="core.js?v=1.4"></script>',()=>'<script>window.paperWeather='+read("wx.json")+';\n'+read("core.js")+'</script>')
  .replace('<script src="app.js?v=1.5"></script>',()=>'<script>'+read("app.js")+'</script>')
  .replace('<link rel="stylesheet" href="studio.css">',()=>'<style>'+read('studio.css')+'</style>')
  .replace('<script src="studio.js"></script>',()=>'<script>'+read('studio.js')+'</script>')
  .replace(/<link [^>]*fonts\.google[^>]*>/g,"");
fs.writeFileSync(process.argv[2]||"RoofScreen.html",html);
