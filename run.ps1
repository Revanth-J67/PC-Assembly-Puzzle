# =============================================
#   PC ASSEMBLY PUZZLE - One-Click Launcher
# =============================================
#
# HOW TO USE:
# -----------
# Option 1: Right-click this file → "Run with PowerShell"
#
# Option 2: Copy & paste this into PowerShell:
#   powershell -ExecutionPolicy Bypass -File "FULL_PATH_TO_THIS_FILE\run.ps1"
#
# =============================================

$root = $PSScriptRoot

# If PSScriptRoot is empty (running from pasted command), use current directory
if (-not $root) { $root = Get-Location }

Write-Host ""
Write-Host "  =============================================" -ForegroundColor Cyan
Write-Host "   PC ASSEMBLY PUZZLE" -ForegroundColor White
Write-Host "   Interactive 3D PC Building Simulator" -ForegroundColor DarkGray
Write-Host "  =============================================" -ForegroundColor Cyan
Write-Host ""

# MIME type mapping
$mimeTypes = @{
    '.html'  = 'text/html; charset=utf-8'
    '.css'   = 'text/css; charset=utf-8'
    '.js'    = 'application/javascript; charset=utf-8'
    '.json'  = 'application/json'
    '.gltf'  = 'model/gltf+json'
    '.glb'   = 'model/gltf-binary'
    '.bin'   = 'application/octet-stream'
    '.png'   = 'image/png'
    '.jpg'   = 'image/jpeg'
    '.jpeg'  = 'image/jpeg'
    '.gif'   = 'image/gif'
    '.svg'   = 'image/svg+xml'
    '.ico'   = 'image/x-icon'
    '.woff'  = 'font/woff'
    '.woff2' = 'font/woff2'
    '.webp'  = 'image/webp'
}

# Try ports until one works
$listener = $null
$actualPort = 0
foreach ($tryPort in @(8080, 8081, 8082, 8083, 9000, 3000)) {
    try {
        $listener = New-Object System.Net.HttpListener
        $listener.Prefixes.Add("http://localhost:${tryPort}/")
        $listener.Start()
        $actualPort = $tryPort
        break
    } catch {
        if ($listener) { $listener.Close() }
        $listener = $null
    }
}

if (-not $listener) {
    Write-Host "  ERROR: Could not start server on any port!" -ForegroundColor Red
    Write-Host "  Close other applications and try again." -ForegroundColor Yellow
    Read-Host "`n  Press Enter to exit"
    exit 1
}

Write-Host "  Server running at: " -NoNewline
Write-Host "http://localhost:$actualPort/" -ForegroundColor Green
Write-Host ""
Write-Host "  Opening browser..." -ForegroundColor Yellow
Write-Host "  Keep this window open while playing." -ForegroundColor DarkGray
Write-Host "  Press Ctrl+C to stop." -ForegroundColor DarkGray
Write-Host ""

# Open browser
Start-Process "http://localhost:$actualPort/"

# Serve requests
try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        $response = $context.Response

        $urlPath = [System.Uri]::UnescapeDataString($request.Url.LocalPath)
        if ($urlPath -eq '/') { $urlPath = '/index.html' }

        $relativePath = $urlPath.TrimStart('/')
        $filePath = Join-Path $root $relativePath

        # Security check
        $resolvedPath = [System.IO.Path]::GetFullPath($filePath)
        $resolvedRoot = [System.IO.Path]::GetFullPath($root)

        if (-not $resolvedPath.StartsWith($resolvedRoot)) {
            $response.StatusCode = 403
            $bytes = [System.Text.Encoding]::UTF8.GetBytes("Forbidden")
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
            $response.Close()
            continue
        }

        if (Test-Path $filePath -PathType Leaf) {
            $ext = [System.IO.Path]::GetExtension($filePath).ToLower()
            $contentType = if ($mimeTypes.ContainsKey($ext)) { $mimeTypes[$ext] } else { 'application/octet-stream' }

            $response.ContentType = $contentType
            $response.AddHeader("Access-Control-Allow-Origin", "*")
            $response.AddHeader("Cache-Control", "public, max-age=3600")

            $fileBytes = [System.IO.File]::ReadAllBytes($filePath)
            $response.ContentLength64 = $fileBytes.Length
            $response.OutputStream.Write($fileBytes, 0, $fileBytes.Length)
        } else {
            $response.StatusCode = 404
            $bytes = [System.Text.Encoding]::UTF8.GetBytes("Not Found: $urlPath")
            $response.OutputStream.Write($bytes, 0, $bytes.Length)
        }

        $response.Close()
    }
} finally {
    $listener.Stop()
    $listener.Close()
    Write-Host "`n  Server stopped." -ForegroundColor Yellow
}
