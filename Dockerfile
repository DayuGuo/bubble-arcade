FROM node:24-alpine
WORKDIR /srv/bubble-arcade
COPY index.html style.css atlas.js hero.js draw.js game.js peer.js net.js app.js server.cjs 泡泡大作战.html ./
COPY LICENSE ./
USER node
EXPOSE 4173
CMD ["node", "server.cjs"]
