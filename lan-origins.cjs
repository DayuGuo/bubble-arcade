'use strict';

// Only advertise LAN interfaces the game actually serves. The macOS app
// supplies the Wi-Fi device names because "en0" may also be Ethernet.
function networkLanOrigins(interfaces, port, platform, wifiInterfaces, {primaryAddress, boundAddress = '0.0.0.0'} = {}) {
  const candidates = [];
  const wildcard = boundAddress === '0.0.0.0' || boundAddress === '::';
  for (const [name, entries] of Object.entries(interfaces)) {
    const wifi = wifiInterfaces.includes(name) || /^(?:wl|wi[- ]?fi|wireless)/i.test(name);
    if (!wifi && !/^(?:en|eth)/i.test(name)) continue;
    for (const {family, internal, address} of entries || []) {
      if ((family!=='IPv4' && family!==4) || internal) continue;
      if (!wildcard && boundAddress !== address) continue;
      const linkLocal = address.startsWith('169.254.');
      const privateIP = /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(address);
      if (platform!=='darwin' && !privateIP && !linkLocal) continue;
      candidates.push({origin:'http://' + address + ':' + port, wifi, linkLocal, primary:address === primaryAddress});
    }
  }
  // A self-assigned Wi-Fi address may have no route to the rest of the LAN.
  candidates.sort((a,b) => a.linkLocal-b.linkLocal || b.wifi-a.wifi || b.primary-a.primary);
  return [...new Set(candidates.map(item=>item.origin))];
}

module.exports = {networkLanOrigins};
