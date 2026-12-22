$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$folder = [IO.Directory]::CreateDirectory((Join-Path $root '.build')).FullName
$compiler = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$exe = Join-Path $folder 'TrayMenuTest.exe'
& $compiler /nologo /codepage:65001 /nowarn:0067 /target:exe /platform:x64 "/out:$exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Net.Http.dll /r:System.Web.Extensions.dll "$root\desktop\Tray.cs" "$PSScriptRoot\TrayMenu.cs"
if ($LASTEXITCODE) { throw 'Cannot compile tray test' }
& $exe
if ($LASTEXITCODE) { throw 'Tray menu regression' }
& $exe exit
if ($LASTEXITCODE) { throw 'Shutdown regression' }
