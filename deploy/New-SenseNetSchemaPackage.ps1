[CmdletBinding()]
param(
    [ValidatePattern('^(HEAD|[0-9a-f]{40})$')]
    [string]$Revision = 'HEAD',
    [string]$ExistingLayoutCtd
)

# Export only versioned schema inputs. This command never contacts a repository server.
$ErrorActionPreference = 'Stop'
$engine = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$commit = git -C $engine rev-parse --verify "$Revision^{commit}"
if ($LASTEXITCODE -ne 0 -or $commit -notmatch '^[0-9a-f]{40}$') { throw 'Expected an available engine commit.' }
$revision = $commit

$schemaBase = 'deploy/package/Root/System/Schema/ContentTypes/GenericContent'
$layout = "$schemaBase/Folder/Layout"
$editorial = @(
    "$schemaBase/EditorialItem",
    "$schemaBase/EditorialCollection",
    "$schemaBase/EditorialMembership",
    "$schemaBase/Folder/EditorialAnnotation",
    "$schemaBase/Folder/Widget/WidgetContentCollection/WidgetMagazineSource"
)
$legacy = @(
    "$schemaBase/Folder/Widget",
    "$schemaBase/Folder/Widget/WidgetContentCollection",
    "$schemaBase/Folder/Widget/WidgetContentView",
    "$schemaBase/Folder/Widget/WidgetSimpleText"
)
$layoutSource = if ($ExistingLayoutCtd) { (Resolve-Path -LiteralPath $ExistingLayoutCtd).Path }
$variant = if ($layoutSource) { 'upgrade' } else { 'fresh' }
$types = @($layout) + $editorial
if (-not $layoutSource) { $types += $legacy }
$files = @($types | ForEach-Object { "$_.xml"; "$_.Content" })
$files += @('deploy/import.ps1', 'deploy/scripts/install-snio.ps1')

