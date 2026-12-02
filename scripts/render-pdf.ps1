param([string]$PdfPath = 'docs/deliverables/SalesGenie-Project-Report.pdf', [string]$OutputDirectory = 'docs/deliverables/report-pages')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$storageFileType = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$storageFolderType = [Windows.Storage.StorageFolder, Windows.Storage, ContentType=WindowsRuntime]
$pdfDocumentType = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType=WindowsRuntime]
$randomAccessStreamType = [Windows.Storage.Streams.IRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime]
$operationBridge = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
$actionBridge = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and -not $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
function Wait-DocumentOperation($Operation, [Type]$ResultType) {
    $documentTask = $operationBridge.MakeGenericMethod($ResultType).Invoke($null,@($Operation))
    $documentTask.GetAwaiter().GetResult()
}
function Wait-DocumentAction($Action) {
    $documentActionTask = $actionBridge.Invoke($null,@($Action))
    $documentActionTask.GetAwaiter().GetResult() | Out-Null
}
$pdfAbsolute = (Resolve-Path -LiteralPath $PdfPath).Path
New-Item -ItemType Directory -Force -Path $OutputDirectory | Out-Null
$outputAbsolute = (Resolve-Path -LiteralPath $OutputDirectory).Path
$pdfFile = Wait-DocumentOperation ($storageFileType::GetFileFromPathAsync($pdfAbsolute)) $storageFileType
$pdfDocument = Wait-DocumentOperation ($pdfDocumentType::LoadFromFileAsync($pdfFile)) $pdfDocumentType
$outputFolder = Wait-DocumentOperation ($storageFolderType::GetFolderFromPathAsync($outputAbsolute)) $storageFolderType
for ($pageIndex=0; $pageIndex -lt $pdfDocument.PageCount; $pageIndex++) {
    $pageFileName = 'page-{0:D2}.png' -f ($pageIndex+1)
    $pageFile = Wait-DocumentOperation ($outputFolder.CreateFileAsync($pageFileName,[Windows.Storage.CreationCollisionOption]::ReplaceExisting)) $storageFileType
    $pageStream = Wait-DocumentOperation ($pageFile.OpenAsync([Windows.Storage.FileAccessMode]::ReadWrite)) $randomAccessStreamType
    $page = $pdfDocument.GetPage($pageIndex)
    try {
        $renderOptions = New-Object Windows.Data.Pdf.PdfPageRenderOptions
        $renderOptions.DestinationWidth = 1150
        Wait-DocumentAction ($page.RenderToStreamAsync($pageStream,$renderOptions))
    } finally { $page.Dispose(); $pageStream.Dispose() }
}
@{ pdf=$pdfAbsolute; pages=[int]$pdfDocument.PageCount; renderer='Windows.Data.Pdf'; output=$outputAbsolute } | ConvertTo-Json
