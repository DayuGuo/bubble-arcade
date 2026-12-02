// Persist only serializable game state, the same shape accepted by createGame.
exports.snapshot = game => JSON.parse(JSON.stringify({...game, tiles: game.tiles.map(row => row.join(''))}));