$work = Join-Path $engine 'temp/sensenet-schema'
New-Item -ItemType Directory -Force -Path $work | Out-Null
$output = Join-Path $work ("$variant-" + $revision.Substring(0, 12) + '-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Path $output | Out-Null
$archive = Join-Path $output 'package.tar'
& git -C $engine archive --format=tar "--output=$archive" $revision -- @files
if ($LASTEXITCODE -ne 0) { throw 'Could not export the schema from the pinned Git objects.' }
& tar -xf $archive -C $output
if ($LASTEXITCODE -ne 0) { throw 'Could not extract the schema archive.' }
Remove-Item -LiteralPath $archive

$namespace = 'http://schemas.sensenet.com/SenseNet/ContentRepository/ContentTypeDefinition'
function Read-Ctd([string]$file) {
    $settings = [System.Xml.XmlReaderSettings]::new()
    $settings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
    $reader = [System.Xml.XmlReader]::Create($file, $settings)
    try {
        $ctd = [System.Xml.XmlDocument]::new()
        $ctd.PreserveWhitespace = $true
        $ctd.Load($reader)
        if ($ctd.DocumentElement.LocalName -cne 'ContentType' -or $ctd.DocumentElement.NamespaceURI -cne $namespace) { throw "Invalid content type document: $file" }
        return ,$ctd
    } finally { $reader.Dispose() }
}
function Select-CtdNodes($document, [string]$query) {
    $ns = [System.Xml.XmlNamespaceManager]::new($document.NameTable)
    $ns.AddNamespace('ctd', $namespace)
    return @($document.SelectNodes($query, $ns))
}

$nativeHandlers = @{
    EditorialItem = 'SenseNet.ContentRepository.GenericContent'
    EditorialCollection = 'SenseNet.ContentRepository.GenericContent'
    EditorialMembership = 'SenseNet.ContentRepository.GenericContent'
    EditorialAnnotation = 'SenseNet.ContentRepository.Folder'
    WidgetMagazineSource = 'SenseNet.ContentRepository.Folder'
}
function Write-Metadata([string]$file, $metadata) {
    [IO.File]::WriteAllText($file, (($metadata | ConvertTo-Json -Depth 6) + [Environment]::NewLine), [Text.UTF8Encoding]::new($false))
}

foreach ($type in $editorial) {
    $definitionFile = Join-Path $output "$type.xml"
    $metadataFile = Join-Path $output "$type.Content"
    $definition = Read-Ctd $definitionFile
    $name = $definition.DocumentElement.GetAttribute('name')
    $handler = $nativeHandlers[$name]
    if (-not $handler) { throw "Unexpected editorial definition: $name" }
    $definition.DocumentElement.SetAttribute('handler', $handler)
    if ($name -ceq 'EditorialMembership') {
        # Keep the public 'Item' field. The distinct slot avoids the native CLR indexer.
        $binding = @(Select-CtdNodes $definition '/ctd:ContentType/ctd:Fields/ctd:Field[@name="Item"]/ctd:Bind[@property="EditorialItemReference"]')
        if ($binding.Count -ne 1) { throw 'Missing native-compatible Item storage binding.' }
        $description = @(Select-CtdNodes $definition '/ctd:ContentType/ctd:Description')
        $description[0].InnerText = 'An item/collection relation. Position and number belong to this relation.'
    }
    $definition.Save($definitionFile)
    $metadata = Get-Content -LiteralPath $metadataFile -Raw | ConvertFrom-Json
    $metadata.Fields.HandlerName = $handler
    Write-Metadata $metadataFile $metadata
}

$layoutFile = Join-Path $output "$layout.xml"
$engineLayout = Read-Ctd $layoutFile
$styleField = @(Select-CtdNodes $engineLayout '/ctd:ContentType/ctd:Fields/ctd:Field[@name="Stylesheets"]')
if ($styleField.Count -ne 1) { throw 'The pinned Layout CTD must define exactly one Stylesheets field.' }
if ($layoutSource) {
    $current = Read-Ctd $layoutSource
    foreach ($attribute in @('name', 'parentType', 'handler')) {
        if ($current.DocumentElement.GetAttribute($attribute) -cne $engineLayout.DocumentElement.GetAttribute($attribute)) {
            throw 'Existing Layout CTD does not have the expected identity.'
        }
    }
    $fields = @(Select-CtdNodes $current '/ctd:ContentType/ctd:Fields')
    $currentStyles = @(Select-CtdNodes $current '/ctd:ContentType/ctd:Fields/ctd:Field[@name="Stylesheets"]')
    if ($fields.Count -ne 1 -or $currentStyles.Count -gt 1) { throw 'Existing Layout CTD has an ambiguous field section.' }
    if ($currentStyles.Count -eq 0) {
        [void]$fields[0].AppendChild($current.ImportNode($styleField[0], $true))
        $current.Save($layoutFile)
    } else {
        $compatible = @(Select-CtdNodes $current '/ctd:ContentType/ctd:Fields/ctd:Field[@name="Stylesheets" and @type="Reference"]/ctd:Configuration[ctd:AllowMultiple="true" and ctd:AllowedTypes/ctd:Type="File"]')
        if ($compatible.Count -ne 1) { throw 'Existing Stylesheets field differs from the reader contract. Review the CTD before importing.' }
        Copy-Item -LiteralPath $layoutSource -Destination $layoutFile
    }
    $layoutMetadata = Join-Path $output "$layout.Content"
    # For an existing type, install the definition without writing CTD metadata defaults.
    $metadata = @{ContentType='ContentType'; ContentName='Layout'; Fields=@{Binary=@{Attachment='Layout.xml'}}}
    Write-Metadata $layoutMetadata $metadata
}

$entries = foreach ($type in $types) {
    $ctdFile = Join-Path $output "$type.xml"
    $definition = Read-Ctd $ctdFile
    $metadata = Get-Content -LiteralPath (Join-Path $output "$type.Content") -Raw | ConvertFrom-Json
    $name = $definition.DocumentElement.GetAttribute('name')
    if ($metadata.ContentType -cne 'ContentType' -or $metadata.ContentName -cne $name -or $metadata.Fields.Binary.Attachment -cne "$name.xml") {
        throw "CTD metadata does not match its XML: $type"
    }
    $handler = $definition.DocumentElement.GetAttribute('handler')
    if ($handler -cnotin @('SenseNet.ContentRepository.GenericContent', 'SenseNet.ContentRepository.Folder') -or ($metadata.Fields.HandlerName -and $metadata.Fields.HandlerName -cne $handler)) {
        throw "Non-native or inconsistent handler in $name."
    }
    [ordered]@{name=$name; parent=$definition.DocumentElement.GetAttribute('parentType'); handler=$handler; sha256=(Get-FileHash -LiteralPath $ctdFile).Hash.ToLowerInvariant()}
}
$manifest = [ordered]@{engineRevision=$revision; mode=$variant; types=@($entries); sourceRoot='deploy/package/Root'; platform='native-sensenet'}
if ($layoutSource) { $manifest['inputLayoutSha256'] = (Get-FileHash -LiteralPath $layoutSource).Hash.ToLowerInvariant() }
$manifest | ConvertTo-Json -Depth 6 | Set-Content -LiteralPath (Join-Path $output 'schema-package.json') -Encoding UTF8
Write-Output $output
