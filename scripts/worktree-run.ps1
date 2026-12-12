# Windows PowerShell 5.1+ and PowerShell 7 on Windows.
# & ./scripts/worktree-run.ps1 -ExpectedBranch feature/name pnpm build
# & $launcher -Worktree $checkout -ExpectedCommit $fullDetachedSha node script.mjs
$ErrorActionPreference = 'Stop'
$worktree = '.'
$explicitCheckout = $false
$expectedBranch = $null
$expectedCommit = $null
[uint64]$maxJobBytes = 0
$i = 0
while ($i -lt $args.Count -and $args[$i] -like '-*') {
    $option = $args[$i++]
    if ($i -ge $args.Count) { throw "Missing value for $option." }
    switch ($option) {
        '-Worktree'       { $worktree = $args[$i++]; $explicitCheckout = $true }
        '-ExpectedBranch' { $expectedBranch = $args[$i++] }
        '-ExpectedCommit' { $expectedCommit = $args[$i++] }
        '-MaxMemoryMiB' {
            [int]$mib = $args[$i++]
            if ($mib -le 0) { throw '-MaxMemoryMiB must be positive.' }
            $maxJobBytes = [uint64]$mib * 1MB
        }
        default           { throw "Unknown launcher option $option." }
    }
}
if ([bool]$expectedBranch -eq [bool]$expectedCommit) {
    throw 'Supply -ExpectedBranch or -ExpectedCommit (full detached HEAD).'
}
if ($i -ge $args.Count) { throw 'Supply node or pnpm followed by its arguments.' }
$tool = $args[$i++]
if ($tool -notin 'node', 'node.exe', 'pnpm', 'pnpm.cmd', 'pnpm.exe') {
    throw 'Supported commands are node and pnpm.'
}
$childArgs = @()
if ($i -lt $args.Count) { $childArgs = @($args[$i..($args.Count - 1)]) }

$root = git -C $worktree rev-parse --show-toplevel
if ($LASTEXITCODE -ne 0) { throw 'Could not identify the checkout.' }
$root = [IO.Path]::GetFullPath($root)
$prefix = git -C $worktree rev-parse --show-prefix
if ($explicitCheckout -and $prefix) { throw '-Worktree must name the checkout root.' }
$helperCommon = git -C $PSScriptRoot rev-parse --path-format=absolute --git-common-dir
if ($LASTEXITCODE -ne 0) { throw 'Could not identify the repository containing this launcher.' }
$targetCommon = git -C $root rev-parse --path-format=absolute --git-common-dir
if ($LASTEXITCODE -ne 0 -or $helperCommon -ne $targetCommon) {
    throw 'The target is not a worktree of the repository containing this launcher.'
}
function Assert-Checkout {
    $branch = git -C $root branch --show-current
    if ($LASTEXITCODE -ne 0) { throw "Could not read the branch in '$root'." }
    if ($expectedBranch) {
        if ($branch -cne $expectedBranch) {
            throw "Expected branch '$expectedBranch' in '$root'."
        }
    } else {
        $head = git -C $root rev-parse --verify HEAD
        if ($branch -or $LASTEXITCODE -ne 0 -or $head -ne $expectedCommit) {
            throw "Expected detached HEAD at '$expectedCommit' in '$root'."
        }
    }
}
Assert-Checkout
# Codex sandboxes can have distinct Windows named-object namespaces. All
# checkouts open the same file in the primary checkout's ignored .agent folder.
$entries = @(git -C $root -c core.quotePath=false worktree list --porcelain)
if ($LASTEXITCODE -ne 0 -or !$entries.Count -or !$entries[0].StartsWith('worktree ')) {
    throw 'Could not locate the primary Git worktree for the shared validation slot.'
}
$slotDir = Join-Path $entries[0].Substring(9) '.agent'
$null = [IO.Directory]::CreateDirectory($slotDir)
$slotFile = Join-Path $slotDir 'worktree-run.lock'

