import ExpoModulesCore

// The iOS "exclude from backup" flag (NSURLIsExcludedFromBackupKey). iOS backs up everything in
// Documents/ and Library/Application Support/ unless a file or folder carries it; a flag on a
// folder covers what is inside. JS (localdb/backupExclusion.ts) decides which paths get it.
public class BackupExclusionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BackupExclusion")

    // Sets or clears the flag. False when the path does not exist (not an error).
    Function("setExcludedFromBackup") { (path: String, excluded: Bool) -> Bool in
      guard FileManager.default.fileExists(atPath: path) else { return false }
      var url = URL(fileURLWithPath: path)
      var values = URLResourceValues()
      values.isExcludedFromBackup = excluded
      try url.setResourceValues(values)
      return true
    }

    // Reads the flag; false for a path that does not exist.
    Function("isExcludedFromBackup") { (path: String) -> Bool in
      guard FileManager.default.fileExists(atPath: path) else { return false }
      let url = URL(fileURLWithPath: path)
      return (try? url.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup) ?? false
    }

    // The names directly inside a folder (none when it does not exist).
    Function("listDirectory") { (path: String) -> [String] in
      return (try? FileManager.default.contentsOfDirectory(atPath: path)) ?? []
    }

    // The two folders iOS backs up, as plain paths without a trailing slash.
    Function("directories") { () -> [String: String] in
      let fm = FileManager.default
      let documents = fm.urls(for: .documentDirectory, in: .userDomainMask).first?.path ?? ""
      let support = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first?.path ?? ""
      return ["documents": documents, "applicationSupport": support]
    }
  }
}
