param([string]$Packs)
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
if(!$Packs){$Packs=Join-Path $root '.local/characters'}
$out=[IO.Directory]::CreateDirectory((Join-Path $root '.build')).FullName
$compiler="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$exe=Join-Path $out 'PetTaps.exe'
& $compiler /nologo /codepage:65001 /nowarn:0067 /target:exe /platform:x64 "/out:$exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Net.Http.dll /r:System.Web.Extensions.dll "$root\desktop\Tray.cs" "$root\desktop\PetWindow.cs" "$root\desktop\OfficeFloor.cs" "$root\desktop\Characters.cs" "$root\desktop\DeskHelpers.cs" "$root\desktop\OfficeTeam.cs" "$root\desktop\DeskShift.cs" "$PSScriptRoot\PetTaps.cs"
if($LASTEXITCODE){throw 'Cannot compile native tap tests'}
Push-Location $root
try{
    node --input-type=module -e "import fs from 'node:fs';import {members,workstations} from './public/members.js';import {reactions} from './public/reactions.js';fs.writeFileSync('.build/tap-members.json',JSON.stringify(Object.entries(members).map(([id,[name,color]])=>({id,name,color,desk:workstations[id].tile,status:'idle',model:'',action:'',line:'',tapLines:reactions[id].map(r=>r[1])}))));"
    if($LASTEXITCODE){throw 'Cannot prepare reactions'}
    & $exe "$out\tap-members.json" $Packs "$out\tap-native.png"
    if($LASTEXITCODE){throw 'Native tap tests failed'}
}finally{ Pop-Location }
