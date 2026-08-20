require("dotenv").config();
const http = require("http");
const { Server } = require("socket.io");
const createApp = require("./app");

const PORT = process.env.PORT || 3000;

const app = createApp();
const server = http.createServer(app);

const io = new Server(server, { cors: { origin: "*" } });
app.set("io", io);

io.on("connection", (socket) => {
  // eslint-disable-next-line no-console
  console.log(`Client connected: ${socket.id}`);
  socket.on("disconnect", () => {
    // eslint-disable-next-line no-console
    console.log(`Client disconnected: ${socket.id}`);
  });
});

server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`Disaster Response API listening on http://localhost:${PORT}`);
  // eslint-disable-next-line no-console
  console.log(`Swagger docs at http://localhost:${PORT}/api-docs`);
});

module.exports = server;
