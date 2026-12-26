param([string]$Packs,[switch]$Movie,[int]$Seconds=0,[ValidateRange(0,10)][int]$Page=0,[switch]$Benchmark)
$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
if(!$Packs){$Packs=Join-Path $root '.local/characters'}
$out=[IO.Directory]::CreateDirectory((Join-Path $root '.build/visits')).FullName
$compiler="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$exe=Join-Path $out 'Visits.exe'
$files='Tray','PetWindow','OfficeFloor','Characters','DeskHelpers','OfficeTeam','DeskShift','tests/PetTaps','tests/Visits'|ForEach-Object {Join-Path $root "desktop/$_.cs"}
& $compiler /nologo /codepage:65001 /nowarn:0067 /target:exe /main:Visits /platform:x64 "/out:$exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Net.Http.dll /r:System.Web.Extensions.dll @files
if($LASTEXITCODE){throw 'Cannot compile native visit tests'}
Push-Location $root
try{
    node desktop/tests/visits.mjs
    if($LASTEXITCODE){throw 'Cannot prepare visit fixtures'}
    $params=@("$out/fixtures.json",$Packs,$out)
    if($Benchmark){$params+='benchmark'}elseif($Seconds -gt 0){$params+=@('soak', $Seconds)}elseif($Page){$params+=@('page',$Page);if($Movie){$params+='movie'}}elseif($Movie){$params+='movie'}
    & $exe @params
    if($LASTEXITCODE){throw 'Visit tests failed'}
}finally{Pop-Location}
