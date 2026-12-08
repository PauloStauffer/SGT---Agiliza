$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "Backend"
$frontend = Join-Path $root "Frontend"
$frontendPorts = @(8080, 5173, 5174)
$localHost = "127.0.0.1"
$powershell = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"

function Import-DotEnv($path) {
    if (-not (Test-Path -LiteralPath $path)) {
        throw "Arquivo .env não encontrado em $path"
    }

    Get-Content -LiteralPath $path | ForEach-Object {
        if ($_ -match '^\s*([^#=]+?)\s*=\s*(.*)\s*$') {
            [Environment]::SetEnvironmentVariable($Matches[1].Trim(), $Matches[2].Trim(), "Process")
        }
    }
}

function Test-Endpoint($url) {
    try {
        $null = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2
        return $true
    } catch {
        return $false
    }
}

function Test-ListeningPort([int]$portNumber) {
    return [bool](Get-NetTCPConnection -LocalPort $portNumber -State Listen -ErrorAction SilentlyContinue)
}

function Get-JavaVersionInfo($javaExecutable) {
    $processInfo = New-Object System.Diagnostics.ProcessStartInfo
    $processInfo.FileName = $javaExecutable
    $processInfo.Arguments = "-version"
    $processInfo.UseShellExecute = $false
    $processInfo.RedirectStandardOutput = $true
    $processInfo.RedirectStandardError = $true
    $javaProcess = New-Object System.Diagnostics.Process
    $javaProcess.StartInfo = $processInfo

    if (-not $javaProcess.Start()) {
        throw "Não foi possível consultar a versão do Java em $javaExecutable."
    }

    try {
        $standardOutput = $javaProcess.StandardOutput.ReadToEnd()
        $standardError = $javaProcess.StandardError.ReadToEnd()
        $javaProcess.WaitForExit()
        $exitCode = $javaProcess.ExitCode
    } finally {
        $javaProcess.Dispose()
    }

    $versionOutput = "$standardOutput`n$standardError"
    if ($exitCode -ne 0) {
        throw "Falha ao consultar a versão do Java em $javaExecutable (código $exitCode)."
    }
    if ($versionOutput -notmatch 'version "(\d+)(?:\.(\d+))?') {
        throw "Não foi possível identificar a versão do Java em '$javaExecutable'."
    }

    $major = [int]$Matches[1]
    if ($major -eq 1 -and $Matches[2]) {
        $major = [int]$Matches[2]
    }

    return [PSCustomObject]@{
        Major = $major
        Output = $versionOutput
    }
}

function Start-DevService($workingDirectory, $command) {
    $escapedDirectory = $workingDirectory.Replace("'", "''")
    $arguments = @(
        "-NoExit",
        "-ExecutionPolicy", "Bypass",
        "-Command", "Set-Location -LiteralPath '$escapedDirectory'; $command"
    )
    Start-Process -FilePath $powershell -ArgumentList $arguments | Out-Null
}

function Wait-ForEndpoint($url, $serviceName) {
    for ($attempt = 0; $attempt -lt 90; $attempt++) {
        if (Test-Endpoint $url) {
            Write-Host "$serviceName disponível em $url"
            return
        }
        Start-Sleep -Seconds 1
    }
    throw "$serviceName não respondeu em até 90 segundos: $url. Confira a janela do serviço para ver o erro."
}

Import-DotEnv (Join-Path $root ".env")

$requiredDatabaseSettings = @("DB_SERVER", "DB_PORT", "DB_NAME", "DB_USER", "DB_PASSWORD")
foreach ($setting in $requiredDatabaseSettings) {
    if ([string]::IsNullOrWhiteSpace([Environment]::GetEnvironmentVariable($setting))) {
        throw "A variável $setting não está definida no arquivo .env."
    }
}

$port = if ($env:PORT) { [int]$env:PORT } else { 3000 }
if ($port -lt 1 -or $port -gt 65535) {
    throw "PORT deve ser um número entre 1 e 65535."
}

if (-not (Get-Command mvn -ErrorAction SilentlyContinue)) {
    throw "Maven não encontrado no PATH. Execute mvn -version antes de iniciar."
}
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    throw "Node/npm não encontrado no PATH. Instale o Node.js antes de iniciar."
}
if (-not (Test-Path -LiteralPath (Join-Path $frontend "package.json"))) {
    throw "Frontend não encontrado em $frontend"
}

