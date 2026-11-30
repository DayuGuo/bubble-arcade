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

struct LANInvite {
    let url: URL
    let title: String
    let isBonjour: Bool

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
