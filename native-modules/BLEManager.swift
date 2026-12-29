import Foundation
import CoreBluetooth

/// Ready-to-use CoreBluetooth helper for Initial SMART 368G.
/// Use this to scan and read data from aftermarket BLE TPMS / OBD2 sensors.
final class BLEManager: NSObject, CBCentralManagerDelegate, CBPeripheralDelegate {
    static let shared = BLEManager()

    private var central: CBCentralManager?
    private var activePeripheral: CBPeripheral?
    var onStatusChange: ((String) -> Void)?
    var onDataReceived: ((Data) -> Void)?

    func startScanning(serviceUUIDs: [CBUUID]? = nil) {
        if central == nil {
            central = CBCentralManager(delegate: self, queue: .main)
        } else if central?.state == .poweredOn {
            central?.scanForPeripherals(withServices: serviceUUIDs, options: [CBCentralManagerScanOptionAllowDuplicatesKey: false])
            onStatusChange?("scanning")
        }
    }

    func stopScanning() {
        central?.stopScan()
        onStatusChange?("stopped")
    }

    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        switch central.state {
        case .poweredOn:
            onStatusChange?("poweredOn")
        case .poweredOff:
            onStatusChange?("poweredOff")
        case .unauthorized:
            onStatusChange?("unauthorized")
        default:
            onStatusChange?("unavailable")
        }
    }

    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber) {
        activePeripheral = peripheral
        peripheral.delegate = self
        onStatusChange?("discovered:\(peripheral.name ?? "Unknown")")
    }

    func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?) {
        guard error == nil, let value = characteristic.value else { return }
        onDataReceived?(value)
    }
}
