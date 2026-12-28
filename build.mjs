import fs from "node:fs";
const read = path => fs.readFileSync(path, "utf8");
const script = `
${read("github.mjs")}
globalThis.xiaogitStandalone = async (url, signal) => {
  if (url === "/data.json") return ${read("public/data.json")};
  if (url === "/status") return {ready:false};
  const {pathname, searchParams} = new URL(url,"https://localhost");
  return github(pathname, searchParams, undefined, signal);
};
${read("public/app.js")}
`;
const html = read("public/index.html")
  .replace('网页版由 GitHub Pages 托管。','此单文件网页可在本机打开或由网站托管。')
  .replace(/<link rel="stylesheet" href="\/([a-z]+\.css)" data-suite \/>/g,(_,n)=>'<style>'+read('public/'+n)+'</style>')
  .replace(/<script src="\/([a-z]+\.js)" data-suite><\/script>/g,(_,n)=>'<script>'+read('public/'+n).replaceAll('</script','<\\/script')+'</script>')
  .replace(/<link rel="stylesheet" href="\/(reader|extras|favorites|bookshelf)\.css" \/>/g,(_,n)=>'<style>'+read('public/'+n+'.css')+'</style>')
  .replace(/<script src="\/(md|purify|format|account|research|reader|immersive|sync|favorites|bookshelf|releases|inbox)\.js"><\/script>/g,(_,n)=>{
    const asset = n==='md'?'node_modules/markdown-it/dist/browser/markdown-it.umd.min.js':n==='purify'?'node_modules/dompurify/dist/purify.min.js':'public/'+n+'.js';
    return '<script>'+read(asset).replaceAll('</script','<\\/script')+'</script>';
  })
  .replace('<link rel="stylesheet" href="/style.css" />',()=>'<style>'+read("public/style.css")+'</style>')
  .replace('<script src="/icons.js"></script>',()=>'<script>'+read("node_modules/lucide/dist/umd/lucide.min.js")+'</script>')
  .replace('<script type="module" src="/app.js"></script>',()=>'<script type="module">'+script.replaceAll('</script','<\\/script')+'</script>');
fs.mkdirSync("docs",{recursive:true});
const licenses = [read('LICENSE'),...['lucide','markdown-it','dompurify','entities','linkify-it','mdurl','argparse','uc.micro','punycode.js'].flatMap(n=>fs.readdirSync('node_modules/'+n).filter(file=>file.startsWith('LICENSE')).map(file=>n+'\n'+read('node_modules/'+n+'/'+file)))].join('\n');
fs.writeFileSync("docs/index.html",html+"\n<!--\n"+licenses.replace(/[ \t]+$/gm,'')+"\n-->\n");
for (const file of ["docs/LICENSE.txt","dsh/LICENSE","workbuddy/LICENSE","workbuddy/skills/xiaogit/LICENSE"]) fs.copyFileSync("LICENSE",file);
fs.copyFileSync("node_modules/lucide/LICENSE","docs/lucide-LICENSE.txt");

fs.copyFileSync("docs/index.html","workbuddy/skills/xiaogit/xiaogit.html");
fs.copyFileSync("docs/lucide-LICENSE.txt","workbuddy/skills/xiaogit/lucide-LICENSE.txt");
// NOTICE.md also documents native storage, permissions and migration. The
// shorter Web onboarding notice must never overwrite it during a build.
