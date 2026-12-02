FROM node:24-alpine
WORKDIR /srv/bubble-arcade
COPY index.html style.css *.js server.cjs static.cjs 泡泡大作战.html ./
COPY assets/art/ ./assets/art/
COPY assets/music/ ./assets/music/
COPY LICENSE ./
USER node
EXPOSE 4173
CMD ["node", "server.cjs"]
