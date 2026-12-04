[CmdletBinding()]
param(
    [ValidateSet("Check", "Inventory")]
    [string]$Mode = "Check",

    [string[]]$Paths = @(),

    [string]$OperationName = "development operation",

    [ValidateRange(0, 1000000)]
    [double]$EstimatedPeakGB = 0,

    [ValidateRange(0, 1000000)]
    [double]$PagefileContingencyGB = 4,

    [ValidateRange(0, 1000000)]
    [double]$MinimumPostOperationGB = 20,

    [switch]$AsJson
)

$ErrorActionPreference = "Stop"

function Get-StorageState {
    param(
        [Parameter(Mandatory = $true)]
        [double]$FreeGB
    )

    if ($FreeGB -ge 50) {
        return [pscustomobject]@{ Level = "Preferred"; Action = "Normal operation" }
    }

    if ($FreeGB -ge 30) {
        return [pscustomobject]@{ Level = "NormalWithMonitoring"; Action = "Normal operation with monitoring" }
    }

    if ($FreeGB -ge 20) {
        return [pscustomobject]@{ Level = "Warning"; Action = "Investigate before large operations" }
    }

    if ($FreeGB -ge 10) {
        return [pscustomobject]@{ Level = "Restricted"; Action = "Restrict storage-intensive operations" }
    }

    return [pscustomobject]@{ Level = "Suspended"; Action = "Suspend development writes and prioritise recovery" }
}

function Write-Result {
    param(
        [Parameter(Mandatory = $true)]
        [object]$Value
    )

    if ($AsJson) {
        $Value | ConvertTo-Json -Depth 6
        return
    }

    $Value
}

if ($Mode -eq "Check") {
    $drive = [System.IO.DriveInfo]::new("C")
    $freeGB = [math]::Round($drive.AvailableFreeSpace / 1GB, 2)
    $projectedFreeGB = [math]::Round($freeGB - $EstimatedPeakGB - $PagefileContingencyGB, 2)
    $state = Get-StorageState -FreeGB $freeGB
    $projectedState = Get-StorageState -FreeGB ([math]::Max(0, $projectedFreeGB))
    $allowed = $freeGB -ge 10 -and $projectedFreeGB -ge $MinimumPostOperationGB

    $result = [pscustomobject]@{
        CheckedAtUtc = [datetime]::UtcNow.ToString("o")
        Drive = $drive.Name
        TotalGiB = [math]::Round($drive.TotalSize / 1GB, 2)
        FreeGiB = $freeGB
        ThresholdLevel = $state.Level
        RequiredAction = $state.Action
        Operation = $OperationName
        EstimatedPeakGiB = $EstimatedPeakGB
        PagefileContingencyGiB = $PagefileContingencyGB
        ProjectedFreeGiB = $projectedFreeGB
        ProjectedThresholdLevel = $projectedState.Level
        MinimumPostOperationGiB = $MinimumPostOperationGB
        OperationAllowed = $allowed
    }

    Write-Result -Value $result
    if (-not $allowed) {
        exit 2
    }

    exit 0
}

if ($Paths.Count -eq 0) {
    throw "Inventory mode requires at least one explicit path."
}