# A Windows job with kill-on-close owns the entire process tree. Associate the
# child at creation, so even a launcher that dies at startup cannot orphan it.
if (-not ('LabLords.WorktreeProcessJob' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32.SafeHandles;

namespace LabLords {
    public sealed class WorktreeProcessJob : IDisposable {
        [StructLayout(LayoutKind.Sequential)]
        struct BasicLimits {
            public long ProcessTime, JobTime;
            public uint Flags;
            public UIntPtr MinWorkingSet, MaxWorkingSet;
            public uint ActiveLimit;
            public UIntPtr Affinity;
            public uint Priority, Scheduling;
        }
        [StructLayout(LayoutKind.Sequential)]
        struct ExtendedLimits {
            public BasicLimits Basic;
            public ulong ReadOps, WriteOps, OtherOps, ReadBytes, WriteBytes, OtherBytes;
            public UIntPtr ProcessMemory, JobMemory, PeakProcessMemory, PeakJobMemory;
        }
        [StructLayout(LayoutKind.Sequential)]
        struct StartupInfoEx {
            public int Size;
            public IntPtr Reserved, Desktop, Title;
            public uint X, Y, Width, Height, ConsoleWidth, ConsoleHeight, Fill, Flags;
            public ushort Show, ReservedSize;
            public IntPtr ReservedData, StdIn, StdOut, StdErr, Attributes;
        }
        [StructLayout(LayoutKind.Sequential)]
        struct ProcessInfo { public IntPtr Process, Thread; public uint Pid, Tid; }
        [DllImport("kernel32", SetLastError=true)]
        static extern SafeWaitHandle CreateJobObject(IntPtr attributes, string name);
        [DllImport("kernel32", SetLastError=true)]
        static extern bool SetInformationJobObject(SafeWaitHandle job, int info, ref ExtendedLimits limits, int size);
        [DllImport("kernel32", SetLastError=true)]
        static extern bool InitializeProcThreadAttributeList(IntPtr list, int count, int flags, ref IntPtr size);
        [DllImport("kernel32", SetLastError=true)]
        static extern bool UpdateProcThreadAttribute(IntPtr list, uint flags, IntPtr attribute, IntPtr value, IntPtr size, IntPtr previous, IntPtr returned);
        [DllImport("kernel32")]
        static extern void DeleteProcThreadAttributeList(IntPtr list);
        [DllImport("kernel32", SetLastError=true, CharSet=CharSet.Unicode)]
        static extern bool CreateProcess(string exe, StringBuilder cmd, IntPtr processAttributes, IntPtr threadAttributes,
            bool inherit, uint flags, IntPtr environment, string cwd, ref StartupInfoEx start, out ProcessInfo process);
        [DllImport("kernel32", SetLastError=true)]
        static extern uint WaitForSingleObject(SafeWaitHandle handle, uint ms);
        [DllImport("kernel32", SetLastError=true)]
        static extern bool GetExitCodeProcess(SafeWaitHandle process, out int exit);
        SafeWaitHandle job, process;
        static void Check(bool ok) { if (!ok) throw new Win32Exception(Marshal.GetLastWin32Error()); }

        // Windows argv quoting. No argument passes through cmd.exe or Invoke-Expression.
        static string Quote(string value) {
            var text = new StringBuilder("\"");
            int slashes = 0;
            foreach (char ch in value) {
                if (ch == '\\') { slashes++; continue; }
                text.Append('\\', ch == '"' ? 2 * slashes + 1 : slashes).Append(ch);
                slashes = 0;
            }
            return text.Append('\\', 2 * slashes).Append('"').ToString();
        }
        public WorktreeProcessJob(string exe, string[] args, string cwd, ulong maxJobBytes) {
            job = CreateJobObject(IntPtr.Zero, null);
            try {
                Check(!job.IsInvalid);
                var limits = new ExtendedLimits();
                limits.Basic.Flags = 0x2000; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
                if (maxJobBytes > 0) {
                    limits.Basic.Flags |= 0x200; // JOB_OBJECT_LIMIT_JOB_MEMORY (all descendants)
                    limits.JobMemory = new UIntPtr(maxJobBytes);
                }
                Check(SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf(limits)));
                var start = new StartupInfoEx();
                start.Size = Marshal.SizeOf(start);
                IntPtr bytes = IntPtr.Zero;
                InitializeProcThreadAttributeList(IntPtr.Zero, 1, 0, ref bytes);
                start.Attributes = Marshal.AllocHGlobal(bytes);
                try {
                    Check(InitializeProcThreadAttributeList(start.Attributes, 1, 0, ref bytes));
                    IntPtr jobValue = Marshal.AllocHGlobal(IntPtr.Size);
                    try {
                        Marshal.WriteIntPtr(jobValue, job.DangerousGetHandle());
                        IntPtr jobListAttribute = new IntPtr(0x2000D); // PROC_THREAD_ATTRIBUTE_JOB_LIST
                        Check(UpdateProcThreadAttribute(start.Attributes, 0, jobListAttribute, jobValue, new IntPtr(IntPtr.Size), IntPtr.Zero, IntPtr.Zero));
                        var cmd = new StringBuilder(Quote(exe));
                        foreach (var arg in args) cmd.Append(' ').Append(Quote(arg));
                        ProcessInfo child;
                        Check(CreateProcess(exe, cmd, IntPtr.Zero, IntPtr.Zero, true, 0x80000,
                            IntPtr.Zero, cwd, ref start, out child));
                        process = new SafeWaitHandle(child.Process, true);
                        new SafeWaitHandle(child.Thread, true).Dispose();
                    } finally {
                        DeleteProcThreadAttributeList(start.Attributes);
                        Marshal.FreeHGlobal(jobValue);
                    }
                } finally { Marshal.FreeHGlobal(start.Attributes); }
            } catch { Dispose(); throw; }
        }
        public bool Finished() {
            uint state = WaitForSingleObject(process, 200);
            Check(state != uint.MaxValue);
            return state == 0;
        }
        public int ExitCode() {
            int code;
            Check(GetExitCodeProcess(process, out code));
            return code;
        }
        public void Dispose() {
            if (job != null) job.Dispose();
            if (process != null) process.Dispose();
        }
    }
}
'@
}

