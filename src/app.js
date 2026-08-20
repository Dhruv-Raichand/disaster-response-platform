const express = require("express");
const cors = require("cors");
const path = require("path");
const swaggerUi = require("swagger-ui-express");
const YAML = require("yamljs");
require("express-async-errors");

const disastersRouter = require("./routes/disasters");
const resourcesRouter = require("./routes/resources");
const reportsRouter = require("./routes/reports");
const authRouter = require("./routes/auth");
const healthRouter = require("./routes/health");
const { errorHandler, notFoundHandler } = require("./middleware/errorHandler");

function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  const openapiDoc = YAML.load(path.join(__dirname, "docs", "openapi.yaml"));
  app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openapiDoc));
  app.use(express.static(path.join(__dirname, "..", "public")));

  app.use("/health", healthRouter);
  app.use("/auth", authRouter);
  app.use("/disasters", disastersRouter);
  app.use("/disasters/:id/resources", resourcesRouter);
  app.use("/disasters/:id/reports", reportsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
