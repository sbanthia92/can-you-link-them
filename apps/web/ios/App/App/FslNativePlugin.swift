import Foundation
import Capacitor

/// The app's own native bits that no Capacitor plugin covers:
/// iCloud sync of saved progress.
@objc(FslNativePlugin)
public class FslNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FslNativePlugin"
    public let jsName = "FslNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "cloudGetAll", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cloudSet", returnType: CAPPluginReturnPromise),
    ]

    private var kv: NSUbiquitousKeyValueStore { NSUbiquitousKeyValueStore.default }

    /// Everything saved in iCloud's key-value store, as strings.
    @objc func cloudGetAll(_ call: CAPPluginCall) {
        kv.synchronize()
        var values: [String: String] = [:]
        for (key, value) in kv.dictionaryRepresentation {
            if let s = value as? String { values[key] = s }
        }
        call.resolve(["values": values])
    }

    /// Saves one key to iCloud, or removes it when value is null.
    @objc func cloudSet(_ call: CAPPluginCall) {
        guard let key = call.getString("key") else {
            call.reject("key is missing")
            return
        }
        if let value = call.getString("value") {
            kv.set(value, forKey: key)
        } else {
            kv.removeObject(forKey: key)
        }
        call.resolve()
    }
}
