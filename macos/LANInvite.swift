import Foundation
import SystemConfiguration

func wifiInterfaceNames() -> [String] {
    let interfaces = SCNetworkInterfaceCopyAll() as? [SCNetworkInterface] ?? []
    return interfaces.compactMap { interface in
        guard let type = SCNetworkInterfaceGetInterfaceType(interface),
              CFEqual(type, kSCNetworkInterfaceTypeIEEE80211) else { return nil }
        return SCNetworkInterfaceGetBSDName(interface) as String?
    }
}

// A physical interface can retain multiple IPv4 aliases. The first address
// returned by getifaddrs need not be the address of the current network service.
func primaryIPv4Address() -> String? {
    let globalKey = SCDynamicStoreKeyCreateNetworkGlobalEntity(nil, kSCDynamicStoreDomainState, kSCEntNetIPv4)
    guard let global = SCDynamicStoreCopyValue(nil, globalKey) as? [String: Any],
          let service = global[kSCDynamicStorePropNetPrimaryService as String] as? String else { return nil }
    let serviceKey = SCDynamicStoreKeyCreateNetworkServiceEntity(nil, kSCDynamicStoreDomainState, service as CFString, kSCEntNetIPv4)
    let ipv4 = SCDynamicStoreCopyValue(nil, serviceKey) as? [String: Any]
    return (ipv4?[kSCPropNetIPv4Addresses as String] as? [String])?.first
}

struct LANInvite {
    let url: URL
    let title: String
    let isBonjour: Bool

    var checkURL: URL { url.appendingPathComponent("lan-check") }

    static func choices(origins: [URL], room: String?,
                        localHostName: String? = SCDynamicStoreCopyLocalHostName(nil) as String?) -> [LANInvite] {
        // The helper puts the current Wi-Fi first. Only advertise a Bonjour
        // alternative while a real LAN address is available.
        guard let port = origins.first?.port else { return [] }
        var candidates = origins
        var bonjour: URL?
        if let label = localHostName,
           label.range(of: "^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$", options: .regularExpression) != nil,
           let name = URL(string: "http://\(label).local:\(port)") {
            bonjour = name
            if !candidates.contains(name) { candidates.append(name) }
        }
        return candidates.enumerated().map { index, origin in
            var components = URLComponents(url: origin, resolvingAgainstBaseURL: false)!
            components.path = "/"
            components.queryItems = room.map { [URLQueryItem(name: "room", value: $0)] }
            let kind = origin == bonjour ? "Mac 名称" : (index == 0 ? "推荐地址" : "其他地址")
            return LANInvite(url: components.url!, title: kind + " · " + (origin.host ?? origin.absoluteString),
                             isBonjour: origin == bonjour)
        }
    }
}