$slot = $null
$job = $null
try {
    $reportedWait = $false
    while (!$slot) {
        try {
            $slot = [IO.File]::Open($slotFile, [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::Read, [IO.FileShare]::None)
        } catch [IO.IOException] {
            $errorNumber = $_.Exception.GetBaseException().HResult -band 0xffff
            if ($errorNumber -notin 32, 33) { throw }
            if (!$reportedWait) {
                Write-Host "Waiting for the local validation slot for '$root'."
                $reportedWait = $true
            }
            Start-Sleep -Milliseconds 200
        }
    }
    Assert-Checkout
    $exe = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
    if ($tool -like 'pnpm*') {
        foreach ($part in 'node_modules', 'node_modules/.bin', 'node_modules/.pnpm') {
            $path = Join-Path $root $part
            $item = Get-Item -LiteralPath $path -Force -ErrorAction SilentlyContinue
            if ((!$item -and $part -ne 'node_modules/.pnpm') -or
                ($item -and (!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)))) {
                throw "Prepare checkout-local dependencies first. Missing or linked directory '$path'."
            }
        }
        # npm and Corepack shims forward through cmd.exe. Run their JS entry
        # point directly to preserve quoted/empty arguments and metacharacters.
        $manager = Get-Command $tool -CommandType Application -ErrorAction SilentlyContinue |
            Where-Object { $_.Extension -in '.cmd', '.exe' } | Select-Object -First 1
        if (!$manager) { throw 'Could not find pnpm.cmd or pnpm.exe on PATH.' }
        if ($manager.Extension -eq '.cmd') {
            $shim = $manager
            $shimText = [IO.File]::ReadAllText($shim.Source).Replace('/', '\')
            $entry = $null
            foreach ($relative in 'node_modules\pnpm\bin\pnpm.cjs', 'node_modules\corepack\dist\pnpm.js') {
                $candidate = Join-Path (Split-Path $shim.Source) $relative
                if ($shimText.Contains($relative) -and (Test-Path -LiteralPath $candidate -PathType Leaf)) {
                    $entry = $candidate
                    break
                }
            }
            if (!$entry) { throw 'Unsupported pnpm.cmd shim. Use an npm/Corepack installation or standalone pnpm.exe.' }
            $shimNode = Join-Path (Split-Path $shim.Source) 'node.exe'
            if (Test-Path -LiteralPath $shimNode -PathType Leaf) { $exe = $shimNode }
            $childArgs = @($entry) + $childArgs
        } else {
            $exe = $manager.Source
        }
    }
    Write-Host "Running $tool in '$root'."
    # Only the child should inherit the local build-worker budget.
    $priorRun = [Environment]::GetEnvironmentVariable('LAB_LORDS_WORKTREE_RUN')
    try {
        $env:LAB_LORDS_WORKTREE_RUN = '1'
        $job = [LabLords.WorktreeProcessJob]::new($exe, [string[]]$childArgs, $root, $maxJobBytes)
    } finally {
        [Environment]::SetEnvironmentVariable('LAB_LORDS_WORKTREE_RUN', $priorRun)
    }
    while (!$job.Finished()) { }
    $result = $job.ExitCode()
} finally {
    if ($job) { $job.Dispose() }
    if ($slot) { $slot.Dispose() }
}
exit $result