$javaCandidates = @()
$javaHomes = @(
    $env:JAVA_HOME,
    [Environment]::GetEnvironmentVariable("JAVA_HOME", "User")
)
foreach ($javaHome in $javaHomes) {
    if (-not [string]::IsNullOrWhiteSpace($javaHome)) {
        $javaHomeExecutable = Join-Path $javaHome "bin\java.exe"
        if (Test-Path -LiteralPath $javaHomeExecutable) {
            $javaCandidates += $javaHomeExecutable
        }
    }
}
foreach ($javaCommand in (Get-Command java -All -ErrorAction SilentlyContinue)) {
    if ($javaCommand.CommandType -eq "Application" -and $javaCommand.Source) {
        $javaCandidates += $javaCommand.Source
    }
}
if ($javaCandidates.Count -eq 0) {
    throw "Java não encontrado. Instale o JDK 25 e configure JAVA_HOME/PATH."
}

$javaExecutable = $null
$detectedJavaVersions = @()
foreach ($candidate in ($javaCandidates | Select-Object -Unique)) {
    $javaVersion = Get-JavaVersionInfo $candidate
    $detectedJavaVersions += "Java $($javaVersion.Major) em '$candidate'"
    if ($javaVersion.Major -ge 25) {
        $javaExecutable = $candidate
        break
    }
}
if (-not $javaExecutable) {
    throw "O backend exige JDK 25 ou superior. Foram encontrados: $($detectedJavaVersions -join '; ')."
}
$javaHomeFromPath = Split-Path (Split-Path $javaExecutable -Parent) -Parent
if ((Test-Path -LiteralPath (Join-Path $javaHomeFromPath "bin\java.exe"))) {
    $env:JAVA_HOME = $javaHomeFromPath
}
Write-Host "Java selecionado: $javaExecutable"

$healthUrl = "http://$localHost`:$port/api/health"
if (Test-Endpoint $healthUrl) {
    Write-Host "Backend já estava ativo; não será aberta outra instância."
} else {
    if (Test-ListeningPort $port) {
        throw "A porta $port está ocupada, mas a API não respondeu em $healthUrl. Feche o processo que ocupa a porta e tente novamente."
    }
    Start-DevService $backend "mvn spring-boot:run '-Dspring-boot.run.profiles=local'"
    Wait-ForEndpoint $healthUrl "Backend"
}

$frontendUrl = $null
foreach ($frontendPort in $frontendPorts) {
    $candidate = "http://$localHost`:$frontendPort/login"
    if (Test-Endpoint $candidate) {
        $frontendUrl = "http://$localHost`:$frontendPort"
        Write-Host "Frontend já estava ativo; não será aberta outra instância."
        break
    }
}

if (-not $frontendUrl) {
    $busyPorts = @($frontendPorts | Where-Object { Test-ListeningPort $_ })
    if ($busyPorts.Count -gt 0) {
        throw "A porta do frontend ($($busyPorts -join ', ')) está ocupada, mas o Vite não respondeu. Confira o processo e tente novamente."
    }
    $proxyTarget = "http://127.0.0.1:$port"
    Start-DevService $frontend "`$env:VITE_API_PROXY_TARGET='$proxyTarget'; npm run dev -- --host 127.0.0.1"
    for ($attempt = 0; $attempt -lt 90 -and -not $frontendUrl; $attempt++) {
        foreach ($frontendPort in $frontendPorts) {
            $candidate = "http://$localHost`:$frontendPort/login"
            if (Test-Endpoint $candidate) {
                $frontendUrl = "http://$localHost`:$frontendPort"
                break
            }
        }
        if (-not $frontendUrl) {
            Start-Sleep -Seconds 1
        }
    }
    if (-not $frontendUrl) {
        throw "O frontend não respondeu em até 90 segundos. Confira a janela do Vite para ver o erro."
    }
    Write-Host "Frontend disponível em $frontendUrl"
}

Write-Host ""
Write-Host "Agiliza pronto para desenvolvimento."
Write-Host "Frontend: $frontendUrl"
Write-Host "Backend: http://localhost:$port"
Write-Host "Health check: $healthUrl"
Write-Host "Para parar, encerre as janelas do backend e do frontend."
