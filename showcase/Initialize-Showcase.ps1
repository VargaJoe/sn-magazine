[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$engine = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$settings = Join-Path $engine 'deploy/local/runtime/tavlat/import.json'
if (-not (Test-Path -LiteralPath $settings)) {
    & (Join-Path $engine 'deploy/local/start.ps1') -Showcase -SkipImport
}
$writer = (Get-Content -LiteralPath $settings -Raw | ConvertFrom-Json).repositoryWriter
if ($writer.url -ne 'http://127.0.0.1:51216' -or -not $writer.authentication.apiKey) {
    throw 'Expected the isolated local Távlat repository on port 51216.'
}
$headers = @{ apikey = $writer.authentication.apiKey }
$response = Invoke-WebRequest -Headers $headers -MaximumRedirection 0 -SkipHttpErrorCheck -Uri (
    $writer.url + "/OData.svc/Root/Content('Tavlat')?metadata=no&`$select=Id")
if ($response.StatusCode -eq 200) { throw 'Távlat already exists. The installer will not overwrite edits.' }
if ($response.StatusCode -ne 404) { throw "Cannot verify the local site root (HTTP $($response.StatusCode))." }

$schema = & (Join-Path $engine 'deploy/New-SenseNetSchemaPackage.ps1')
$sample = node (Join-Path $PSScriptRoot 'prepare-sample.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Could not generate the sample package.' }
foreach ($folder in @("$schema/deploy/package/Root", "$sample/types/Root", "$sample/content/Root", "$sample/pages/Root")) {
    & (Join-Path $engine 'deploy/import.ps1') -PATFile $settings -SourceFolder $folder -CreateOnly:($folder -eq "$schema/deploy/package/Root" -or $folder -eq "$sample/types/Root")
}
Write-Output 'Távlat imported into the isolated repository. Run npm run build:showcase and npm run preview:showcase.'