$source = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace Gsn.StorageGovernance
{
    public sealed class InventoryRecord
    {
        public string RootPath { get; set; }
        public string Path { get; set; }
        public long LogicalBytes { get; set; }
        public long AllocatedBytes { get; set; }
        public long UniqueAllocatedBytes { get; set; }
        public long DuplicateAllocatedBytes { get; set; }
        public long FileCount { get; set; }
        public long DirectoryCount { get; set; }
        public long ReparsePointCount { get; set; }
        public long AccessErrorCount { get; set; }
        public DateTime LastWriteUtc { get; set; }
    }

    public static class NativeInventory
    {
        private const uint FileReadAttributes = 0x80;
        private const uint OpenExisting = 3;
        private const uint FileFlagBackupSemantics = 0x02000000;
        private const uint InvalidFileSize = 0xFFFFFFFF;

        [StructLayout(LayoutKind.Sequential)]
        private struct ByHandleFileInformation
        {
            public uint FileAttributes;
            public System.Runtime.InteropServices.ComTypes.FILETIME CreationTime;
            public System.Runtime.InteropServices.ComTypes.FILETIME LastAccessTime;
            public System.Runtime.InteropServices.ComTypes.FILETIME LastWriteTime;
            public uint VolumeSerialNumber;
            public uint FileSizeHigh;
            public uint FileSizeLow;
            public uint NumberOfLinks;
            public uint FileIndexHigh;
            public uint FileIndexLow;
        }

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern SafeFileHandle CreateFile(
            string fileName,
            uint desiredAccess,
            FileShare shareMode,
            IntPtr securityAttributes,
            uint creationDisposition,
            uint flagsAndAttributes,
            IntPtr templateFile);

        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool GetFileInformationByHandle(
            SafeFileHandle file,
            out ByHandleFileInformation fileInformation);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern uint GetCompressedFileSize(string fileName, out uint fileSizeHigh);

        private static string GetFileIdentity(string path)
        {
            using (SafeFileHandle handle = CreateFile(
                path,
                FileReadAttributes,
                FileShare.ReadWrite | FileShare.Delete,
                IntPtr.Zero,
                OpenExisting,
                FileFlagBackupSemantics,
                IntPtr.Zero))
            {
                if (handle.IsInvalid)
                {
                    return null;
                }

                ByHandleFileInformation information;
                if (!GetFileInformationByHandle(handle, out information))
                {
                    return null;
                }

                return string.Format(
                    "{0:X8}:{1:X8}{2:X8}",
                    information.VolumeSerialNumber,
                    information.FileIndexHigh,
                    information.FileIndexLow);
            }
        }

        private static long GetAllocatedBytes(string path, long fallback)
        {
            uint high;
            uint low = GetCompressedFileSize(path, out high);
            if (low == InvalidFileSize && Marshal.GetLastWin32Error() != 0)
            {
                return fallback;
            }

            return ((long)high << 32) | low;
        }

        private static InventoryRecord GetRecord(
            IDictionary<string, InventoryRecord> records,
            string rootPath,
            string bucketPath)
        {
            InventoryRecord record;
            if (!records.TryGetValue(bucketPath, out record))
            {
                record = new InventoryRecord
                {
                    RootPath = rootPath,
                    Path = bucketPath,
                    LastWriteUtc = DateTime.MinValue
                };
                records.Add(bucketPath, record);
            }

            return record;
        }

        public static InventoryRecord[] Scan(string[] rootPaths)
        {
            var records = new Dictionary<string, InventoryRecord>(StringComparer.OrdinalIgnoreCase);
            var seenFiles = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            foreach (string requestedRoot in rootPaths)
            {
                string rootPath = Path.GetFullPath(requestedRoot).TrimEnd(Path.DirectorySeparatorChar);
                var root = new DirectoryInfo(rootPath);
                if (!root.Exists)
                {
                    throw new DirectoryNotFoundException(rootPath);
                }

                var stack = new Stack<Tuple<DirectoryInfo, string>>();
                stack.Push(Tuple.Create(root, rootPath));

                while (stack.Count > 0)
                {
                    Tuple<DirectoryInfo, string> current = stack.Pop();
                    DirectoryInfo directory = current.Item1;
                    string bucketPath = current.Item2;
                    InventoryRecord record = GetRecord(records, rootPath, bucketPath);
                    record.DirectoryCount++;
                    if (directory.LastWriteTimeUtc > record.LastWriteUtc)
                    {
                        record.LastWriteUtc = directory.LastWriteTimeUtc;
                    }

                    FileSystemInfo[] entries;
                    try
                    {
                        entries = directory.GetFileSystemInfos();
                    }
                    catch (UnauthorizedAccessException)
                    {
                        record.AccessErrorCount++;
                        continue;
                    }
                    catch (IOException)
                    {
                        record.AccessErrorCount++;
                        continue;
                    }

                    foreach (FileSystemInfo entry in entries)
                    {
                        bool isReparsePoint = (entry.Attributes & FileAttributes.ReparsePoint) != 0;
                        DirectoryInfo childDirectory = entry as DirectoryInfo;
                        if (childDirectory != null)
                        {
                            if (isReparsePoint)
                            {
                                record.ReparsePointCount++;
                                continue;
                            }

                            string childBucket = directory.FullName.Equals(rootPath, StringComparison.OrdinalIgnoreCase)
                                ? childDirectory.FullName
                                : bucketPath;
                            stack.Push(Tuple.Create(childDirectory, childBucket));
                            continue;
                        }

                        FileInfo file = entry as FileInfo;
                        if (file == null)
                        {
                            continue;
                        }

                        try
                        {
                            long logicalBytes = file.Length;
                            long allocatedBytes = GetAllocatedBytes(file.FullName, logicalBytes);
                            string identity = GetFileIdentity(file.FullName) ?? file.FullName;
                            bool isUnique = seenFiles.Add(identity);

                            record.FileCount++;
                            record.LogicalBytes += logicalBytes;
                            record.AllocatedBytes += allocatedBytes;
                            if (isUnique)
                            {
                                record.UniqueAllocatedBytes += allocatedBytes;
                            }
                            else
                            {
                                record.DuplicateAllocatedBytes += allocatedBytes;
                            }

                            if (file.LastWriteTimeUtc > record.LastWriteUtc)
                            {
                                record.LastWriteUtc = file.LastWriteTimeUtc;
                            }
                        }
                        catch (UnauthorizedAccessException)
                        {
                            record.AccessErrorCount++;
                        }
                        catch (IOException)
                        {
                            record.AccessErrorCount++;
                        }
                    }
                }
            }

            var result = new InventoryRecord[records.Count];
            records.Values.CopyTo(result, 0);
            return result;
        }
    }
}
'@

Add-Type -TypeDefinition $source

$resolvedPaths = foreach ($path in $Paths) {
    (Resolve-Path -LiteralPath $path).Path
}

$inventory = [Gsn.StorageGovernance.NativeInventory]::Scan([string[]]$resolvedPaths) |
    Sort-Object UniqueAllocatedBytes -Descending |
    ForEach-Object {
        [pscustomobject]@{
            RootPath = $_.RootPath
            Path = $_.Path
            LogicalGiB = [math]::Round($_.LogicalBytes / 1GB, 3)
            AllocatedGiB = [math]::Round($_.AllocatedBytes / 1GB, 3)
            UniqueAllocatedGiB = [math]::Round($_.UniqueAllocatedBytes / 1GB, 3)
            DuplicateAllocatedGiB = [math]::Round($_.DuplicateAllocatedBytes / 1GB, 3)
            FileCount = $_.FileCount
            DirectoryCount = $_.DirectoryCount
            ReparsePointCount = $_.ReparsePointCount
            AccessErrorCount = $_.AccessErrorCount
            LastWriteUtc = if ($_.LastWriteUtc -eq [datetime]::MinValue) { $null } else { $_.LastWriteUtc.ToString("o") }
        }
    }

Write-Result -Value $inventory
