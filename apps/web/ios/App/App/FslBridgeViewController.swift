import Capacitor

/// Capacitor's web view, plus the app's own plugin.
class FslBridgeViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(FslNativePlugin())
    }
}
