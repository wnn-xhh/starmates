param([string]$PreviewName='StarMates-Phase7')
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$preview=Join-Path $root "release/$PreviewName"
$out=Join-Path $root '.build/recovery'
$app=[IO.Directory]::CreateDirectory((Join-Path $out 'app')).FullName
Copy-Item -LiteralPath "$preview/app/node.exe" -Destination $app -Force
Copy-Item -Path "$preview/*.dll","$preview/preview.flag" -Destination $out -Force
[IO.File]::WriteAllText("$app/count","0")
@'
import http from 'node:http';
import fs from 'node:fs';
const boot=Number(fs.readFileSync('count','utf8'))+1;
fs.writeFileSync('count',String(boot));
let streams=0;
const server=http.createServer((req,res)=>{
  if(req.url!=='/api/live'){res.end('{}');return;}
  const n=++streams;
  const data={packsVersion:boot*10+n,settings:{area:'fixed',mode:'normal',enabled:true,size:50,opacity:100},
    pets:[{id:'gpt',name:'GPT',color:'#5584ef',status:'idle',action:'',line:''}]};
  res.writeHead(200,{'Content-Type':'text/event-stream'});
  res.write('data: '+JSON.stringify(data)+'\n\n');
  // Stream 2 waits for the power broadcast, stream 3 stays open but stops heartbeats.
  if(boot===1&&(n===2||n===3))return;
  setTimeout(()=>boot===1&&n===1?res.end():process.exit(13),900);
});
server.listen(0,'127.0.0.1',()=>console.log('StarMates  http://127.0.0.1:'+server.address().port));
process.stdin.on('end',()=>process.exit(0)).resume();
'@ | Set-Content -LiteralPath "$app/server.mjs" -Encoding UTF8
$files='StarMates','DesktopUpdate','UpdatePackage','Tray','PetWindow','OfficeFloor','Characters','DeskHelpers','OfficeTeam','DeskShift','tests/Recovery' | ForEach-Object {Join-Path $root "desktop/$_.cs"}
$compiler="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
& $compiler /nologo /codepage:65001 /target:exe /main:Recovery /platform:x64 "/out:$out/Recovery.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Net.Http.dll /r:System.Web.Extensions.dll "/r:$out/Microsoft.Web.WebView2.Core.dll" "/r:$out/Microsoft.Web.WebView2.WinForms.dll" @files
if($LASTEXITCODE){throw 'Cannot compile recovery test'}
& "$out/Recovery.exe" --tray
if($LASTEXITCODE){throw 'Service recovery failed'}
