FROM node:24-alpine
WORKDIR /srv/bubble-arcade
COPY index.html style.css atlas.js hero.js draw.js world-art.js actors-art.js object-art.js game.js peer.js sync.js net.js music.js app.js server.cjs room-stream.cjs static.cjs client-ip.cjs lan-origins.cjs 泡泡大作战.html ./
COPY assets/art/ ./assets/art/
COPY assets/music/ ./assets/music/
COPY LICENSE ./
USER node
EXPOSE 4173
CMD ["node", "server.cjs"]
