$ErrorActionPreference = 'Stop'
$generate = Join-Path $PSScriptRoot '../deploy/New-SenseNetSchemaPackage.ps1'
$fresh = & $generate
function Read-PackageManifest([string]$folder) {
    Get-Content -Raw -LiteralPath (Join-Path $folder 'schema-package.json') | ConvertFrom-Json
}
$manifest = Read-PackageManifest $fresh
if ($manifest.types.Count -ne 10 -or $manifest.mode -ne 'fresh') { throw 'Expected ten fresh types.' }
foreach ($type in $manifest.types) {
    if ($type.handler -notin @('SenseNet.ContentRepository.Folder','SenseNet.ContentRepository.GenericContent')) {
        throw 'Non-native handler.'
    }
}
$relative = 'deploy/package/Root/System/Schema/ContentTypes/GenericContent/Folder/Layout.xml'
$inputFile = Join-Path $fresh $relative
$upgrade = & $generate -ExistingLayoutCtd $inputFile
if ((Read-PackageManifest $upgrade).types.Count -ne 6) { throw 'Upgrade must not replace the base widget types.' }
if ((Get-FileHash $inputFile).Hash -ne (Get-FileHash (Join-Path $upgrade $relative)).Hash) { throw 'Layout changed.' }

$layout = [xml](Get-Content $inputFile -Raw)
$style = $layout.SelectSingleNode('//*[local-name()="Field" and @name="Stylesheets"]')
$fields = $style.ParentNode
[void]$fields.RemoveChild($style)
$legacy = Join-Path $fresh 'legacy.xml'
$layout.Save($legacy)
$added = & $generate -ExistingLayoutCtd $legacy
$result = [xml](Get-Content (Join-Path $added $relative) -Raw)
if ($result.SelectNodes('//*[local-name()="Field" and @name="Stylesheets" and @type="Reference"]').Count -ne 1) {
    throw 'Missing Layout.Stylesheets.'
}
[void]$fields.AppendChild($style)
$style.SetAttribute('type','ShortText')
$layout.Save($legacy)
try {
    & $generate -ExistingLayoutCtd $legacy
    throw 'Incompatible field was accepted.'
} catch {
    if ($_.Exception.Message -notlike 'Existing Stylesheets field differs*') { throw }
}
Write-Output 'Native package checks passed: fresh, preserved, upgraded, incompatible.'
