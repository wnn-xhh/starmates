# Build a self-contained, current-user Windows x64 installer.
param([switch]$Preview,[string]$PreviewName='StarMates-Preview')
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$version = (Get-Content -Raw -Encoding UTF8 -LiteralPath (Join-Path $root 'package.json') | ConvertFrom-Json).version
$cacheDir = Join-Path $env:LOCALAPPDATA 'StarMates.BuildCache'
$buildBase = Join-Path $root '.build'
$work = Join-Path $buildBase ([Guid]::NewGuid().ToString('N'))
$payload = Join-Path $work 'payload'
$releaseDir = Join-Path $root 'release'
$null = [IO.Directory]::CreateDirectory($cacheDir)
$null = [IO.Directory]::CreateDirectory($payload)
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Get-Digest([string]$File) {
    $stream = [IO.File]::OpenRead($File)
    $algorithm = [Security.Cryptography.SHA256]::Create()
    try { return [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-','') }
    finally { $algorithm.Dispose(); $stream.Dispose() }
}
function Get-Archive([string]$Name, [string]$Url, [string]$Hash) {
    $target = Join-Path $cacheDir $Name
    if ((Test-Path -LiteralPath $target) -and (Get-Digest $target) -eq $Hash) { return $target }
    $tempFile = Join-Path $work $Name
    & curl.exe --fail --location --silent --show-error --retry 2 --output $tempFile $Url
    if ($LASTEXITCODE -ne 0 -or (Get-Digest $tempFile) -ne $Hash) {
        throw "Download or SHA-256 validation failed: $Name"
    }
    Copy-Item -LiteralPath $tempFile -Destination $target -Force
    return $target
}
function Copy-ZipFile($Zip, [string]$EntryName, [string]$Destination) {
    $entry = $Zip.GetEntry($EntryName)
    if (!$entry) { throw "Missing dependency file: $EntryName" }
    $null = [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($Destination))
    [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $Destination)
}
try {
    $nsisZip = Get-Archive 'nsis.zip' 'https://downloads.sourceforge.net/project/nsis/NSIS%203/3.11/nsis-3.11.zip' 'C7D27F780DDB6CFFB4730138CD1591E841F4B7EDB155856901CDF5F214394FA1'
    $nodeZip = Get-Archive 'node.zip' 'https://nodejs.org/dist/v22.23.5/node-v22.23.5-win-x64.zip' '4A191082E9706866830379D577D2CC8A50C776FCD9436A8D061B063ED0D9A0E3'
    $webZip = Get-Archive 'webview.zip' 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4314.35/microsoft.web.webview2.1.0.4314.35.nupkg' '90778DEB1B77E36292828B4B5833C9255C27533F40E0DDD55891AE718944EDC4'
    [IO.Compression.ZipFile]::ExtractToDirectory($nsisZip, $work)
    $app = Join-Path $payload 'app'
    $notices = Join-Path $payload 'licenses'
    $zip = [IO.Compression.ZipFile]::OpenRead($nodeZip)
    try {
        Copy-ZipFile $zip 'node-v22.23.5-win-x64/node.exe' (Join-Path $app 'node.exe')
        Copy-ZipFile $zip 'node-v22.23.5-win-x64/LICENSE' (Join-Path $notices 'Node-LICENSE.txt')
    } finally { $zip.Dispose() }
    $zip = [IO.Compression.ZipFile]::OpenRead($webZip)
    try {
        foreach ($dll in @('Microsoft.Web.WebView2.Core.dll','Microsoft.Web.WebView2.WinForms.dll')) {
            Copy-ZipFile $zip "lib/net462/$dll" (Join-Path $payload $dll)
        }
        Copy-ZipFile $zip 'runtimes/win-x64/native/WebView2Loader.dll' (Join-Path $payload 'WebView2Loader.dll')
        foreach ($name in @('LICENSE','NOTICE')) { Copy-ZipFile $zip "$name.txt" (Join-Path $notices "WebView2-$name.txt") }
    } finally { $zip.Dispose() }
    foreach ($name in @('server.mjs','migration.mjs','agents.mjs','antigravity.mjs','collector.mjs','exchange.mjs','price-sources.mjs','price-sync.mjs','package.json','watcher.mjs','office-service.mjs','state-engine.mjs','scan-worker.mjs','character-packs.mjs','tools.mjs')) {
        Copy-Item -LiteralPath (Join-Path $root $name) -Destination $app
    }
    foreach($name in @('bonds.mjs','episodes.mjs')){
        Copy-Item -LiteralPath (Join-Path $root $name) -Destination $app
    }
    $public = [IO.Directory]::CreateDirectory((Join-Path $app 'public')).FullName
    foreach($name in @('album.js','album.css','story-player.js')){
        Copy-Item -LiteralPath (Join-Path $root "public/$name") -Destination $public
    }
    Copy-Item -LiteralPath (Join-Path $root 'public/desk-layout.json') -Destination $public
    Copy-Item -LiteralPath (Join-Path $root 'public/sprite-mattes.json') -Destination $public
    foreach ($file in @('pairs.js','pair-scripts.js','duets.js','duet-cels.js','office-gestures-0.png','office-gestures-1.png','office-gestures-2.png','office-gestures-3.png','duet-handoff.png','duet-highfive.png','duet-tea.png','duet-snack.png','duet-join.png','duet-print.png')) {
        Copy-Item -LiteralPath (Join-Path $root "public/$file") -Destination $public
    }
    foreach ($i in 1..55) {
        Copy-Item -LiteralPath (Join-Path $root ("public/duet-pair-{0:D2}.png" -f $i)) -Destination $public
        foreach ($prefix in @('story-pair','keepsake')) {
            Copy-Item -LiteralPath (Join-Path $root ("public/$prefix-{0:D2}.png" -f $i)) -Destination $public
        }
    }
    $desks = Get-Content -LiteralPath (Join-Path $root 'public/desk-layout.json') -Raw | ConvertFrom-Json
    foreach ($role in $desks.PSObject.Properties.Name) {
        Copy-Item -LiteralPath (Join-Path $root "public/office-keys-$role.png") -Destination $public
    }
    foreach ($name in @('index.html','app.js','charts.js','icons.js','tool-icons.js','pricing.js','style.css','mark.svg','members.js','office.js','reactions.js','showcase.js','office.css','studio.css','sea.png','paging.js','workstations.png','office-shared.png','office-handheld.png','desk-helpers.png','desk-equipment.png','office-friends.png','office-devices.png','office-fantasy-v2.png','office-stories-v2.png','office-Grok-eclipse.png','office-props-0.png','office-props-1.png','office-props-2.png','office-props-3.png','office-pose-0.png','office-pose-1.png','office-pose-2.png','office-final-grok.png','office-final-claude.png','office-final-doubao.png')) {
        Copy-Item -LiteralPath (Join-Path $root "public/$name") -Destination $public
    }
    if (Test-Path -LiteralPath (Join-Path $root 'public/tool-icons')) {
        Copy-Item -Path (Join-Path $root 'public/tool-icons') -Destination $public -Recurse -Force
    }
    Copy-Item -LiteralPath (Join-Path $root 'CREDITS.md') -Destination $notices
    $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
    $icon = Join-Path $PSScriptRoot 'StarMates.ico'
    $versionSource = Join-Path $work 'Version.cs'
    [IO.File]::WriteAllText($versionSource, ('[assembly: System.Reflection.AssemblyVersion("{0}.0")][assembly: System.Reflection.AssemblyFileVersion("{0}.0")]' -f $version))
    $common = @('/nologo','/codepage:65001','/optimize+','/target:winexe','/platform:x64',"/win32icon:$icon",
        "/resource:$PSScriptRoot\update-key.xml,update-key.xml",'/r:System.Windows.Forms.dll')
    & $csc @common "/win32manifest:$PSScriptRoot\app.manifest" "/out:$payload\StarMates.exe" /r:System.Drawing.dll /r:System.Net.Http.dll /r:System.Web.Extensions.dll "/r:$payload\Microsoft.Web.WebView2.Core.dll" "/r:$payload\Microsoft.Web.WebView2.WinForms.dll" "$PSScriptRoot\StarMates.cs" "$PSScriptRoot\DesktopUpdate.cs" "$PSScriptRoot\UpdatePackage.cs" "$PSScriptRoot\Tray.cs" "$PSScriptRoot\PetWindow.cs" "$PSScriptRoot\OfficeFloor.cs" "$PSScriptRoot\Characters.cs" "$PSScriptRoot\DeskHelpers.cs" "$PSScriptRoot\OfficeTeam.cs" "$PSScriptRoot\DeskShift.cs" $versionSource
    if ($LASTEXITCODE -ne 0) { throw 'Desktop launcher compilation failed.' }
    if ($Preview) {
        if($PreviewName -notmatch '^StarMates-[a-zA-Z0-9.-]+$'){throw 'Invalid preview name'}
        $target = Join-Path $releaseDir $PreviewName
        $null = [IO.Directory]::CreateDirectory($target)
        [IO.File]::WriteAllText((Join-Path $payload 'preview.flag'), 'Local preview')
        Copy-Item -Path "$payload\*" -Destination $target -Recurse -Force
        Write-Output "Preview: $target\StarMates.exe"
        return
    }
    $webpZip = Get-Archive 'webp-1.5.0.zip' 'https://storage.googleapis.com/downloads.webmproject.org/releases/webp/libwebp-1.5.0-windows-x64.zip' 'E8FE3BC7EB09774E69261A42BF9FA8A37AB5F3EECAAB199F6420E6F9E822090C'
    [IO.Compression.ZipFile]::ExtractToDirectory($webpZip, $work)
    $codec = Join-Path $work 'libwebp-1.5.0-windows-x64\bin'
    Copy-Item -Path "$PSScriptRoot\libwebp-*.txt" -Destination $notices
    $manifest = Join-Path $work 'installed-files.txt'
    $files = @(Get-ChildItem -LiteralPath $payload -File -Recurse | ForEach-Object { $_.FullName.Substring($payload.Length+1) })
    [IO.File]::WriteAllLines($manifest, [string[]]($files + @('Uninstall.exe','StarMates.Update.exe')))
    & $csc @common "/resource:$manifest,installed-files.txt" "/out:$payload\StarMates.Update.exe" "$PSScriptRoot\InstallUpdate.cs" "$PSScriptRoot\UpdatePackage.cs" $versionSource
    if ($LASTEXITCODE -ne 0) { throw 'Update helper compilation failed.' }
    $cleanup = Join-Path $work 'uninstall-files.nsh'
    $lines = @(Get-ChildItem -LiteralPath $payload -Recurse -File | ForEach-Object {
        'Delete "$INSTDIR\' + $_.FullName.Substring($payload.Length+1) + '"'
    })
    $lines += @(Get-ChildItem -LiteralPath $payload -Recurse -Directory | Sort-Object { $_.FullName.Length } -Descending | ForEach-Object {
        'RMDir "$INSTDIR\' + $_.FullName.Substring($payload.Length+1) + '"'
    })
    [IO.File]::WriteAllLines($cleanup, [string[]]$lines, [Text.Encoding]::UTF8)
    # Keep PNG names in the update and uninstall manifests. Only compress the staged copies.
    $art = Join-Path $work 'art.nsh'
    $encoded = [IO.Directory]::CreateDirectory((Join-Path $cacheDir 'webp-1.5.0-q80-a85')).FullName
    $commands = foreach ($png in (Get-ChildItem -LiteralPath $public -File -Filter '*.png')) {
        if ($png.Name -notmatch '^[a-zA-Z0-9_.-]+$') { throw "Unexpected asset: $png" }
        $target = Join-Path $encoded ((Get-Digest $png.FullName) + '.webp')
        if (!(Test-Path -LiteralPath $target)) {
            $temp = Join-Path $work 'encoded.webp'
            & "$codec\cwebp.exe" -quiet -q 80 -alpha_q 85 -m 4 $png.FullName -o $temp
            if ($LASTEXITCODE -ne 0) { throw "Cannot pack $png" }
            Move-Item -LiteralPath $temp -Destination $target -Force
        }
        '!insertmacro DecodeArt "' + $target + '" "' + $png.Name + '"'
        Remove-Item -LiteralPath $png.FullName
    }
    [IO.File]::WriteAllLines($art, [string[]]$commands, [Text.Encoding]::UTF8)
    $name = "StarMates-Setup-$version-windows-x64.exe"
    $output = Join-Path $work $name
    & "$work\nsis-3.11\makensis.exe" /V2 /INPUTCHARSET UTF8 "/DAPP_VERSION=$version" "/DOUTPUT=$output" "/DICON_FILE=$icon" "/DPAYLOAD=$payload" "/DCLEANUP=$cleanup" "/DART=$art" "/DDECODER=$codec\dwebp.exe" "$PSScriptRoot\installer.nsi"
    if ($LASTEXITCODE -ne 0) { throw 'Installer compilation failed.' }
    if ((Get-Item -LiteralPath $output).Length -gt 128MB) { throw 'Installer exceeds the desktop updater limit.' }
    $null = [IO.Directory]::CreateDirectory($releaseDir)
    $release = Join-Path $releaseDir $name
    Copy-Item -LiteralPath $output -Destination $release -Force
    $digest = (Get-Digest $release).ToLowerInvariant()
    [IO.File]::WriteAllText("$release.sha256", "$digest  $name" + [Environment]::NewLine, [Text.Encoding]::ASCII)
    if (Test-Path -LiteralPath "$release.sha256.sig") { Remove-Item -LiteralPath "$release.sha256.sig" }
    $signingKey = Join-Path $env:LOCALAPPDATA 'StarMates.Release\signing-key.dpapi'
    # Existing release installations may still use the pre-rename directory.
    if (!(Test-Path -LiteralPath $signingKey)) {
        $signingKey = Join-Path $env:LOCALAPPDATA 'TokenScope.Release\signing-key.dpapi'
    }
    if (Test-Path -LiteralPath $signingKey) {
        Add-Type -AssemblyName System.Security
        $rsa = New-Object Security.Cryptography.RSACryptoServiceProvider ([Security.Cryptography.CspParameters]::new(24))
        $rsa.PersistKeyInCsp = $false
        try {
            $rsa.ImportCspBlob([Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($signingKey), $null, [Security.Cryptography.DataProtectionScope]::CurrentUser))
            if ($rsa.ToXmlString($false) -cne [IO.File]::ReadAllText((Join-Path $PSScriptRoot 'update-key.xml')).Trim()) {
                throw 'The signing key does not match the public update key.'
            }
            $signature = $rsa.SignData([IO.File]::ReadAllBytes("$release.sha256"), 'SHA256')
            [IO.File]::WriteAllBytes("$release.sha256.sig", $signature)
        } finally { $rsa.Dispose() }
    } else {
        Write-Warning 'Local build only. No release signing key is available for automatic updates.'
    }
    Write-Output "Installer: $release"
    Write-Output "SHA-256: $digest"
} finally {
    $resolved = (Resolve-Path -LiteralPath $work).Path
    if ([IO.Path]::GetDirectoryName($resolved) -eq $buildBase -and [IO.Path]::GetFileName($resolved) -match '^[a-f0-9]{32}$') {
        Remove-Item -Recurse -Force -LiteralPath $resolved
    }
}
