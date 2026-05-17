import app from "./app";
import { logger } from "./lib/logger";
import { seedTaxonomyIfNeeded } from "./lib/taxonomy";
import { seedDemoDataIfNeeded } from "./lib/seed";
import { shutdownPostHog } from "./lib/posthog";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function bootstrap() {
  try {
    await seedTaxonomyIfNeeded();
  } catch (err) {
    logger.error({ err }, "Taxonomy seeding failed — cannot start without taxonomy data");
    process.exit(1);
  }

  try {
    await seedDemoDataIfNeeded();
  } catch (err) {
    logger.error({ err }, "Demo data seeding failed — starting without demo data");
  }

  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }
    logger.info({ port }, "Server listening");
  });
}

process.on("SIGTERM", async () => {
  logger.info("SIGTERM received, shutting down");
  await shutdownPostHog();
  process.exit(0);
});

bootstrap();
