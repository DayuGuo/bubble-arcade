import Foundation

@main enum CheckInvites {
    static func main() {
        let wifi = URL(string: "http://192.168.1.14:43567")!
        let wired = URL(string: "http://10.0.0.3:43567")!
        let names = LANInvite.choices(origins: [wifi, wired], room: "ABC234", localHostName: "home-mac")
        precondition(names.map { $0.url.absoluteString } == [
            "http://192.168.1.14:43567/?room=ABC234",
            "http://10.0.0.3:43567/?room=ABC234",
            "http://home-mac.local:43567/?room=ABC234"
        ])
        precondition(names.map { $0.isBonjour } == [false, false, true])
        precondition(names.map { $0.checkURL.absoluteString } == [
            "http://192.168.1.14:43567/lan-check?room=ABC234",
            "http://10.0.0.3:43567/lan-check?room=ABC234",
            "http://home-mac.local:43567/lan-check?room=ABC234"
        ])
        let lobby = LANInvite.choices(origins: [wifi], room: nil, localHostName: "Home-Mac")
        precondition(lobby.last?.url.query == nil && lobby.last?.url.port == wifi.port)
        precondition(lobby.first?.checkURL.absoluteString == "http://192.168.1.14:43567/lan-check")
        precondition(LANInvite.choices(origins: [], room: nil, localHostName: "Home-Mac").isEmpty)
        for badName in ["", ".local", "-mac", "external.invalid", "unsafe/path", String(repeating: "x", count: 64)] {
            let choices = LANInvite.choices(origins: [wifi], room: nil, localHostName: badName)
            precondition(choices.count == 1 && !choices[0].isBonjour)
        }
        print("Verified native IP and Bonjour room links, lobby links and offline behavior.")
    }
}
